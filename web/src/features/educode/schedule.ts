// 주차 자동 오픈: 배정 시작일부터 반 수업 요일마다 한 주차씩 열림 (휴강한 날은 건너뜀)
import type { ClassSlot, Klass } from '../../lib/types'
import type { ClassCourse, Course } from './types'

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const parse = (s: string) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
const wd = (d: Date) => (d.getDay() === 0 ? 7 : d.getDay())   // 1=월 … 7=일
const weekKey = (d: Date) => { const m = new Date(d); m.setDate(d.getDate() - (wd(d) - 1)); return iso(m) }
const DAY = ['', '월', '화', '수', '목', '금', '토', '일']
export const fmtDay = (s: string) => { const d = parse(s); return `${d.getMonth() + 1}/${d.getDate()}(${DAY[wd(d)]})` }

/** 수업 날짜들: 주마다 그 반의 첫 수업 요일 하나씩, 휴강일은 빼고 다음 주로 밀림 */
export function sessionDates(start: string, slots: ClassSlot[] | undefined, count: number, skips: string[] = []): string[] {
  const days = new Set((slots ?? []).map(s => (s.weekday === 0 ? 7 : s.weekday)))
  const out: string[] = []
  if (!start || count <= 0) return out
  const d = parse(start), seen = new Set<string>()
  for (let i = 0; i < 400 && out.length < count; i++, d.setDate(d.getDate() + 1)) {
    const dayOk = days.size ? days.has(wd(d)) : wd(d) === wd(parse(start))
    if (!dayOk) continue
    const k = weekKey(d), s = iso(d)
    if (seen.has(k)) continue
    if (skips.includes(s)) { seen.add(k); continue }
    seen.add(k); out.push(s)
  }
  return out
}

export const orderedLessons = (course: Course) => [...course.lessons].sort((a, b) => a.week - b.week)

/** 레슨별 자동 오픈 날짜 */
export function openPlan(cc: ClassCourse, klass: Klass | undefined, course: Course): Map<string, string> {
  const ls = orderedLessons(course)
  const dates = sessionDates(cc.start, klass?.slots, ls.length, cc.skips ?? [])
  return new Map(ls.map((l, i) => [l.id, dates[i] ?? '']))
}

export function lessonOpen(cc: ClassCourse, klass: Klass | undefined, course: Course, lessonId: string, today: string): boolean {
  if (cc.openMode === 'all' || cc.openedLessons.includes(lessonId)) return true
  if (cc.openMode !== 'auto') return false
  const d = openPlan(cc, klass, course).get(lessonId)
  return !!d && d <= today
}
