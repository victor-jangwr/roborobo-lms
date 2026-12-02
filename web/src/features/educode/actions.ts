// EduCode 동작: 학생 로그인, 진도 저장, 보상, 강사 수업 진행
import { lessonOpen, openPlan } from './schedule'
import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { useStore } from '../../lib/store'
import { isCloud } from '../../lib/cloud'
import type { ClassCourse, Course, Learner, LessonProgress, StepRecord, ThemeName } from './types'
import { DAILY_COIN_CAP, REWARD, SHOP, levelOf, newLearner } from './content'

type S = ReturnType<typeof useStore.getState>
const S = () => useStore.getState()
const nowStr = () => { const c = S().clock; return `${c.date} ${c.time}` }
const today = () => S().clock.date

// ── 학생 세션 (선생님 로그인과 따로 저장)
export const useLearnSession = create<{ studentId: string | null; set: (id: string | null) => void }>()(persist(
  (set) => ({ studentId: null, set: (id) => set({ studentId: id }) }),
  { name: 'educode-student', storage: createJSONStorage(() => localStorage) },
))

// 같은 브라우저의 다른 탭(선생님 화면)에서 바뀐 내용을 바로 반영 — 미리보기 모드 라이브 수업용
if (typeof window !== 'undefined' && !isCloud) {
  window.addEventListener('storage', (e) => { if (e.key === 'roborobo-lms-preview') void useStore.persist.rehydrate() })
}

const fails = new Map<string, { n: number; until: number }>()
export function studentLogin(name: string, pin: string): { ok: true; id: string } | { ok: false; msg: string } {
  const key = name.trim()
  const f = fails.get(key)
  if (f && f.until > Date.now()) return { ok: false, msg: `PIN을 5번 틀려서 ${Math.ceil((f.until - Date.now()) / 60000)}분 동안 잠겼어요. 선생님께 말씀해 주세요.` }
  const st = S().students.filter(s => s.status !== 'left' && s.name === key)
  if (!st.length) return { ok: false, msg: '이 이름의 학생을 찾지 못했어요. 이름을 다시 확인해 주세요.' }
  const hit = st.find(s => s.code === pin.trim())
  if (!hit) {
    const n = (f?.n ?? 0) + 1
    fails.set(key, { n, until: n >= 5 ? Date.now() + 10 * 60000 : 0 })
    return { ok: false, msg: n >= 5 ? 'PIN을 5번 틀려서 10분 동안 잠겼어요.' : `PIN이 맞지 않아요. (${n}/5)` }
  }
  fails.delete(key)
  return { ok: true, id: hit.id }
}

export function learnerOf(s: S, id: string): Learner { return s.learners.find(l => l.id === id) ?? newLearner(id) }
function putLearner(l: Learner) {
  useStore.setState(s => ({ learners: s.learners.some(x => x.id === l.id) ? s.learners.map(x => x.id === l.id ? l : x) : [...s.learners, l] }))
}

/** 보상 지급 — 같은 활동은 한 번만, 코인은 하루 상한 */
export function award(studentId: string, key: string, xp: number, coin: number, ignoreCap = false): { xp: number; coin: number; levelUp?: number } | null {
  const l = learnerOf(S(), studentId)
  if (l.claimed.includes(key)) return null
  const d = today()
  const used = l.coinDay?.date === d ? l.coinDay.amount : 0
  const give = ignoreCap ? coin : Math.max(0, Math.min(coin, DAILY_COIN_CAP - used))
  const before = levelOf(l.xp).level
  const next: Learner = { ...l, xp: l.xp + xp, coins: l.coins + give, claimed: [...l.claimed, key], coinDay: ignoreCap ? l.coinDay : { date: d, amount: used + give } }
  putLearner(next)
  const after = levelOf(next.xp).level
  return { xp, coin: give, levelUp: after > before ? after : undefined }
}

export const progressId = (studentId: string, lessonId: string) => `${studentId}__${lessonId}`
export function getProgress(s: S, studentId: string, lessonId: string) { return s.progress.find(p => p.id === progressId(studentId, lessonId)) }

export function saveStep(ctx: { studentId: string; courseId: string; lessonId: string; classId: string }, stepId: string, patch: Partial<StepRecord>, current?: number) {
  const id = progressId(ctx.studentId, ctx.lessonId)
  useStore.setState(s => {
    const ex = s.progress.find(p => p.id === id)
    const base: LessonProgress = ex ?? { id, ...ctx, steps: {}, current: 0, startedAt: nowStr(), updatedAt: nowStr() }
    const prev: StepRecord = base.steps[stepId] ?? { done: false, attempts: 0, hints: 0 }
    const rec: StepRecord = { ...prev, ...patch, at: nowStr() }
    const next: LessonProgress = { ...base, steps: { ...base.steps, [stepId]: rec }, current: current ?? base.current, updatedAt: nowStr() }
    return { progress: ex ? s.progress.map(p => p.id === id ? next : p) : [...s.progress, next] }
  })
}
export function setCurrent(studentId: string, lessonId: string, current: number) {
  const id = progressId(studentId, lessonId)
  useStore.setState(s => ({ progress: s.progress.map(p => p.id === id ? { ...p, current: Math.max(p.current, current), updatedAt: nowStr() } : p) }))
}
export function finishLesson(studentId: string, lessonId: string, selfEval: LessonProgress['selfEval']) {
  const id = progressId(studentId, lessonId)
  useStore.setState(s => ({ progress: s.progress.map(p => p.id === id ? { ...p, selfEval, doneAt: p.doneAt ?? nowStr(), updatedAt: nowStr() } : p) }))
}

/** 코스 수료 판정 → 배지·수료증 */
export function checkCourse(studentId: string, course: Course): { cert?: Learner['certs'][number] } {
  const s = S()
  const l = learnerOf(s, studentId)
  if (l.certs.some(c => c.courseId === course.id)) return {}
  const allDone = course.lessons.every(ls => getProgress(s, studentId, ls.id)?.doneAt)
  if (!allDone) return {}
  const missions = course.lessons.flatMap(ls => ls.steps.filter(st => !st.bonus && (st.kind === 'mission' || st.kind === 'modify' || st.kind === 'bug')).map(st => getProgress(s, studentId, ls.id)?.steps[st.id]?.correct))
  const rate = missions.length ? missions.filter(Boolean).length / missions.length : 1
  if (rate < course.passRate) return {}
  const no = `EC-${today().replace(/-/g, '')}-${studentId.slice(-4).toUpperCase()}${Math.floor(Math.random() * 90 + 10)}`
  const cert = { courseId: course.id, at: today(), no }
  putLearner({ ...learnerOf(S(), studentId), badges: [...l.badges, { courseId: course.id, at: today() }], certs: [...l.certs, cert] })
  award(studentId, `cert:${course.id}`, REWARD.cert.xp, REWARD.cert.coin, true)
  return { cert }
}

// ── 학생이 볼 수 있는 수업
export interface MyCourse { cc: ClassCourse; course: Course; className: string; open: (lessonId: string) => boolean; openOn: (lessonId: string) => string | undefined; daysLeft: number }
export function myCourses(s: S, studentId: string): MyCourse[] {
  const d = s.clock.date
  const classIds = s.enrollments.filter(e => e.studentId === studentId && (!e.end || e.end >= d)).map(e => e.classId)
  return s.classCourses
    .filter(cc => classIds.includes(cc.classId) && cc.start <= d && cc.end >= d)
    .map(cc => {
      const course = s.courses.find(c => c.id === cc.courseId)
      if (!course) return null
      const daysLeft = Math.round((Date.parse(cc.end) - Date.parse(d)) / 864e5)
      return { cc, course, className: s.classes.find(k => k.id === cc.classId)?.name ?? '', daysLeft, open: (lid: string) => lessonOpen(cc, s.classes.find(k => k.id === cc.classId), course, lid, d), openOn: (lid: string) => cc.openMode === 'auto' ? openPlan(cc, s.classes.find(k => k.id === cc.classId), course).get(lid) : undefined }
    })
    .filter((x): x is MyCourse => !!x)
}

// ── 펫·상점·테마
export function adoptPet(studentId: string, species: string, name: string) { putLearner({ ...learnerOf(S(), studentId), pet: { species, name, adoptedAt: today() } }) }
export function setTheme(studentId: string, theme: ThemeName) { putLearner({ ...learnerOf(S(), studentId), theme }) }
export function buy(studentId: string, itemId: string): string | null {
  const l = learnerOf(S(), studentId); const it = SHOP.find(x => x.id === itemId)
  if (!it) return '없는 아이템이에요.'
  if (l.owned.includes(itemId)) return null
  if (levelOf(l.xp).level < it.minLevel) return `레벨 ${it.minLevel}부터 살 수 있어요.`
  if (l.coins < it.price) return '코인이 부족해요.'
  putLearner({ ...l, coins: l.coins - it.price, owned: [...l.owned, itemId], equipped: [...l.equipped, itemId] })
  return null
}
export function toggleEquip(studentId: string, itemId: string) {
  const l = learnerOf(S(), studentId)
  putLearner({ ...l, equipped: l.equipped.includes(itemId) ? l.equipped.filter(x => x !== itemId) : [...l.equipped, itemId] })
}

// ── 반 협동 게이지: 반 학생들이 열린 차시에서 통과한 미션 수 / 전체
export function coopGauge(s: S, cc: ClassCourse) {
  const course = s.courses.find(c => c.id === cc.courseId)
  if (!course) return { done: 0, total: 0, pct: 0 }
  const studs = s.enrollments.filter(e => e.classId === cc.classId && (!e.end || e.end >= s.clock.date)).map(e => e.studentId)
  const lessons = course.lessons.filter(l => lessonOpen(cc, s.classes.find(k => k.id === cc.classId), course, l.id, s.clock.date))
  const steps = lessons.flatMap(l => l.steps.filter(st => !st.bonus && (st.kind === 'mission' || st.kind === 'modify' || st.kind === 'bug')).map(st => [l.id, st.id] as const))
  const total = studs.length * steps.length
  let done = 0
  for (const sid of studs) for (const [lid, stid] of steps) if (getProgress(s, sid, lid)?.steps[stid]?.correct) done++
  return { done, total, pct: total ? done / total : 0 }
}

// ── 강사: 코스 배정·수업 진행
const putCC = (cc: ClassCourse) => useStore.setState(s => ({ classCourses: s.classCourses.some(x => x.id === cc.id) ? s.classCourses.map(x => x.id === cc.id ? cc : x) : [...s.classCourses, cc] }))
export function assignCourse(v: { classId: string; courseId: string; start: string; end: string; openMode: ClassCourse['openMode']; skips?: string[] }) {
  const ex = S().classCourses.find(c => c.classId === v.classId && c.courseId === v.courseId)
  putCC({ ...(ex ?? { id: `cc_${v.classId}_${Math.random().toString(36).slice(2, 6)}`, openedLessons: [] }), ...v })
}
export function removeAssignment(id: string) { useStore.setState(s => ({ classCourses: s.classCourses.filter(c => c.id !== id) })) }
export function startLesson(ccId: string, lessonId: string) {
  const cc = S().classCourses.find(c => c.id === ccId); if (!cc) return
  putCC({ ...cc, openedLessons: cc.openedLessons.includes(lessonId) ? cc.openedLessons : [...cc.openedLessons, lessonId], live: { lessonId, openStep: 0, at: nowStr() } })
}
export function openNextStep(ccId: string, max: number) {
  const cc = S().classCourses.find(c => c.id === ccId); if (!cc?.live) return
  putCC({ ...cc, live: { ...cc.live, openStep: Math.min(max - 1, cc.live.openStep + 1), at: nowStr() } })
}
export function openAllSteps(ccId: string, max: number) {
  const cc = S().classCourses.find(c => c.id === ccId); if (!cc?.live) return
  putCC({ ...cc, live: { ...cc.live, openStep: max - 1, at: nowStr() } })
}
export function endLive(ccId: string) { const cc = S().classCourses.find(c => c.id === ccId); if (cc) putCC({ ...cc, live: undefined }) }
