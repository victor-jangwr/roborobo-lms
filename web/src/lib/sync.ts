// 화면 상태 ↔ 서버(lms_records) 동기화.
// 화면에서 바뀐 항목만 골라 서버에 저장하고, 다른 기기에서 바뀐 내용은 실시간으로 받아 반영합니다.
import type { RealtimeChannel } from '@supabase/supabase-js'
import { cloud } from './cloud'
import { buildSeed, defaultSettings, type DB } from './seed'
import { seedCourses } from '../features/educode/content'
import { useStore } from './store'
import { fromServer, toServer } from './pgsafe'
import type { Settings } from './types'
import { hm, termFor, ymd } from './util'

export const KINDS = ['teachers', 'terms', 'classes', 'students', 'enrollments', 'attendances', 'makeups', 'sms', 'products',
  'discountRules', 'studentDiscounts', 'invoices', 'payments', 'consults', 'channels', 'messages', 'courses', 'classCourses', 'progress', 'learners', 'stepKeys'] as const
type Kind = typeof KINDS[number]
type Item = { id: string }
type Snap = { [K in Kind]: Item[] } & { settings: Settings; reads: DB['reads'] }

const KIND_LABEL: Record<string, string> = { settings: '설정', teachers: '강사 정보', terms: '학기', products: '상품·수강료', payments: '수납', discountRules: '할인 규칙', studentDiscounts: '학생 할인',
  students: '학생', classes: '반', invoices: '청구', consults: '상담', messages: '메시지', channels: '대화방', attendances: '출결', makeups: '보강', courses: '코스' }

export type SyncStatus = 'idle' | 'saving' | 'saved' | 'error' | 'offline'
let status: SyncStatus = 'idle'
const listeners = new Set<(s: SyncStatus) => void>()
export const onSyncStatus = (f: (s: SyncStatus) => void) => { listeners.add(f); f(status); return () => { listeners.delete(f) } }
const setStatus = (s: SyncStatus) => { status = s; listeners.forEach(f => f(s)) }

let branchId = ''
let userId = ''
let snap: Snap | null = null
let applying = false
let timer: ReturnType<typeof setTimeout> | null = null
let unsub: (() => void) | null = null
let channel: RealtimeChannel | null = null

const pick = (s: ReturnType<typeof useStore.getState>): Snap => {
  const o = { settings: s.settings, reads: s.reads } as Snap
  for (const k of KINDS) (o as unknown as Record<string, unknown>)[k] = s[k]
  return o
}

/** 서버에서 지점 데이터를 모두 읽어 옵니다. 비어 있으면 0 을 돌려줍니다. */
export async function loadBranch(bid: string, uid: string): Promise<number> {
  branchId = bid; userId = uid
  try { localStorage.setItem('educode-branch', bid) } catch { /* 저장 불가 */ }
  const rows: { kind: string; id: string; data: unknown }[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await cloud!.from('lms_records').select('kind,id,data').eq('branch_id', bid).order('kind').order('id').range(from, from + 999)
    if (error) throw error
    rows.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  if (!rows.length) return 0
  const db: Record<string, unknown> = { settings: { ...defaultSettings }, reads: {} }
  for (const k of KINDS) db[k] = []
  for (const r0 of rows) {
    const r = { ...r0, data: fromServer(r0.data) }
    if (r.kind === 'settings') db.settings = { ...defaultSettings, ...(r.data as object) }
    else if (r.kind === 'reads') (db.reads as Record<string, unknown>)[r.id] = r.data
    else if ((KINDS as readonly string[]).includes(r.kind)) (db[r.kind] as unknown[]).push(r.data)
  }
  // 최신순으로 보여주는 목록
  ;(db.sms as { at: string }[]).sort((a, b) => b.at.localeCompare(a.at))
  ;(db.consults as { date: string; time: string }[]).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
  ;(db.messages as { at: string }[]).sort((a, b) => a.at.localeCompare(b.at))
  applying = true
  useStore.setState({ ...(db as Partial<DB>) })
  applying = false
  return rows.length
}

/** 빈 학원 · 예시 데이터로 처음 시작할 때 서버에 올림 */
export async function seedBranch(bid: string, branchName: string, withDemo: boolean) {
  const now = new Date(), today = ymd(now)
  let db: DB
  if (withDemo) {
    db = JSON.parse(JSON.stringify(buildSeed(today, hm(now))).replaceAll('"br_main"', JSON.stringify(bid))) as DB
    db.settings = { ...db.settings, academyName: branchName }
  } else {
    const t = termFor(today)
    db = {
      branches: [], teachers: [], classes: [], students: [], enrollments: [], attendances: [], makeups: [], sms: [], products: [],
      discountRules: [], studentDiscounts: [], invoices: [], payments: [], consults: [], reads: {},
      courses: seedCourses(bid), classCourses: [], progress: [], learners: [], stepKeys: [],
      terms: [{ id: 'term_cur', branchId: bid, name: t.name, start: t.start, end: t.end, status: 'running', vacations: [] }],
      channels: [
        { id: 'ch_notice', branchId: bid, name: '공지', kind: 'notice', members: 'all' },
        { id: 'ch_all', branchId: bid, name: '선생님 전체', kind: 'group', members: 'all' },
      ],
      messages: [],
      settings: { ...defaultSettings, academyName: branchName },
    }
  }
  const rows: { branch_id: string; kind: string; id: string; data: unknown; updated_by: string }[] = []
  for (const k of KINDS) for (const it of db[k] as Item[]) rows.push({ branch_id: bid, kind: k, id: it.id, data: toServer(it), updated_by: userId })
  rows.push({ branch_id: bid, kind: 'settings', id: 'main', data: db.settings, updated_by: userId })
  for (let i = 0; i < rows.length; i += 500) {
    const { error } = await cloud!.from('lms_records').upsert(rows.slice(i, i + 500))
    if (error) throw error
  }
}

// ── 코스 안전 보관: 서버 저장이 실패해도 새로고침·배포 후 되살릴 수 있게 이 기기에도 코스를 보관 ──
const backupKey = () => `educode-course-backup-${branchId}`
let lastBacked: unknown = null
// 지난번에 서버에 못 올라간 채 남은 코스 — 되살리거나 버릴 때까지 보관함에서 지우지 않음
let pending: { courses: DB['courses']; keys: DB['stepKeys'] } = { courses: [], keys: [] }
const pendingListeners = new Set<() => void>()
export const onPendingCourses = (f: () => void) => { pendingListeners.add(f); return () => { pendingListeners.delete(f) } }
export const pendingCourses = () => pending.courses
function backupCourses(s: ReturnType<typeof useStore.getState>) {
  if (!branchId || s.courses === lastBacked) return
  lastBacked = s.courses
  try {
    const mine = s.courses.filter(c => !c.id.startsWith('__preview'))
    const extra = pending.courses.filter(c => !mine.some(x => x.id === c.id))
    const ids = new Set(mine.flatMap(c => c.lessons.flatMap(l => l.steps.map(st => st.id))))
    localStorage.setItem(backupKey(), JSON.stringify({ at: new Date().toISOString(), courses: [...mine, ...extra], keys: [...s.stepKeys.filter(k => ids.has(k.id)), ...pending.keys] }))
  } catch { /* 저장 공간이 부족하면 건너뜀 */ }
}
/** 서버에는 없고 이 기기 보관함에만 있는 코스 (저장 실패로 사라질 뻔한 코스) */
export function unsavedBackupCourses(): { courses: DB['courses']; keys: DB['stepKeys'] } {
  try {
    const b = JSON.parse(localStorage.getItem(backupKey()) ?? 'null') as { courses: DB['courses']; keys: DB['stepKeys'] } | null
    if (!b) return { courses: [], keys: [] }
    const have = new Set(useStore.getState().courses.map(c => c.id))
    const courses = b.courses.filter(c => !have.has(c.id))
    const ids = new Set(courses.flatMap(c => c.lessons.flatMap(l => l.steps.map(st => st.id))))
    return { courses, keys: (b.keys ?? []).filter(k => ids.has(k.id)) }
  } catch { return { courses: [], keys: [] } }
}
export function restoreBackupCourses() {
  const { courses, keys } = pending
  pending = { courses: [], keys: [] }; pendingListeners.forEach(f => f())
  if (courses.length) useStore.setState(st => ({ courses: [...st.courses, ...courses.filter(c => !st.courses.some(x => x.id === c.id))], stepKeys: [...st.stepKeys, ...keys.filter(k => !st.stepKeys.some(x => x.id === k.id))] }))
  return courses.length
}
export function discardBackupCourses() { pending = { courses: [], keys: [] }; pendingListeners.forEach(f => f()); lastBacked = null; backupCourses(useStore.getState()) }

/** 화면 변경 → 서버 저장, 서버 변경 → 화면 반영 시작 */
export function startSync() {
  stopSync()
  snap = pick(useStore.getState())
  pending = unsavedBackupCourses(); pendingListeners.forEach(f => f())
  if (!pending.courses.length) backupCourses(useStore.getState())
  unsub = useStore.subscribe((s) => {
    if (applying || !snap) return
    if (s.courses !== snap.courses) backupCourses(s)
    if (KINDS.some(k => s[k] !== snap![k]) || s.settings !== snap.settings || s.reads !== snap.reads) schedule(500)
  })
  channel = cloud!.channel(`lms-${branchId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'lms_records', filter: `branch_id=eq.${branchId}` }, (p) => applyRemote(p as unknown as Remote))
    .subscribe((st) => { if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT') setStatus('offline') })
  window.addEventListener('beforeunload', warnUnsaved)
}

export function stopSync() {
  unsub?.(); unsub = null
  if (channel) { cloud?.removeChannel(channel); channel = null }
  if (timer) { clearTimeout(timer); timer = null }
  window.removeEventListener('beforeunload', warnUnsaved)
}

function warnUnsaved(e: BeforeUnloadEvent) { if (timer || status === 'saving') { e.preventDefault() } }

function schedule(ms: number) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => { timer = null; void flush() }, ms)
}

let flushing = false
export async function flush() {
  if (!snap || !cloud) return
  if (flushing) { schedule(300); return }
  flushing = true
  const cur = pick(useStore.getState())
  const prev = snap
  const ups: { branch_id: string; kind: string; id: string; data: unknown; updated_at: string; updated_by: string }[] = []
  const dels: { kind: string; ids: string[] }[] = []
  const at = new Date().toISOString()
  for (const k of KINDS) {
    if (cur[k] === prev[k]) continue
    const pm = new Map(prev[k].map(x => [x.id, x]))
    for (const x of cur[k]) { if (x.id.startsWith('__preview')) { pm.delete(x.id); continue } if (pm.get(x.id) !== x) ups.push({ branch_id: branchId, kind: k, id: x.id, data: toServer(x), updated_at: at, updated_by: userId }); pm.delete(x.id) }
    for (const id of [...pm.keys()]) if (id.startsWith('__preview')) pm.delete(id)
    if (pm.size) dels.push({ kind: k, ids: [...pm.keys()] })
  }
  if (cur.settings !== prev.settings) ups.push({ branch_id: branchId, kind: 'settings', id: 'main', data: toServer(cur.settings), updated_at: at, updated_by: userId })
  if (cur.reads !== prev.reads) for (const [m, v] of Object.entries(cur.reads)) if (v !== prev.reads[m]) ups.push({ branch_id: branchId, kind: 'reads', id: m, data: toServer(v), updated_at: at, updated_by: userId })
  snap = cur
  if (!ups.length && !dels.length) { flushing = false; return }
  setStatus('saving')
  try {
    // 코스는 크기가 커서 하나씩 저장 — 한 코스가 실패해도 다른 변경은 저장되고, 어떤 코스가 문제인지 알 수 있어요
    const big = ups.filter(u => u.kind === 'courses'), small = ups.filter(u => u.kind !== 'courses')
    const failed: string[] = []; let firstErr: unknown = null
    const denied: string[] = []   // 권한이 없어 서버가 거절한 변경 — 다시 보내도 안 되니 재시도하지 않음
    const isDenied = (e: { code?: string } | null) => e?.code === '42501'
    for (const u of big) {
      const { error } = await cloud.from('lms_records').upsert(u)
      if (isDenied(error)) denied.push(u.kind)
      else if (error) { failed.push((u.data as { title?: string }).title || u.id); firstErr ??= error }
    }
    for (let i = 0; i < small.length; i += 500) {
      const part = small.slice(i, i + 500)
      const { error } = await cloud.from('lms_records').upsert(part)
      if (!error) continue
      if (!isDenied(error)) throw error
      // 묶음 중 어떤 줄이 거절됐는지 하나씩 다시 보내 확인
      for (const u of part) {
        const r = await cloud.from('lms_records').upsert(u)
        if (isDenied(r.error)) denied.push(u.kind)
        else if (r.error) throw r.error
      }
    }
    if (denied.length) {
      const names = [...new Set(denied)].map(k => KIND_LABEL[k] ?? k).join(', ')
      useStore.getState().toast({ title: '권한이 없어 저장되지 않은 변경이 있어요', body: `${names} — 원장님 계정에서 바꿔 주세요. 새로고침하면 서버 내용으로 돌아가요.`, tone: 'warn' })
    }
    if (failed.length) {
      const msg = (firstErr as { message?: string })?.message ?? ''
      useStore.getState().toast({ title: `코스 「${failed.join('」, 「')}」가 서버에 저장되지 않았어요`, body: `이 컴퓨터에는 따로 보관해 두었어요. 다시 열면 '되살리기'로 복구할 수 있어요.${msg ? ` (${msg.slice(0, 80)})` : ''}`, tone: 'bad' })
      throw firstErr
    }
    for (const d of dels) {
      for (let i = 0; i < d.ids.length; i += 200) {
        const { error } = await cloud.from('lms_records').delete().eq('branch_id', branchId).eq('kind', d.kind).in('id', d.ids.slice(i, i + 200))
        if (error) throw error
      }
    }
    setStatus('saved')
  } catch (e) {
    console.warn('[sync] 저장 실패', e)
    // 실패한 변경은 다음에 다시 보내도록 이전 기준으로 되돌림
    const now = snap
    snap = { ...now } as Snap
    for (const k of KINDS) if (cur[k] !== prev[k]) (snap as Record<string, unknown>)[k] = prev[k]
    if (cur.settings !== prev.settings) snap.settings = prev.settings
    if (cur.reads !== prev.reads) snap.reads = prev.reads
    setStatus(navigator.onLine ? 'error' : 'offline')
    schedule(5000)
  } finally { flushing = false }
}

interface Remote {
  eventType: 'INSERT' | 'UPDATE' | 'DELETE'
  new: { branch_id: string; kind: string; id: string; data: unknown; updated_by: string | null }
  old: { branch_id?: string; kind?: string; id?: string }
}

function applyRemote(p: Remote) {
  if (!snap) return
  if (p.eventType === 'DELETE') {
    const { kind, id, branch_id } = p.old
    if (!kind || !id || (branch_id && branch_id !== branchId) || !(KINDS as readonly string[]).includes(kind)) return
    const k = kind as Kind
    const st = useStore.getState()
    if (!(st[k] as Item[]).some(x => x.id === id)) return
    applying = true
    useStore.setState({ [k]: (st[k] as Item[]).filter(x => x.id !== id) } as Partial<DB>)
    snap = { ...snap, [k]: snap[k].filter(x => x.id !== id) }
    applying = false
    if (k === 'courses') backupCourses(useStore.getState())   // 다른 기기에서 지운 코스는 보관함에서도 정리
    return
  }
  const r = { ...p.new, data: fromServer(p.new.data) }
  if (r.branch_id !== branchId) return
  if (r.updated_by && r.updated_by === userId) return   // 내가 보낸 변경이 되돌아온 것
  applying = true
  if (r.kind === 'settings') {
    const v = { ...defaultSettings, ...(r.data as object) } as Settings
    useStore.setState({ settings: v }); snap = { ...snap, settings: v }
  } else if (r.kind === 'reads') {
    const reads = { ...useStore.getState().reads, [r.id]: r.data as Record<string, string> }
    useStore.setState({ reads }); snap = { ...snap, reads: { ...snap.reads, [r.id]: r.data as Record<string, string> } }
  } else if ((KINDS as readonly string[]).includes(r.kind)) {
    const k = r.kind as Kind
    const item = r.data as Item
    const put = (arr: Item[]) => {
      const i = arr.findIndex(x => x.id === item.id)
      if (i >= 0) { const c = arr.slice(); c[i] = item; return c }
      return k === 'sms' || k === 'consults' ? [item, ...arr] : [...arr, item]
    }
    const isNew = !(useStore.getState()[k] as Item[]).some(x => x.id === item.id)
    useStore.setState({ [k]: put(useStore.getState()[k] as Item[]) } as Partial<DB>)
    snap = { ...snap, [k]: put(snap[k]) }
    // 통화 녹음이 정리돼 들어오면 알림
    const c = item as unknown as { source?: string; status?: string; teacherId?: string; studentId?: string }
    if (k === 'consults' && isNew && c.source === 'call' && c.status === 'draft') {
      const st = useStore.getState()
      const me = st.session
      if (me && (me.role !== 'teacher' || me.teacherId === c.teacherId)) {
        const name = st.students.find(x => x.id === c.studentId)?.name ?? ''
        setTimeout(() => st.toast({ title: `${name} 학부모 통화가 정리됐어요`, body: '상담 → 검토 대기에서 확인하고 저장하세요', tone: 'info' }), 0)
      }
    }
  }
  applying = false
}

/** 실패한 문자 다시 보내기 */
export async function retrySms(smsId: string) {
  const { error } = await cloud!.rpc('lms_retry_sms', { p_sms_id: smsId })
  if (error) throw error
}
