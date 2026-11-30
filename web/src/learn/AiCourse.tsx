// AI로 코스 만들기: 코스 정보 → 주차 계획(AI 추천·직접 수정) → 주차별 수업 자동 생성·검사 → 코스로 저장 / 파일로 저장
import { AlertCircle, CheckCircle2, Copy, Loader2, RefreshCw, Sparkles, Wand2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button, Field, Input, Modal, Select } from '../components/ui'
import { useStore } from '../lib/store'
import fnCode from '../../../supabase/functions/lms-learn-generate/index.ts?raw'
import { aiLesson, aiOutline, aiPing, courseToFile, download, type WeekPlan } from './ai'
import type { Course, Lesson, StepKey, Subject } from './types'

const SUBJECTS: { v: Subject; label: string }[] = [{ v: 'python', label: '파이썬' }, { v: 'c', label: 'C 언어' }, { v: 'scratch', label: '스크래치' }, { v: 'robot', label: '로봇 조립' }]
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`
const DRAFT = 'educode-ai-draft'

type Row = WeekPlan & { status: 'wait' | 'run' | 'done' | 'fail'; msg?: string; lesson?: Lesson; issues?: { stepId: string; msg: string }[]; keys?: StepKey[] }
interface Draft { title: string; subject: Subject; level: string; weeks: number; notes: string; badge: string; rows: Row[]; stage: 'info' | 'plan' | 'make' }

const loadDraft = (): Draft | null => { try { const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null'); return d && Array.isArray(d.rows) ? d : null } catch { return null } }

/** 서버 함수 상태 확인 + 설치 안내 */
export function useAiServer() {
  const [st, setSt] = useState<{ ok: boolean; key?: boolean; model?: string; msg?: string } | null>(null)
  const check = () => { setSt(null); aiPing().then(r => setSt({ ok: !!r.ok, key: r.key, model: r.model })).catch(e => setSt({ ok: false, msg: (e as Error).message })) }
  useEffect(check, [])
  return { st, check }
}
export function AiSetup({ st, check }: ReturnType<typeof useAiServer>) {
  const toast = useStore(s => s.toast)
  if (!st) return <div className="flex items-center gap-2 text-[13px] text-muted p-3 rounded-lg bg-sunken"><Loader2 size={14} className="animate-spin" />AI 서버 확인 중…</div>
  if (st.ok && st.key) return <div className="flex items-center gap-2 text-[13px] text-emerald-700 p-3 rounded-lg bg-emerald-50"><CheckCircle2 size={14} />AI 서버 연결됨 · {st.model}</div>
  return (
    <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-[13.5px] leading-relaxed">
      <div className="font-bold flex items-center gap-1.5"><AlertCircle size={15} className="text-amber-600" />AI 수업 만들기 서버를 한 번만 설치해 주세요 (5분)</div>
      <ol className="mt-2 grid gap-1.5 list-decimal pl-5">
        <li>Supabase → <b>Edge Functions</b> → <b>Deploy a new function</b> → <b>Via Editor</b></li>
        <li>이름: <code className="px-1 rounded bg-white">lms-learn-generate</code> · 아래 버튼으로 코드를 복사해 <code className="px-1 rounded bg-white">index.ts</code>에 붙여 넣고 <b>Deploy</b> (Verify JWT는 켠 채로)
          <div className="mt-1.5"><Button size="sm" icon={<Copy size={13} />} onClick={() => { void navigator.clipboard?.writeText(fnCode); toast({ title: 'AI 서버 코드를 복사했어요', tone: 'good' }) }}>코드 복사</Button></div></li>
        <li>Gemini 키: 상담 녹음 정리에서 이미 넣었다면 그대로 써요. 아니면 Edge Functions → <b>Secrets</b>에 <code className="px-1 rounded bg-white">GEMINI_API_KEY</code> 추가</li>
      </ol>
      <div className="flex items-center gap-3 mt-3">
        <Button size="sm" icon={<RefreshCw size={13} />} onClick={check}>다시 확인</Button>
        <span className="text-[12px] text-muted">{st.ok ? '서버는 있지만 Gemini 키가 없어요 (3번)' : st.msg}</span>
      </div>
    </div>
  )
}

export default function AiCourse({ onClose, onSaved }: { onClose: () => void; onSaved: (courseId: string) => void }) {
  const s = useStore()
  const server = useAiServer()
  const [d, setD] = useState<Draft>(() => loadDraft() ?? { title: '', subject: 'python', level: '초등 5~6학년', weeks: 12, notes: '', badge: '', rows: [], stage: 'info' })
  const [busy, setBusy] = useState(false), [err, setErr] = useState('')
  const stop = useRef(false)
  useEffect(() => { try { localStorage.setItem(DRAFT, JSON.stringify(d)) } catch { /* 용량 */ } }, [d])
  const set = (p: Partial<Draft>) => setD(x => ({ ...x, ...p }))
  const setRow = (i: number, p: Partial<Row>) => setD(x => ({ ...x, rows: x.rows.map((r, j) => (j === i ? { ...r, ...p } : r)) }))
  const ready = server.st?.ok && server.st.key
  const course = { title: d.title, subject: d.subject, level: d.level }

  const outline = async () => {
    setBusy(true); setErr('')
    try { const w = await aiOutline(course, d.weeks, d.notes); set({ rows: w.map(x => ({ ...x, status: 'wait' as const })), stage: 'plan' }) }
    catch (e) { setErr((e as Error).message) } finally { setBusy(false) }
  }
  const manual = () => set({ rows: Array.from({ length: d.weeks }, (_, i) => ({ week: i + 1, title: '', summary: '', topic: '', status: 'wait' as const })), stage: 'plan' })

  const makeOne = async (i: number, rows: Row[]) => {
    const r = rows[i]
    setRow(i, { status: 'run', msg: undefined })
    try {
      const prev = rows.slice(0, i).map(x => `${x.week}주차 ${x.title} (${x.topic})`)
      const out = await aiLesson(course, r, prev)
      setRow(i, { status: 'done', lesson: out.lesson, issues: out.issues, keys: out.keys })
    } catch (e) { setRow(i, { status: 'fail', msg: (e as Error).message }) }
  }
  const makeAll = async () => {
    set({ stage: 'make' }); setBusy(true); stop.current = false
    const rows = d.rows
    for (let i = 0; i < rows.length; i++) {
      if (stop.current) break
      if (rows[i].status === 'done') continue
      await makeOne(i, rows)
    }
    setBusy(false)
  }

  const save = () => {
    const lessons = d.rows.filter(r => r.lesson).map(r => r.lesson!)
    const c: Course = { id: rid('course'), branchId: s.session!.branchId, title: d.title, subject: d.subject, level: d.level, description: d.notes.split('\n')[0]?.slice(0, 80) ?? '', badge: { name: d.badge || d.title.toUpperCase().slice(0, 20), color: '#F4C77B' }, passRate: 0.8, lessons }
    const keys = d.rows.flatMap(r => r.keys ?? [])
    useStore.setState(st => ({ courses: [...st.courses, c], stepKeys: [...st.stepKeys, ...keys] }))
    s.toast({ title: `「${c.title}」 코스를 만들었어요`, body: `${lessons.length}주차 · 확인 필요한 곳은 편집 화면에서 주황색으로 보여요`, tone: 'good' })
    try { localStorage.removeItem(DRAFT) } catch { /* */ }
    onSaved(c.id)
  }
  const saveFile = () => {
    const lessons = d.rows.filter(r => r.lesson).map(r => r.lesson!)
    const c: Course = { id: 'file', branchId: '', title: d.title, subject: d.subject, level: d.level, description: '', badge: { name: d.badge || d.title, color: '#F4C77B' }, passRate: 0.8, lessons }
    download(`${d.title || 'educode'}.educode.json`, courseToFile(c, d.rows.flatMap(r => r.keys ?? [])))
  }

  const done = d.rows.filter(r => r.status === 'done').length
  const issues = d.rows.reduce((n, r) => n + (r.issues?.length ?? 0), 0)

  return (
    <Modal open onClose={() => { if (!busy || confirm('만드는 중이에요. 닫아도 지금까지 만든 건 이 기기에 남아 있어요. 닫을까요?')) { stop.current = true; onClose() } }} title={<span className="flex items-center gap-2"><Sparkles size={18} className="text-accent" />AI로 코스 만들기</span>}
      sub={d.stage === 'info' ? '1. 코스 정보' : d.stage === 'plan' ? '2. 주차 계획 확인' : '3. 수업 만들기'} width={960}
      footer={d.stage === 'info' ? <>
        <Button onClick={manual} disabled={!d.title.trim()}>주차 계획 직접 쓰기</Button>
        <Button variant="primary" icon={busy ? <Loader2 size={15} className="animate-spin" /> : <Wand2 size={15} />} disabled={!d.title.trim() || busy || !ready} onClick={outline}>{busy ? '주차 계획 만드는 중…' : 'AI로 주차 계획 만들기'}</Button>
      </> : d.stage === 'plan' ? <>
        <Button onClick={() => set({ stage: 'info' })}>이전</Button>
        <Button variant="primary" icon={<Sparkles size={15} />} disabled={!ready || d.rows.some(r => !r.title.trim())} onClick={() => void makeAll()}>{d.rows.length}주차 수업 만들기 시작</Button>
      </> : <>
        {busy ? <Button onClick={() => { stop.current = true }}>멈추기</Button> : <Button onClick={() => set({ stage: 'plan' })}>주차 계획으로</Button>}
        {!busy && d.rows.some(r => r.status !== 'done') && <Button icon={<RefreshCw size={14} />} onClick={() => void makeAll()}>남은 주차 계속 만들기</Button>}
        <Button disabled={busy || !done} onClick={saveFile}>파일로 저장</Button>
        <Button variant="primary" disabled={busy || !done} onClick={save}>코스로 저장 ({done}주차)</Button>
      </>}>
      <div className="grid gap-4 max-h-[68vh] overflow-auto pr-1">
        <AiSetup {...server} />
        {err && <div className="text-[13px] text-rose-600">{err}</div>}

        {d.stage === 'info' && <>
          <div className="grid grid-cols-[2fr_1fr_1fr_100px] gap-3">
            <Field label="코스 이름"><Input autoFocus value={d.title} onChange={e => set({ title: e.target.value })} placeholder="예: 파이썬 기초 12주" /></Field>
            <Field label="과목"><Select value={d.subject} onChange={e => set({ subject: e.target.value as Subject })}>{SUBJECTS.map(x => <option key={x.v} value={x.v}>{x.label}</option>)}</Select></Field>
            <Field label="대상"><Input value={d.level} onChange={e => set({ level: e.target.value })} /></Field>
            <Field label="주차 수"><Input type="number" min={1} max={24} value={d.weeks} onChange={e => set({ weeks: Math.min(24, Math.max(1, +e.target.value || 12)) })} /></Field>
          </div>
          <Field label="무엇을 가르치나요? (교재 목차·진도표를 그대로 붙여 넣어도 돼요)" hint="자세할수록 주차 계획이 정확해져요. 비워 두면 AI가 일반적인 순서로 짜요.">
            <textarea className="w-full rounded-lg border border-line px-3 py-2 text-[14px] leading-relaxed bg-surface focus:outline-none focus:border-accent" rows={8} value={d.notes} onChange={e => set({ notes: e.target.value })}
              placeholder={'예)\n1. print와 input\n2. 변수와 자료형\n3. 연산자\n4. 조건문 if\n…\n마지막 주: 간단한 게임 만들기'} />
          </Field>
          <Field label="수료 배지 이름 (선택)"><Input value={d.badge} onChange={e => set({ badge: e.target.value })} placeholder="예: PYTHON STARTER" /></Field>
        </>}

        {d.stage === 'plan' && <>
          <div className="text-[13px] text-muted">제목과 핵심 내용을 고쳐도 돼요. <b>PPT 링크</b>를 넣으면 그 주차 맨 앞에 자동으로 들어가고, <b>메모</b>에 PPT 내용을 붙여 넣으면 AI가 그 내용에 맞춰 문제를 만들어요.</div>
          <div className="grid gap-2">
            {d.rows.map((r, i) => (
              <div key={i} className="rounded-xl border border-line p-3 grid gap-2">
                <div className="grid grid-cols-[56px_1.3fr_1.7fr] gap-2 items-center">
                  <span className="text-[13px] font-bold text-accent">{r.week}주차</span>
                  <Input value={r.title} onChange={e => setRow(i, { title: e.target.value })} placeholder="주차 제목" />
                  <Input value={r.topic} onChange={e => setRow(i, { topic: e.target.value })} placeholder="핵심 내용 (예: if, else, 비교 연산자)" />
                </div>
                <details className="pl-[64px]">
                  <summary className="text-[12px] text-muted cursor-pointer">PPT 링크 · 메모 {r.pptUrl || r.notes ? '✓' : ''}</summary>
                  <div className="grid gap-2 mt-2">
                    <Input value={r.pptUrl ?? ''} onChange={e => setRow(i, { pptUrl: e.target.value })} placeholder="구글 슬라이드·Canva 링크 (선택)" />
                    <textarea className="w-full rounded-lg border border-line px-3 py-2 text-[13px] bg-surface" rows={3} value={r.notes ?? ''} onChange={e => setRow(i, { notes: e.target.value })} placeholder="PPT 내용·꼭 넣을 예제·피하고 싶은 것 (선택)" />
                  </div>
                </details>
              </div>
            ))}
          </div>
        </>}

        {d.stage === 'make' && <>
          <div>
            <div className="flex justify-between text-[13px] mb-1.5"><span>{busy ? '만드는 중이에요. 한 주차에 30초~1분쯤 걸려요. 이 창을 열어 두세요.' : done === d.rows.length ? '모두 만들었어요!' : '멈춤'}</span><b>{done} / {d.rows.length}</b></div>
            <div className="h-2 rounded-full bg-sunken overflow-hidden"><div className="h-full bg-accent transition-all" style={{ width: `${(done / Math.max(1, d.rows.length)) * 100}%` }} /></div>
          </div>
          <div className="grid gap-1.5">
            {d.rows.map((r, i) => (
              <div key={i} className="flex items-start gap-3 px-3 py-2.5 rounded-lg border border-line">
                <span className="w-5 pt-0.5">{r.status === 'run' ? <Loader2 size={16} className="animate-spin text-accent" /> : r.status === 'done' ? <CheckCircle2 size={16} className="text-emerald-600" /> : r.status === 'fail' ? <AlertCircle size={16} className="text-rose-600" /> : <span className="block w-3 h-3 rounded-full border border-line mt-0.5" />}</span>
                <span className="flex-1 min-w-0">
                  <span className="text-[14px] font-semibold">{r.week}주차 · {r.title}</span>
                  {r.status === 'done' && <span className="block text-[12px] text-muted">활동 {r.lesson?.steps.length}개 {r.issues?.length ? <span className="text-amber-600">· 확인할 곳 {r.issues.length}</span> : '· 파이썬 검사 통과'}</span>}
                  {r.issues?.map((x, k) => <span key={k} className="block text-[12px] text-amber-700">– {r.lesson?.steps.find(s => s.id === x.stepId)?.title}: {x.msg}</span>)}
                  {r.status === 'fail' && <span className="block text-[12px] text-rose-600">{r.msg}</span>}
                </span>
                {(r.status === 'fail' || r.status === 'done') && !busy && <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={() => { setBusy(true); void makeOne(i, d.rows).finally(() => setBusy(false)) }}>다시 만들기</Button>}
              </div>
            ))}
          </div>
          {!busy && done > 0 && <div className="text-[13px] text-muted">만든 내용은 <b>코스로 저장</b>한 뒤 코스 편집에서 고칠 수 있어요{issues ? ` (확인할 곳 ${issues}개)` : ''}. <b>파일로 저장</b>하면 다른 지점이나 나중에 <b>파일 불러오기</b>로 그대로 넣을 수 있어요.</div>}
        </>}
      </div>
    </Modal>
  )
}
