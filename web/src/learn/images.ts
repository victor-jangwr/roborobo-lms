// 설명 카드 그림: 수업 파일에 파일째(data:image/…) 들어온 그림을 서버 보관함에 올리고 주소로 바꿔 둡니다.
// 그래야 여러 주차를 넣어도 수업 데이터가 가볍고, 학생 화면도 빨리 열려요.
// 보관함이 아직 없거나(설정 SQL 미실행) 미리보기 모드면 그림을 그대로 둡니다 — 어느 쪽이든 화면에는 보여요.
import { cloud } from '../lib/cloud'
import type { Course, SlideCard } from './types'

export const IMAGE_BUCKET = 'educode-images'

function dataToBlob(data: string): { blob: Blob; ext: string } | null {
  const m = /^data:(image\/(png|jpe?g|webp|gif));base64,(.+)$/.exec(data)
  if (!m) return null
  const bin = atob(m[3]); const buf = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i)
  return { blob: new Blob([buf], { type: m[1] }), ext: m[2] === 'jpeg' ? 'jpg' : m[2] }
}

async function hashOf(blob: Blob): Promise<string> {
  try {
    const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
    return Array.from(new Uint8Array(d)).slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('')
  } catch { return Math.random().toString(36).slice(2, 14) }
}

/** 그림 하나를 보관함에 올리고 주소를 돌려줍니다. 실패하면 null */
export async function uploadImage(data: string, branchId: string): Promise<string | null> {
  if (!cloud || !branchId) return null
  const b = dataToBlob(data); if (!b) return null
  const path = `${branchId}/${await hashOf(b.blob)}.${b.ext}`
  const { error } = await cloud.storage.from(IMAGE_BUCKET).upload(path, b.blob, { contentType: b.blob.type, upsert: true, cacheControl: '31536000' })
  if (error) return null
  return cloud.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl
}

/** 코스 안 모든 설명 카드의 파일째 그림을 보관함 주소로 바꿉니다. 올린 장수와 실패 장수를 함께 돌려줘요. */
export async function hostCourseImages(course: Course, branchId: string): Promise<{ course: Course; uploaded: number; kept: number }> {
  let uploaded = 0, kept = 0
  const fix = async (c: SlideCard): Promise<SlideCard> => {
    if (!c.image?.startsWith('data:')) return c
    const url = await uploadImage(c.image, branchId)
    if (url) { uploaded++; return { ...c, image: url } }
    kept++; return c
  }
  const lessons = await Promise.all(course.lessons.map(async l => ({
    ...l, steps: await Promise.all(l.steps.map(async s => s.kind === 'slide' ? { ...s, cards: await Promise.all(s.cards.map(fix)) } : s)),
  })))
  return { course: { ...course, lessons }, uploaded, kept }
}

/** 편집 화면에서 고른 그림 파일을 1280px 이하 JPEG 로 줄여 data 주소로 만듭니다. */
export function fileToSmallImage(file: File, max = 1280): Promise<string> {
  return new Promise((ok, fail) => {
    const img = new Image(); const url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k)
      const g = cv.getContext('2d'); if (!g) return fail(new Error('그림을 읽을 수 없어요'))
      g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(img, 0, 0, cv.width, cv.height)
      URL.revokeObjectURL(url); ok(cv.toDataURL('image/jpeg', 0.82))
    }
    img.onerror = () => { URL.revokeObjectURL(url); fail(new Error('그림 파일이 아니에요')) }
    img.src = url
  })
}
