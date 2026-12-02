// 설명 카드 그림: 수업 파일에 파일째(data:image/…) 들어온 그림을 서버 보관함에 올리고 주소로 바꿔 둡니다.
// 그래야 여러 주차를 넣어도 수업 데이터가 가볍고, 학생 화면도 빨리 열려요.
// 보관함이 아직 없거나(설정 SQL 미실행) 미리보기 모드면 그림을 그대로 둡니다 — 어느 쪽이든 화면에는 보여요.
import { cloud } from '../../lib/cloud'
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

/** 그림을 긴 쪽 최대 max px 의 WebP 로 줄입니다. 수업 카드(화면 약 860px)를 선명한 태블릿 화면에서 봐도 깨지지 않는 크기.
 *  투명 배경은 그대로 두고, 더 작아질 때만 바꿔요. 브라우저가 WebP 를 못 만들면 원본 그대로. */
export function shrinkData(data: string, max = 1600, q = 0.85): Promise<string> {
  // 이미 줄인 그림(작은 WebP)은 다시 줄이지 않음 — 열 때마다 화질이 떨어지지 않게
  if (data.startsWith('data:image/webp') && data.length < 550_000) return Promise.resolve(data)
  return new Promise(ok => {
    const img = new Image()
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height))
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k)
      const g = cv.getContext('2d'); if (!g) return ok(data)
      g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, cv.width, cv.height)
      const w = cv.toDataURL('image/webp', q)
      ok(w.startsWith('data:image/webp') && w.length < data.length ? w : data)
    }
    img.onerror = () => ok(data)
    img.src = data
  })
}

/** 마지막 업로드 결과: 보관함이 없으면 'missing' (setup.sql 실행 전) */
export let lastHostError: 'missing' | 'other' | null = null

/** 그림 하나를 보관함에 올리고 주소를 돌려줍니다. 실패하면 null */
export async function uploadImage(data: string, branchId: string): Promise<string | null> {
  if (!cloud || !branchId) return null
  const b = dataToBlob(await shrinkData(data)); if (!b) return null
  const path = `${branchId}/${await hashOf(b.blob)}.${b.ext}`
  const { error } = await cloud.storage.from(IMAGE_BUCKET).upload(path, b.blob, { contentType: b.blob.type, upsert: true, cacheControl: '31536000' })
  if (error) { lastHostError = /bucket|not found/i.test(error.message) ? 'missing' : 'other'; return null }
  lastHostError = null
  return cloud.storage.from(IMAGE_BUCKET).getPublicUrl(path).data.publicUrl
}

/** 코스 안에 아직 파일째 들어 있는 그림 수 */
export const inlineImageCount = (c: Course) => c.lessons.reduce((n, l) => n + l.steps.reduce((m, s) => m + (s.kind === 'slide' ? s.cards.filter(x => x.image?.startsWith('data:')).length : 0), 0), 0)

/** 수업을 열 때 그 주차 설명 그림을 한꺼번에 미리 받아 둡니다 (카드를 넘길 때 기다리지 않게) */
const warmed = new Set<string>()
export function preloadLessonImages(steps: { kind: string; cards?: SlideCard[] }[]) {
  for (const s of steps) if (s.kind === 'slide') for (const c of s.cards ?? []) {
    if (!c.image || c.image.startsWith('data:') || warmed.has(c.image)) continue
    warmed.add(c.image); const im = new Image(); im.decoding = 'async'; im.src = c.image
  }
}

/** 코스 안 모든 설명 카드의 파일째 그림을 보관함 주소로 바꿉니다. 올린 장수와 실패 장수를 함께 돌려줘요. */
export async function hostCourseImages(course: Course, branchId: string): Promise<{ course: Course; uploaded: number; kept: number; shrunk: number }> {
  let uploaded = 0, kept = 0, shrunk = 0
  const fix = async (c: SlideCard): Promise<SlideCard> => {
    if (!c.image?.startsWith('data:')) return c
    const url = await uploadImage(c.image, branchId)
    if (url) { uploaded++; return { ...c, image: url } }
    // 보관함에 못 올리면 그림을 줄여서 코스 안에 넣어 둠 (코스가 너무 커져 저장이 실패하지 않게)
    kept++
    const small = await shrinkData(c.image)
    if (small !== c.image) { shrunk++; return { ...c, image: small } }
    return c
  }
  const lessons = await Promise.all(course.lessons.map(async l => ({
    ...l, steps: await Promise.all(l.steps.map(async s => s.kind === 'slide' ? { ...s, cards: await Promise.all(s.cards.map(fix)) } : s)),
  })))
  return { course: { ...course, lessons }, uploaded, kept, shrunk }
}

/** 편집 화면에서 고른 그림 파일을 1280px 이하 JPEG 로 줄여 data 주소로 만듭니다. */
export function fileToSmallImage(file: File, max = 1600): Promise<string> {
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
