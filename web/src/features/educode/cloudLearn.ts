// 서버(Supabase) 모드의 학생 접속: 이름 + PIN → 토큰, 내 데이터만 읽고 내 진도·보상만 저장
import { cloud, isCloud } from '../../lib/cloud'
import { useStore } from '../../lib/store'
import type { Learner, LessonProgress } from './types'
import { fromServer, toServer } from '../../lib/pgsafe'

/** 학생 접속 지점: 링크(?learn=지점) → 이 기기에 기억된 지점 순서 */
export const learnBranch = () => {
  const q = new URLSearchParams(location.search).get('learn') || ''
  try {
    if (q) { localStorage.setItem('educode-branch', q); return q }
    return localStorage.getItem('educode-branch') || ''
  } catch { return q }
}
const TOKEN_KEY = 'educode-token'
export const getToken = () => { try { return localStorage.getItem(TOKEN_KEY) } catch { return null } }
const setToken = (t: string | null) => { try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY) } catch { /* 저장 불가 */ } }

export async function cloudLogin(name: string, pin: string): Promise<{ ok: true; id: string } | { ok: false; msg: string }> {
  const branch = learnBranch()
  if (!branch) return { ok: false, msg: '이 기기에서는 처음이에요. 선생님께 받은 학생 접속 링크로 한 번만 들어와 주세요.' }
  const { data, error } = await cloud!.rpc('lms_learn_login', { p_branch: branch, p_name: name.trim(), p_pin: pin.trim() })
  if (error) {
    console.warn('[EduCode] 로그인 오류', error)
    const missing = error.code === 'PGRST202' || /could not find the function|does not exist/i.test(error.message)
    return { ok: false, msg: missing ? '서버에 학생 로그인 기능이 아직 설치되지 않았어요. 선생님께 알려 주세요. (educode.sql 실행 필요)' : `서버 오류가 났어요: ${error.message}` }
  }
  const r = data as { ok: boolean; msg?: string; token?: string; student_id?: string }
  if (!r.ok) return { ok: false, msg: r.msg ?? '들어가지 못했어요.' }
  setToken(r.token!)
  const ok = await cloudLoad()
  return ok ? { ok: true, id: r.student_id! } : { ok: false, msg: '내 수업 정보를 불러오지 못했어요.' }
}

let lastSaved = new Map<string, string>()
/** 서버에서 내 데이터를 받아 화면용 저장소에 넣음 */
export async function cloudLoad(): Promise<boolean> {
  const token = getToken(); if (!token || !cloud) return false
  const { data, error } = await cloud.rpc('lms_learn_state', { p_token: token })
  if (error || !data) { setToken(null); return false }
  const d = fromServer(data) as Record<string, unknown> & { progress: LessonProgress[]; learners: Learner[]; academyName?: string; studentId: string }
  const cur = useStore.getState()
  // 서버에서 받은 내 진도가 이미 저장된 것으로 기록 (다시 올리지 않도록)
  for (const p of d.progress) if (p.studentId === d.studentId) lastSaved.set(`progress:${p.id}`, JSON.stringify(p))
  for (const l of d.learners) lastSaved.set(`learners:${l.id}`, JSON.stringify(l))
  // 아직 안 올라간 내 변경(진행 중 저장 대기)은 유지
  const mine = (arr: LessonProgress[]) => arr.filter(p => p.studentId === d.studentId)
  const localMine = new Map(mine(cur.progress).map(p => [p.id, p]))
  const progress = d.progress.map(p => {
    const l = localMine.get(p.id)
    return l && l.updatedAt > p.updatedAt ? l : p
  })
  for (const [id, p] of localMine) if (!progress.some(x => x.id === id)) progress.push(p)
  useStore.setState({
    students: d.students as never, enrollments: d.enrollments as never, classes: d.classes as never, teachers: d.teachers as never,
    classCourses: d.classCourses as never, courses: d.courses as never, progress,
    learners: d.learners.length ? d.learners : cur.learners.filter(l => l.id === d.studentId),
    settings: { ...cur.settings, academyName: d.academyName ?? cur.settings.academyName },
  })
  return true
}

/** 내 진도·보상이 바뀌면 서버에 저장 (0.6초 모아서) */
let timer: ReturnType<typeof setTimeout> | null = null
let poll: ReturnType<typeof setInterval> | null = null
export function startCloudLearn(studentId: string) {
  if (!isCloud) return () => {}
  const push = async () => {
    const token = getToken(); if (!token) return
    const s = useStore.getState()
    const items: [string, string, unknown][] = [
      ...s.progress.filter(p => p.studentId === studentId).map(p => ['progress', p.id, p] as [string, string, unknown]),
      ...s.learners.filter(l => l.id === studentId).map(l => ['learners', l.id, l] as [string, string, unknown]),
    ]
    for (const [kind, id, data] of items) {
      const k = `${kind}:${id}`, j = JSON.stringify(data)
      if (lastSaved.get(k) === j) continue
      const { data: ok } = await cloud!.rpc('lms_learn_save', { p_token: token, p_kind: kind, p_id: id, p_data: toServer(data) })
      if (ok) lastSaved.set(k, j)
    }
  }
  const unsub = useStore.subscribe((s, prev) => {
    if (s.progress === prev.progress && s.learners === prev.learners) return
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => void push(), 600)
  })
  // 라이브 수업(선생님이 스텝을 여는 것)과 반 친구 진도를 4초마다 새로 받기
  poll = setInterval(() => { void push().then(() => cloudLoad()) }, 4000)
  return () => { unsub(); if (poll) clearInterval(poll); if (timer) clearTimeout(timer) }
}
export function cloudLogout() { setToken(null); lastSaved = new Map() }
