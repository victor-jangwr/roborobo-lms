// EduCode 코스 파일 (.educode.json): 밖(Claude 스킬 등)에서 만든 수업을 LMS로 가져오기 / 내보내기
import { safeFrameUrl, safeImageUrl } from '../../lib/safeUrl'
import type { Course, StepKey } from './types'

const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`

// ── 코스 파일 (.educode.json) ────────────────
export interface CourseFile { format: 'educode-course'; version: 1; savedAt: string; course: Omit<Course, 'branchId'>; keys?: StepKey[] }
export function courseToFile(c: Course, allKeys: StepKey[]): string {
  const { branchId: _b, ...rest } = c; void _b
  const ids = new Set(c.lessons.flatMap(l => l.steps.map(s => s.id)))
  return JSON.stringify({ format: 'educode-course', version: 1, savedAt: new Date().toISOString(), course: rest, keys: allKeys.filter(k => ids.has(k.id)) } satisfies CourseFile, null, 2)
}
export function fileToCourse(text: string, branchId: string): { course: Course; keys: StepKey[] } {
  const f = JSON.parse(text) as Partial<CourseFile>
  if (f.format !== 'educode-course' || !f.course) throw new Error('EduCode 코스 파일이 아니에요')
  const c = f.course
  if (!Array.isArray(c.lessons)) throw new Error('파일에 주차 내용이 없어요')
  // 같은 파일을 여러 번 불러와도 겹치지 않게 새 번호 (정답 코드도 새 번호로 옮김)
  const old = new Map((f.keys ?? []).map(k => [k.id, k.code]))
  const keys: StepKey[] = []
  // 파일 속 주소는 안전한 것만 남김 (javascript: 같은 주소로 몰래 코드가 실행되지 않게)
  const clean = (s: Record<string, unknown>) => {
    const o = { ...s }
    if ('embedUrl' in o) o.embedUrl = safeFrameUrl(o.embedUrl as string)
    if ('target' in o) o.target = safeImageUrl(o.target as string)
    if (Array.isArray(o.cards)) o.cards = (o.cards as Record<string, unknown>[]).map(cd => ({ ...cd, image: safeImageUrl(cd.image as string) }))
    return o
  }
  const course = { ...c, id: rid('course'), branchId, lessons: c.lessons.map(l => ({ ...l, id: rid('ls'), steps: l.steps.map(s => { const id = rid('st'); const k = old.get(s.id); if (k) keys.push({ id, code: k }); return { ...clean(s as unknown as Record<string, unknown>), id } }) })) } as Course
  return { course, keys }
}
export function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
