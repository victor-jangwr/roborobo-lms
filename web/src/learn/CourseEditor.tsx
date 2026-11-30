// 선생님용 코스 편집기: 코스 → 주차(레슨) → 스텝 추가·수정·순서 바꾸기
import { ArrowDown, ArrowUp, Copy, Pencil, Plus, Trash2, FlaskConical } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, CardHead, Field, Input, Modal, Pill, Select } from '../components/ui'
import { useStore } from '../lib/store'
import { seedCourses } from './content'
import { runTests, type TestResult } from './python'
import type { CodeStep, Course, Lesson, Step, Subject, TestCase } from './types'

const KINDS: { kind: Step['kind']; label: string; stage: Step['stage']; desc: string }[] = [
  { kind: 'slide', label: '설명 슬라이드', stage: 'concept', desc: '구글 슬라이드 링크 또는 카드로 개념 설명' },
  { kind: 'quiz', label: '확인 퀴즈', stage: 'concept', desc: '보기 4개 중 하나 고르기' },
  { kind: 'predict', label: '예측하기', stage: 'predict', desc: '코드를 보고 결과 맞히기 + 자신감 베팅' },
  { kind: 'run', label: '실행해 보기', stage: 'run', desc: '예시 코드를 직접 실행' },
  { kind: 'bug', label: '버그 찾기', stage: 'investigate', desc: '틀린 코드를 고쳐서 통과' },
  { kind: 'parsons', label: '코드 퍼즐', stage: 'investigate', desc: '섞인 줄을 순서대로 맞추기' },
  { kind: 'modify', label: '바꿔 보기', stage: 'modify', desc: '주어진 코드를 조금 바꿔 새 결과 만들기' },
  { kind: 'mission', label: '미션 (만들기)', stage: 'make', desc: '빈 칸에서 스스로 완성, 자동 채점' },
  { kind: 'scratch', label: '스크래치 만들기', stage: 'make', desc: '화면 안 편집기 + .sb3 제출' },
  { kind: 'robot', label: '로봇 조립', stage: 'make', desc: '단계 체크 + 완성 사진' },
  { kind: 'wrap', label: '정리·자기평가', stage: 'wrap', desc: '오늘 배운 것 + 별점 자기평가' },
]
const kindLabel = (k: Step['kind']) => KINDS.find(x => x.kind === k)?.label ?? k
const SUBJECTS: { v: Subject; label: string }[] = [{ v: 'python', label: '파이썬' }, { v: 'c', label: 'C 언어' }, { v: 'scratch', label: '스크래치' }, { v: 'robot', label: '로봇 조립' }]
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`

/** 구글 슬라이드 공유 링크 → 수업용 임베드 링크 */
export function toEmbed(url: string): string {
  const u = url.trim(); if (!u) return ''
  const m = u.match(/docs\.google\.com\/presentation\/d\/(e\/)?([\w-]+)/)
  if (m) return m[1] ? `https://docs.google.com/presentation/d/e/${m[2]}/embed?start=false&loop=false&delayms=3000` : `https://docs.google.com/presentation/d/${m[2]}/embed?start=false&loop=false&delayms=3000`
  const c = u.match(/canva\.com\/design\/([\w-]+)\/([\w-]+)/)
  if (c) return `https://www.canva.com/design/${c[1]}/${c[2]}/view?embed`
  return u
}

function blank(kind: Step['kind']): Step {
  const k = KINDS.find(x => x.kind === kind)!
  const base = { id: rid('st'), title: k.label, stage: k.stage }
  switch (kind) {
    case 'slide': return { ...base, kind, cards: [{ head: '', body: '' }] }
    case 'quiz': return { ...base, kind, question: '', options: ['', '', '', ''], answer: 0, explain: '' }
    case 'predict': return { ...base, kind, code: '', question: '이 코드를 실행하면 어떻게 나올까요?', options: ['', '', '', ''], answer: 0, explain: '' }
    case 'run': return { ...base, kind, code: '', stdin: '', prompt: '', tryThis: '' }
    case 'parsons': return { ...base, kind, goal: '', lines: [''], distractors: [], explain: '' }
    case 'bug': case 'modify': case 'mission': return { ...base, kind, story: '', goal: '', starter: '', examples: [{ input: '', output: '' }], conditions: [], tests: [{ input: '', output: '' }], hints: ['', '', ''] }
    case 'scratch': return { ...base, kind, story: '', goal: '', checklist: [''] }
    case 'robot': return { ...base, kind, goal: '', parts: [{ title: '', body: '' }], photo: true }
    case 'wrap': return { ...base, kind, points: [''] }
  }
}

function putCourse(c: Course) { useStore.setState(s => ({ courses: s.courses.some(x => x.id === c.id) ? s.courses.map(x => x.id === c.id ? c : x) : [...s.courses, c] })) }
const move = <T,>(a: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= a.length) return a; const b = [...a];[b[i], b[j]] = [b[j], b[i]]; return b }

export default function CourseEditor() {
  const s = useStore()
  const courses = s.courses.filter(c => c.branchId === s.session?.branchId)
  const [cid, setCid] = useState(courses[0]?.id ?? '')
  const course = courses.find(c => c.id === cid)
  const [lid, setLid] = useState(course?.lessons[0]?.id ?? '')
  const lesson = course?.lessons.find(l => l.id === lid) ?? course?.lessons[0]
  const [edit, setEdit] = useState<Step | null>(null)
  const [adding, setAdding] = useState(false)
  const [meta, setMeta] = useState<Course | null>(null)
  const used = (c: Course) => s.progress.some(p => p.courseId === c.id)
  const missing = seedCourses(s.session?.branchId ?? '').filter(x => !s.courses.some(c => c.id === x.id))

  const saveLesson = (l: Lesson) => course && putCourse({ ...course, lessons: course.lessons.map(x => x.id === l.id ? l : x) })
  const newCourse = () => setMeta({ id: rid('course'), branchId: s.session!.branchId, title: '', subject: 'python', level: '', description: '', badge: { name: '', color: '#F4C77B' }, lessons: [], passRate: 0.8 })
  const addLesson = () => {
    if (!course) return
    const week = (course.lessons.at(-1)?.week ?? 0) + 1
    const l: Lesson = { id: rid('ls'), week, title: `${week}주차`, summary: '', steps: [blank('slide'), blank('wrap')] }
    putCourse({ ...course, lessons: [...course.lessons, l] }); setLid(l.id)
  }

  return (
    <div className="grid grid-cols-[260px_300px_1fr] gap-4 items-start">
      <Card className="p-4">
        <CardHead title="코스" right={<Button size="sm" icon={<Plus size={14} />} onClick={newCourse}>새 코스</Button>} />
        <div className="mt-3 flex flex-col gap-1.5">
          {courses.map(c => (
            <button key={c.id} onClick={() => { setCid(c.id); setLid(c.lessons[0]?.id ?? '') }} className={`text-left px-3 py-2.5 rounded-xl border ${c.id === cid ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-sunken'}`}>
              <div className="text-[14px] font-semibold">{c.title}</div>
              <div className="text-[12px] text-muted">{SUBJECTS.find(x => x.v === c.subject)?.label} · {c.lessons.length}주차</div>
            </button>
          ))}
        </div>
        {missing.length > 0 && <button className="mt-3 w-full text-left px-3 py-2.5 rounded-xl border border-dashed border-line hover:border-accent hover:bg-sunken" onClick={() => { useStore.setState(st => ({ courses: [...st.courses, ...missing] })); s.toast({ title: `기본 코스 ${missing.length}개를 추가했어요`, tone: 'good' }) }}>
          <div className="text-[13px] font-semibold flex items-center gap-1.5"><Plus size={14} />기본 코스 불러오기</div>
          <div className="text-[12px] text-muted mt-0.5 leading-snug">{missing.map(m => m.title).join(' · ')}</div>
        </button>}
      </Card>

      <Card className="p-4">
        {course ? <>
          <CardHead title={course.title} sub={`배지 ${course.badge.name || '-'} · 수료 기준 ${Math.round(course.passRate * 100)}%`} right={<Button size="sm" icon={<Pencil size={13} />} onClick={() => setMeta(course)}>정보</Button>} />
          <div className="mt-3 flex flex-col gap-1.5">
            {course.lessons.map((l, i) => (
              <div key={l.id} className={`flex items-center gap-1 px-3 py-2 rounded-xl border ${l.id === lesson?.id ? 'border-accent bg-accent-soft' : 'border-line'}`}>
                <button className="flex-1 text-left" onClick={() => setLid(l.id)}>
                  <div className="text-[12px] text-muted">{l.week}주차 · 스텝 {l.steps.length}개</div>
                  <div className="text-[14px] font-semibold">{l.title}</div>
                </button>
                <button aria-label="위로" className="p-1 text-faint hover:text-ink" onClick={() => putCourse({ ...course, lessons: move(course.lessons, i, -1) })}><ArrowUp size={14} /></button>
                <button aria-label="아래로" className="p-1 text-faint hover:text-ink" onClick={() => putCourse({ ...course, lessons: move(course.lessons, i, 1) })}><ArrowDown size={14} /></button>
              </div>
            ))}
            <Button size="sm" icon={<Plus size={14} />} onClick={addLesson}>주차 추가</Button>
          </div>
        </> : <div className="text-[14px] text-muted py-6 text-center">왼쪽에서 코스를 고르거나 새로 만들어 주세요</div>}
      </Card>

      <Card className="p-5">
        {lesson && course ? <>
          <div className="grid grid-cols-[110px_1fr] gap-3 mb-4">
            <Field label="주차"><Input type="number" min={1} value={lesson.week} onChange={e => saveLesson({ ...lesson, week: +e.target.value || 1 })} /></Field>
            <Field label="제목"><Input value={lesson.title} onChange={e => saveLesson({ ...lesson, title: e.target.value })} /></Field>
          </div>
          <Field label="한 줄 소개 (학생 화면에 보여요)"><Input value={lesson.summary} onChange={e => saveLesson({ ...lesson, summary: e.target.value })} /></Field>
          <div className="flex items-center justify-between mt-5 mb-2">
            <div className="text-[13px] font-semibold text-ink">수업 순서</div>
            <Button size="sm" variant="primary" icon={<Plus size={14} />} onClick={() => setAdding(true)}>스텝 추가</Button>
          </div>
          <div className="flex flex-col gap-1.5">
            {lesson.steps.map((st, i) => (
              <div key={st.id} className="flex items-center gap-2 px-3 py-2.5 rounded-xl border border-line">
                <span className="w-6 text-center text-[12px] text-faint font-semibold">{i + 1}</span>
                <Pill tone="neutral">{kindLabel(st.kind)}</Pill>
                <button className="flex-1 text-left text-[14px] font-medium truncate" onClick={() => setEdit(st)}>{st.title}</button>
                <button aria-label="위로" className="p-1 text-faint hover:text-ink" onClick={() => saveLesson({ ...lesson, steps: move(lesson.steps, i, -1) })}><ArrowUp size={14} /></button>
                <button aria-label="아래로" className="p-1 text-faint hover:text-ink" onClick={() => saveLesson({ ...lesson, steps: move(lesson.steps, i, 1) })}><ArrowDown size={14} /></button>
                <button aria-label="복제" className="p-1 text-faint hover:text-ink" onClick={() => { const c = { ...structuredClone(st), id: rid('st'), title: st.title + ' (복사)' }; const a = [...lesson.steps]; a.splice(i + 1, 0, c); saveLesson({ ...lesson, steps: a }) }}><Copy size={14} /></button>
                <button aria-label="편집" className="p-1 text-faint hover:text-ink" onClick={() => setEdit(st)}><Pencil size={14} /></button>
                <button aria-label="삭제" className="p-1 text-faint hover:text-rose-600" onClick={() => { if (confirm(`'${st.title}' 스텝을 지울까요?`)) saveLesson({ ...lesson, steps: lesson.steps.filter(x => x.id !== st.id) }) }}><Trash2 size={14} /></button>
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-5">
            <div className="text-[12px] text-muted">바꾼 내용은 바로 저장되고, 학생 화면에도 바로 반영돼요.</div>
            <Button size="sm" variant="ghost" icon={<Trash2 size={13} />} onClick={() => {
              if (used(course) && !confirm('이미 학생 기록이 있는 코스예요. 이 주차를 지워도 기록은 남지만 학생 화면에서 사라져요. 계속할까요?')) return
              if (!used(course) && !confirm(`'${lesson.title}'를 지울까요?`)) return
              putCourse({ ...course, lessons: course.lessons.filter(x => x.id !== lesson.id) }); setLid(course.lessons[0]?.id ?? '')
            }}>이 주차 삭제</Button>
          </div>
        </> : <div className="text-[14px] text-muted py-10 text-center">주차를 추가하면 여기서 수업 순서를 만들 수 있어요</div>}
      </Card>

      <Modal open={adding} onClose={() => setAdding(false)} title="어떤 활동을 넣을까요?" sub="PRIMM 순서: 예측 → 실행 → 탐구 → 바꾸기 → 만들기" width={640}>
        <div className="grid grid-cols-2 gap-2">
          {KINDS.map(k => (
            <button key={k.kind} className="text-left p-3 rounded-xl border border-line hover:border-accent" onClick={() => {
              if (!lesson) return
              const st = blank(k.kind); const a = [...lesson.steps]; const wi = a.findIndex(x => x.kind === 'wrap')
              if (k.kind !== 'wrap' && wi >= 0) a.splice(wi, 0, st); else a.push(st)
              saveLesson({ ...lesson, steps: a }); setAdding(false); setEdit(st)
            }}>
              <div className="text-[14px] font-semibold">{k.label}</div><div className="text-[12px] text-muted mt-0.5">{k.desc}</div>
            </button>
          ))}
        </div>
      </Modal>

      {edit && lesson && <StepForm key={edit.id} step={edit} subject={course!.subject} onClose={() => setEdit(null)} onSave={st => { saveLesson({ ...lesson, steps: lesson.steps.map(x => x.id === st.id ? st : x) }); setEdit(null); s.toast({ title: '스텝을 저장했어요', tone: 'good' }) }} />}
      {meta && <CourseMeta course={meta} onClose={() => setMeta(null)} onSave={c => { putCourse(c); setCid(c.id); setMeta(null) }} onDelete={courses.some(c => c.id === meta.id) ? () => {
        if (s.classCourses.some(x => x.courseId === meta.id)) { alert('반에 배정된 코스는 지울 수 없어요. 먼저 코스 배정에서 빼 주세요.'); return }
        if (!confirm(`'${meta.title}' 코스를 지울까요?`)) return
        useStore.setState(st => ({ courses: st.courses.filter(c => c.id !== meta.id) })); setMeta(null); setCid('')
      } : undefined} />}
    </div>
  )
}

function CourseMeta({ course, onClose, onSave, onDelete }: { course: Course; onClose: () => void; onSave: (c: Course) => void; onDelete?: () => void }) {
  const [c, setC] = useState(course)
  return (
    <Modal open onClose={onClose} title={course.title ? '코스 정보' : '새 코스'} width={560} footer={<div className="flex justify-between w-full">{onDelete ? <Button variant="ghost" onClick={onDelete}>코스 삭제</Button> : <span />}<div className="flex gap-2"><Button onClick={onClose}>취소</Button><Button variant="primary" disabled={!c.title.trim()} onClick={() => onSave(c)}>저장</Button></div></div>}>
      <div className="grid gap-3">
        <Field label="코스 이름"><Input value={c.title} onChange={e => setC({ ...c, title: e.target.value })} placeholder="예: 파이썬 입문" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="과목"><Select value={c.subject} onChange={e => setC({ ...c, subject: e.target.value as Subject })}>{SUBJECTS.map(x => <option key={x.v} value={x.v}>{x.label}</option>)}</Select></Field>
          <Field label="대상"><Input value={c.level} onChange={e => setC({ ...c, level: e.target.value })} placeholder="예: 초등 5~6학년" /></Field>
        </div>
        <Field label="소개"><Input value={c.description} onChange={e => setC({ ...c, description: e.target.value })} /></Field>
        <div className="grid grid-cols-[1fr_90px_120px] gap-3">
          <Field label="수료 배지 이름"><Input value={c.badge.name} onChange={e => setC({ ...c, badge: { ...c.badge, name: e.target.value } })} placeholder="예: PYTHON STARTER" /></Field>
          <Field label="배지 색"><input type="color" className="h-10 w-full rounded-lg border border-line" value={c.badge.color} onChange={e => setC({ ...c, badge: { ...c.badge, color: e.target.value } })} /></Field>
          <Field label="수료 기준(%)"><Input type="number" min={10} max={100} value={Math.round(c.passRate * 100)} onChange={e => setC({ ...c, passRate: Math.min(1, Math.max(0.1, +e.target.value / 100)) })} /></Field>
        </div>
      </div>
    </Modal>
  )
}

// ─── 스텝 편집 폼 ───────────────────────────────
const TA = 'w-full rounded-lg border border-line px-3 py-2 text-[14px] leading-relaxed focus:outline-none focus:border-accent'
const CODE = TA + ' font-mono text-[13px] bg-sunken'
function Area({ value, onChange, rows = 3, code, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; code?: boolean; placeholder?: string }) {
  return <textarea className={code ? CODE : TA} rows={rows} value={value} placeholder={placeholder} spellCheck={!code}
    onKeyDown={e => { if (code && e.key === 'Tab') { e.preventDefault(); const t = e.currentTarget, a = t.selectionStart; onChange(value.slice(0, a) + '    ' + value.slice(t.selectionEnd)); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = a + 4 }) } }}
    onChange={e => onChange(e.target.value)} />
}
function Lines({ label, items, onChange, placeholder }: { label: string; items: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  return (
    <Field label={label}>
      <div className="flex flex-col gap-1.5">
        {items.map((v, i) => <div key={i} className="flex gap-1.5"><Input value={v} placeholder={placeholder} onChange={e => onChange(items.map((x, j) => j === i ? e.target.value : x))} /><button aria-label="빼기" className="px-2 text-faint hover:text-rose-600" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={14} /></button></div>)}
        <button className="text-left text-[13px] text-muted hover:text-ink" onClick={() => onChange([...items, ''])}>+ 줄 추가</button>
      </div>
    </Field>
  )
}
function Options({ options, answer, onChange }: { options: string[]; answer: number; onChange: (o: string[], a: number) => void }) {
  return (
    <Field label="보기 (정답에 체크)">
      <div className="flex flex-col gap-1.5">
        {options.map((o, i) => <label key={i} className="flex items-center gap-2"><input type="radio" checked={answer === i} onChange={() => onChange(options, i)} /><Input value={o} onChange={e => onChange(options.map((x, j) => j === i ? e.target.value : x), answer)} placeholder={`보기 ${i + 1}`} /></label>)}
      </div>
    </Field>
  )
}

function StepForm({ step, subject, onClose, onSave }: { step: Step; subject: Subject; onClose: () => void; onSave: (s: Step) => void }) {
  const [st, setSt] = useState<Step>(structuredClone(step))
  const set = (p: Partial<Step>) => setSt(x => ({ ...x, ...p }) as Step)
  return (
    <Modal open onClose={onClose} title={`${kindLabel(st.kind)} 편집`} width={760} footer={<><Button onClick={onClose}>취소</Button><Button variant="primary" onClick={() => onSave(st)}>저장</Button></>}>
      <div className="grid gap-3 max-h-[66vh] overflow-auto pr-1">
        <Field label="제목 (학생에게 보이는 이름)"><Input value={st.title} onChange={e => set({ title: e.target.value })} /></Field>
        <Body st={st} set={set} subject={subject} />
      </div>
    </Modal>
  )
}

function Body({ st, set, subject }: { st: Step; set: (p: Partial<Step>) => void; subject: Subject }) {
  switch (st.kind) {
    case 'slide': return <>
      <Field label="구글 슬라이드 · Canva 링크 (붙여넣으면 수업용 링크로 바뀌어요)" hint="구글 슬라이드: 파일 → 공유 → 웹에 게시 링크가 가장 빨라요. 비워 두면 아래 카드로 설명해요.">
        <Input value={st.embedUrl ?? ''} onChange={e => set({ embedUrl: toEmbed(e.target.value) || undefined })} placeholder="https://docs.google.com/presentation/d/…" />
      </Field>
      {st.embedUrl && <iframe title="미리보기" src={st.embedUrl} className="w-full aspect-video rounded-lg border border-line" />}
      {!st.embedUrl && <Field label="설명 카드">
        <div className="flex flex-col gap-2">
          {st.cards.map((c, i) => <div key={i} className="p-3 rounded-xl border border-line grid gap-1.5">
            <Input value={c.head} placeholder="카드 제목" onChange={e => set({ cards: st.cards.map((x, j) => j === i ? { ...x, head: e.target.value } : x) })} />
            <Area value={c.body} rows={2} placeholder="쉽고 짧게 설명해요" onChange={v => set({ cards: st.cards.map((x, j) => j === i ? { ...x, body: v } : x) })} />
            <Area value={c.code ?? ''} rows={2} code placeholder="(선택) 예시 코드" onChange={v => set({ cards: st.cards.map((x, j) => j === i ? { ...x, code: v || undefined } : x) })} />
            <button className="text-left text-[12px] text-rose-600" onClick={() => set({ cards: st.cards.filter((_, j) => j !== i) })}>카드 빼기</button>
          </div>)}
          <button className="text-left text-[13px] text-muted" onClick={() => set({ cards: [...st.cards, { head: '', body: '' }] })}>+ 카드 추가</button>
        </div>
      </Field>}
    </>
    case 'quiz': return <>
      <Field label="질문"><Area value={st.question} rows={2} onChange={v => set({ question: v })} /></Field>
      <Field label="(선택) 함께 보여줄 코드"><Area value={st.code ?? ''} code onChange={v => set({ code: v || undefined })} /></Field>
      <Options options={st.options} answer={st.answer} onChange={(o, a) => set({ options: o, answer: a })} />
      <Field label="해설"><Area value={st.explain} rows={2} onChange={v => set({ explain: v })} /></Field>
    </>
    case 'predict': return <>
      <Field label="코드"><Area value={st.code} rows={5} code onChange={v => set({ code: v })} /></Field>
      <Field label="질문"><Input value={st.question} onChange={e => set({ question: e.target.value })} /></Field>
      <Options options={st.options} answer={st.answer} onChange={(o, a) => set({ options: o, answer: a })} />
      <Field label="해설"><Area value={st.explain} rows={2} onChange={v => set({ explain: v })} /></Field>
    </>
    case 'run': return <>
      <Field label="안내 (무엇을 관찰할지)"><Area value={st.prompt} rows={2} onChange={v => set({ prompt: v })} /></Field>
      <Field label="코드"><Area value={st.code} rows={6} code onChange={v => set({ code: v })} /></Field>
      <Field label="기본 입력값 (input()에 들어갈 값, 줄마다 하나)"><Area value={st.stdin} rows={2} code onChange={v => set({ stdin: v })} /></Field>
      <Field label="이것도 해 봐요 (도전 과제)"><Input value={st.tryThis} onChange={e => set({ tryThis: e.target.value })} /></Field>
    </>
    case 'parsons': return <>
      <Field label="목표"><Input value={st.goal} onChange={e => set({ goal: e.target.value })} /></Field>
      <Field label="정답 코드 (한 줄씩, 들여쓰기 포함) — 학생에게는 섞여서 보여요"><Area value={st.lines.join('\n')} rows={6} code onChange={v => set({ lines: v.split('\n') })} /></Field>
      <Field label="함정 줄 (선택, 한 줄씩)"><Area value={(st.distractors ?? []).join('\n')} rows={2} code onChange={v => set({ distractors: v ? v.split('\n') : [] })} /></Field>
      <Field label="해설"><Area value={st.explain} rows={2} onChange={v => set({ explain: v })} /></Field>
    </>
    case 'bug': case 'modify': case 'mission': return <CodeForm st={st} set={set} subject={subject} />
    case 'scratch': return <>
      <Field label="이야기 (상황 설명)"><Area value={st.story} rows={3} onChange={v => set({ story: v })} /></Field>
      <Field label="목표"><Input value={st.goal} onChange={e => set({ goal: e.target.value })} /></Field>
      <Field label="(선택) 시작 프로젝트 .sb3 주소" hint="인터넷에서 바로 열리는 .sb3 파일 주소를 넣으면 그 프로젝트로 시작해요"><Input value={st.starterUrl ?? ''} onChange={e => set({ starterUrl: e.target.value || undefined })} /></Field>
      <Lines label="스스로 확인 목록" items={st.checklist} onChange={v => set({ checklist: v })} placeholder="예: 깃발을 누르면 고양이가 움직여요" />
    </>
    case 'robot': return <>
      <Field label="목표"><Input value={st.goal} onChange={e => set({ goal: e.target.value })} /></Field>
      <Field label="(선택) 조립 설명 PPT 링크"><Input value={st.embedUrl ?? ''} onChange={e => set({ embedUrl: toEmbed(e.target.value) || undefined })} placeholder="구글 슬라이드 · Canva 링크" /></Field>
      <Field label="조립 단계">
        <div className="flex flex-col gap-2">
          {st.parts.map((p, i) => <div key={i} className="grid grid-cols-[28px_1fr_2fr_28px] gap-1.5 items-center">
            <span className="text-[12px] text-faint text-center">{i + 1}</span>
            <Input value={p.title} placeholder="단계 이름" onChange={e => set({ parts: st.parts.map((x, j) => j === i ? { ...x, title: e.target.value } : x) })} />
            <Input value={p.body} placeholder="자세한 설명" onChange={e => set({ parts: st.parts.map((x, j) => j === i ? { ...x, body: e.target.value } : x) })} />
            <button aria-label="빼기" className="text-faint hover:text-rose-600" onClick={() => set({ parts: st.parts.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
          </div>)}
          <button className="text-left text-[13px] text-muted" onClick={() => set({ parts: [...st.parts, { title: '', body: '' }] })}>+ 단계 추가</button>
        </div>
      </Field>
      <label className="flex items-center gap-2 text-[14px]"><input type="checkbox" checked={st.photo} onChange={e => set({ photo: e.target.checked })} /> 완성 사진을 꼭 올려야 제출할 수 있어요</label>
    </>
    case 'wrap': return <Lines label="오늘 배운 것 (짧게)" items={st.points} onChange={v => set({ points: v })} />
  }
}

function CodeForm({ st, set, subject }: { st: CodeStep; set: (p: Partial<Step>) => void; subject: Subject }) {
  const [answer, setAnswer] = useState('')
  const [res, setRes] = useState<TestResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const tests = st.tests
  const setTest = (i: number, p: Partial<TestCase>) => set({ tests: tests.map((t, j) => j === i ? { ...t, ...p } : t) })
  return <>
    <div className="grid grid-cols-2 gap-3">
      <Field label="이야기 (상황 설명)"><Area value={st.story} rows={3} onChange={v => set({ story: v })} /></Field>
      <Field label="목표 (한 문장)"><Area value={st.goal} rows={3} onChange={v => set({ goal: v })} /></Field>
    </div>
    <Field label={st.kind === 'bug' ? '틀린 코드 (학생이 고칠 코드)' : '시작 코드 (비워 두면 빈 칸에서 시작)'}><Area value={st.starter} rows={6} code onChange={v => set({ starter: v })} /></Field>
    <Lines label="조건 (꼭 지켜야 할 것)" items={st.conditions} onChange={v => set({ conditions: v })} placeholder="예: input()을 2번 사용해요" />
    <Field label="입출력 예시 (문제에 보여요)">
      <div className="flex flex-col gap-1.5">
        {st.examples.map((x, i) => <div key={i} className="grid grid-cols-[1fr_1fr_28px] gap-1.5">
          <Area value={x.input} rows={2} code placeholder="입력" onChange={v => set({ examples: st.examples.map((e, j) => j === i ? { ...e, input: v } : e) })} />
          <Area value={x.output} rows={2} code placeholder="출력" onChange={v => set({ examples: st.examples.map((e, j) => j === i ? { ...e, output: v } : e) })} />
          <button aria-label="빼기" className="text-faint hover:text-rose-600" onClick={() => set({ examples: st.examples.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
        </div>)}
        <button className="text-left text-[13px] text-muted" onClick={() => set({ examples: [...st.examples, { input: '', output: '' }] })}>+ 예시 추가</button>
      </div>
    </Field>
    <Field label="채점 테스트 (숨김에 체크하면 학생에게 입력·정답이 안 보여요)">
      <div className="flex flex-col gap-1.5">
        {tests.map((t, i) => <div key={i} className="grid grid-cols-[1fr_1fr_64px_28px] gap-1.5 items-start">
          <Area value={t.input} rows={2} code placeholder="입력" onChange={v => setTest(i, { input: v })} />
          <Area value={t.output} rows={2} code placeholder="기대 출력" onChange={v => setTest(i, { output: v })} />
          <label className="flex items-center gap-1 text-[12px] pt-2"><input type="checkbox" checked={!!t.hidden} onChange={e => setTest(i, { hidden: e.target.checked || undefined })} />숨김</label>
          <button aria-label="빼기" className="text-faint hover:text-rose-600 pt-2" onClick={() => set({ tests: tests.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
        </div>)}
        <button className="text-left text-[13px] text-muted" onClick={() => set({ tests: [...tests, { input: '', output: '' }] })}>+ 테스트 추가</button>
      </div>
    </Field>
    {subject === 'python' && <div className="p-3 rounded-xl bg-sunken grid gap-2">
      <div className="text-[13px] font-semibold">정답 코드로 테스트 확인 (저장되지 않아요)</div>
      <Area value={answer} rows={5} code onChange={setAnswer} placeholder="선생님 정답 코드를 넣고 확인을 누르면 테스트가 맞게 만들어졌는지 보여줘요" />
      <div><Button size="sm" icon={<FlaskConical size={14} />} disabled={!answer || busy} onClick={async () => { setBusy(true); setRes(await runTests(answer, tests)); setBusy(false) }}>{busy ? '확인 중…' : '테스트 확인'}</Button></div>
      {res && <div className="grid gap-1 text-[13px]">{res.map((r, i) => <div key={i} className={r.pass ? 'text-emerald-700' : 'text-rose-700'}>테스트 {i + 1}: {r.pass ? '통과' : `실패 — 기대 "${r.expected}" / 실제 "${r.actual}"${r.error ? ` (${r.error})` : ''}`}</div>)}</div>}
    </div>}
    <Field label="3단계 힌트 (점점 더 자세하게)">
      <div className="grid gap-1.5">
        {(['1단계: 방향만 살짝', '2단계: 쓸 명령어 알려주기', '3단계: 거의 정답에 가까운 틀'] as const).map((ph, i) => <Area key={i} value={st.hints[i]} rows={2} placeholder={ph} code={i === 2} onChange={v => { const h = [...st.hints] as [string, string, string]; h[i] = v; set({ hints: h }) }} />)}
      </div>
    </Field>
  </>
}
