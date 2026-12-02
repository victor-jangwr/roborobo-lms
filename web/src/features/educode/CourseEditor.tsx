// 선생님용 수업 만들기: 코스 → 주차 → ① 수업 자료(PPT) ② 수업 활동 — 카드를 눌러 바로 채우는 방식
import { FRAME_SANDBOX, safeFrameUrl, safeImageUrl } from '../../lib/safeUrl'
import { AlertCircle, ArrowDown, ArrowUp, BookOpen, Bot, Bug, CheckCircle2, ChevronDown, Copy, Eye, HelpCircle, Link2, MonitorPlay, Play, Plus, Puzzle, Rocket, Settings2, Shapes, Sparkles, Star, Trash2, Wand2, X, FlaskConical } from 'lucide-react'
import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, Field, Input, Modal, Pill, Select } from '../../components/ui'
import { useStore } from '../../lib/store'
import type { MyCourse } from './actions'
import { seedCourses } from './content'
import Player from './Player'
import { courseToFile, download, fileToCourse } from './courseFile'
import { Download, Upload, Loader2 } from 'lucide-react'
import { runTests, type TestResult } from './python'
import { fileToSmallImage, hostCourseImages, inlineImageCount, lastHostError, shrinkData, uploadImage } from './images'
import { isCloud } from '../../lib/cloud'
import { ImageOff, ImagePlus } from 'lucide-react'
import type { CodeStep, Course, Lesson, Step, StepKey, Subject, TestCase } from './types'
import './learn.css'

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

type Kind = Step['kind']
const KINDS: { kind: Kind; label: string; stage: Step['stage']; desc: string; icon: ReactNode; tone: string }[] = [
  { kind: 'slide', label: '설명 카드', stage: 'concept', desc: '개념을 카드 몇 장으로 쉽게 설명해요', icon: <BookOpen size={16} />, tone: '#3B82F6' },
  { kind: 'quiz', label: '확인 퀴즈', stage: 'concept', desc: '보기 4개 중 정답 고르기', icon: <HelpCircle size={16} />, tone: '#3B82F6' },
  { kind: 'predict', label: '결과 예측', stage: 'predict', desc: '코드를 보고 결과를 맞혀요 (자신감 베팅)', icon: <Eye size={16} />, tone: '#8B5CF6' },
  { kind: 'run', label: '직접 실행', stage: 'run', desc: '예시 코드를 실행해 보고 관찰해요', icon: <Play size={16} />, tone: '#8B5CF6' },
  { kind: 'bug', label: '버그 찾기', stage: 'investigate', desc: '틀린 코드를 고쳐서 통과해요', icon: <Bug size={16} />, tone: '#F59E0B' },
  { kind: 'parsons', label: '코드 퍼즐', stage: 'investigate', desc: '섞인 코드 줄을 순서대로 맞춰요', icon: <Puzzle size={16} />, tone: '#F59E0B' },
  { kind: 'modify', label: '바꿔 보기', stage: 'modify', desc: '주어진 코드를 조금 바꿔 새 결과를 만들어요', icon: <Wand2 size={16} />, tone: '#F59E0B' },
  { kind: 'mission', label: '미션 만들기', stage: 'make', desc: '스스로 코드를 짜고 자동 채점받아요', icon: <Rocket size={16} />, tone: '#10B981' },
  { kind: 'scratch', label: '스크래치 작품', stage: 'make', desc: '화면 안 스크래치로 만들고 파일로 제출', icon: <Shapes size={16} />, tone: '#10B981' },
  { kind: 'robot', label: '로봇 조립', stage: 'make', desc: '단계별로 체크하고 완성 사진 올리기', icon: <Bot size={16} />, tone: '#10B981' },
  { kind: 'wrap', label: '정리·자기평가', stage: 'wrap', desc: '오늘 배운 것 정리 + 별점', icon: <Star size={16} />, tone: '#EC4899' },
]
const GROUPS: { title: string; sub: string; kinds: Kind[] }[] = [
  { title: '알려주기', sub: '개념 설명과 확인', kinds: ['slide', 'quiz'] },
  { title: '읽고 맞히기', sub: '코드를 보고 생각해요', kinds: ['predict', 'run'] },
  { title: '고치고 바꾸기', sub: '코드를 만져 봐요', kinds: ['bug', 'parsons', 'modify'] },
  { title: '스스로 만들기', sub: '배운 걸로 직접', kinds: ['mission', 'scratch', 'robot'] },
  { title: '마무리', sub: '', kinds: ['wrap'] },
]
const kindInfo = (k: Kind) => KINDS.find(x => x.kind === k)!
const kindLabel = (k: Kind) => kindInfo(k).label
const STAGE_ORDER: Step['stage'][] = ['warmup', 'concept', 'predict', 'run', 'investigate', 'modify', 'make', 'wrap']

function blank(kind: Kind): Step {
  const k = kindInfo(kind)
  const base = { id: rid('st'), title: k.label, stage: k.stage }
  switch (kind) {
    case 'slide': return { ...base, kind, title: '오늘의 이야기', cards: [{ head: '', body: '' }] }
    case 'quiz': return { ...base, kind, question: '', options: ['', '', '', ''], answer: 0, explain: '' }
    case 'predict': return { ...base, kind, code: '', question: '이 코드를 실행하면 어떻게 나올까요?', options: ['', '', '', ''], answer: 0, explain: '' }
    case 'run': return { ...base, kind, code: '', stdin: '', prompt: '', tryThis: '' }
    case 'parsons': return { ...base, kind, goal: '', lines: [''], distractors: [], explain: '' }
    case 'bug': case 'modify': case 'mission': return { ...base, kind, story: '', goal: '', starter: '', examples: [{ input: '', output: '' }], conditions: [], tests: [{ input: '', output: '' }], hints: ['', '', ''] }
    case 'scratch': return { ...base, kind, story: '', goal: '', checklist: [''] }
    case 'robot': return { ...base, kind, goal: '', parts: [{ title: '', body: '' }], photo: true }
    case 'wrap': return { ...base, kind, title: '오늘 배운 것', points: [''] }
  }
}

/** 아직 채우지 않은 곳 (학생 화면이 어색해지는 빈칸만) */
export function missing(st: Step): string[] {
  const m: string[] = []
  const e = (v?: string) => !v || !v.trim()
  if (e(st.title)) m.push('제목')
  switch (st.kind) {
    case 'slide': if (e(st.embedUrl) && st.cards.every(c => e(c.head) && e(c.body))) m.push('설명 내용'); break
    case 'quiz': if (e(st.question)) m.push('질문'); if (st.options.some(e)) m.push('보기'); break
    case 'predict': if (e(st.code)) m.push('코드'); if (st.options.some(e)) m.push('보기'); break
    case 'run': if (e(st.code)) m.push('코드'); break
    case 'parsons': if (e(st.goal)) m.push('목표'); if (st.lines.filter(l => !e(l)).length < 2) m.push('정답 코드'); break
    case 'bug': case 'modify': case 'mission':
      if (e(st.goal)) m.push('목표')
      if (st.kind !== 'mission' && e(st.starter)) m.push(st.kind === 'bug' ? '틀린 코드' : '시작 코드')
      if (!st.tests.some(t => !e(t.output))) m.push('채점 테스트'); break
    case 'scratch': if (e(st.goal)) m.push('목표'); if (!st.checklist.some(c => !e(c))) m.push('확인 목록'); break
    case 'robot': if (e(st.goal)) m.push('목표'); if (!st.parts.some(p => !e(p.title))) m.push('조립 단계'); break
    case 'wrap': if (!st.points.some(p => !e(p))) m.push('배운 것'); break
  }
  return m
}

export function saveKey(id: string, code: string) { useStore.setState(s => ({ stepKeys: [...s.stepKeys.filter(k => k.id !== id), ...(code.trim() ? [{ id, code }] : [])] })) }
function putCourse(c: Course) { useStore.setState(s => ({ courses: s.courses.some(x => x.id === c.id) ? s.courses.map(x => x.id === c.id ? c : x) : [...s.courses, c] })) }
const move = <T,>(a: T[], i: number, d: number) => { const j = i + d; if (j < 0 || j >= a.length) return a; const b = [...a];[b[i], b[j]] = [b[j], b[i]]; return b }
const isMaterial = (l: Lesson) => l.steps[0]?.kind === 'slide' && !!(l.steps[0] as { embedUrl?: string }).embedUrl

export default function CourseEditor() {
  const s = useStore()
  const courses = s.courses.filter(c => c.branchId === s.session?.branchId)
  const [cid, setCid] = useState(courses[0]?.id ?? '')
  const course = courses.find(c => c.id === cid) ?? courses[0]
  const [lid, setLid] = useState(course?.lessons[0]?.id ?? '')
  const lesson = course?.lessons.find(l => l.id === lid) ?? course?.lessons[0]
  const [meta, setMeta] = useState<Course | null>(null)
  const [newWeek, setNewWeek] = useState(false)
  const [preview, setPreview] = useState(false)
  const [imp, setImp] = useState<{ course: Course; keys: StepKey[]; name: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const notLoaded = seedCourses(s.session?.branchId ?? '').filter(x => !s.courses.some(c => c.id === x.id))
  // 파일째 들어 있는 설명 그림을 서버 보관함으로 옮겨 수업 데이터를 가볍게 (편집 화면을 열면 자동으로 한 번)
  const inline = courses.reduce((n, c) => n + inlineImageCount(c), 0)
  const [hosting, setHosting] = useState<'idle' | 'busy' | 'missing'>('idle')
  const moveImages = async () => {
    if (!isCloud || !s.session?.branchId) return
    setHosting('busy')
    for (const c of useStore.getState().courses.filter(x => x.branchId === s.session?.branchId && inlineImageCount(x) > 0)) {
      const r = await hostCourseImages(c, c.branchId).catch(() => null)
      if (r?.uploaded || r?.shrunk) { const cur = useStore.getState().courses.find(x => x.id === c.id); if (cur) putCourse({ ...cur, lessons: r.course.lessons }) }
      if (r && r.kept && !r.shrunk) break
    }
    setHosting(lastHostError === 'missing' ? 'missing' : 'idle')
  }
  useEffect(() => { if (inline > 0 && hosting === 'idle') void moveImages() }, [inline > 0]) // eslint-disable-line react-hooks/exhaustive-deps

  const saveLesson = (l: Lesson) => course && putCourse({ ...course, lessons: course.lessons.map(x => x.id === l.id ? l : x) })
  const newCourse = () => setMeta({ id: rid('course'), branchId: s.session!.branchId, title: '', subject: 'python', level: '', description: '', badge: { name: '', color: '#F4C77B' }, lessons: [], passRate: 0.8 })
  const closePreview = () => { setPreview(false); clearPreview() }

  return (
    <div className="grid gap-4">
      {inline > 0 && isCloud && <div className={`rounded-xl px-4 py-3 text-[13.5px] flex items-center gap-3 ${hosting === 'missing' ? 'bg-amber-50 text-amber-800' : 'bg-sunken text-muted'}`}>
        {hosting === 'busy' ? <><Loader2 size={14} className="animate-spin" /> 설명 그림 {inline}장을 서버 그림 보관함으로 옮기는 중이에요. 끝나면 수업이 훨씬 빨리 열려요.</>
          : hosting === 'missing' ? <><AlertCircle size={15} /> <span className="flex-1">설명 그림 {inline}장이 수업 데이터 안에 들어 있어 수업이 느리게 열려요. Supabase SQL Editor에서 <b>supabase/setup.sql</b>을 다시 실행한 뒤 아래 버튼을 눌러 주세요.</span><Button size="sm" variant="primary" onClick={() => { void moveImages() }}>그림 옮기기</Button></>
          : <><span className="flex-1">설명 그림 {inline}장이 아직 수업 데이터 안에 있어요.</span><Button size="sm" onClick={() => { void moveImages() }}>그림 옮기기</Button></>}
      </div>}
      {/* 코스 고르기 */}
      <div className="flex items-center gap-2 flex-wrap">
        {courses.map(c => (
          <button key={c.id} onClick={() => { setCid(c.id); setLid(c.lessons[0]?.id ?? '') }}
            className={`h-10 px-4 rounded-full border text-[14px] font-semibold transition-colors ${c.id === course?.id ? 'bg-accent text-accent-ink border-accent' : 'bg-surface border-line hover:border-accent'}`}>
            {c.title}<span className="ml-1.5 font-normal opacity-70">{c.lessons.length}주차</span>
          </button>
        ))}
        <button onClick={newCourse} className="h-10 px-4 rounded-full border border-dashed border-line text-[14px] text-muted hover:text-ink hover:border-accent flex items-center gap-1"><Plus size={15} />새 코스</button>
        {notLoaded.length > 0 && <button onClick={() => { useStore.setState(st => ({ courses: [...st.courses, ...notLoaded] })); s.toast({ title: `기본 코스 ${notLoaded.length}개를 추가했어요`, tone: 'good' }) }} className="h-10 px-4 rounded-full text-[13px] text-accent hover:bg-accent-soft flex items-center gap-1"><Sparkles size={14} />기본 코스 불러오기</button>}
        <span className="ml-auto flex items-center gap-1">
          <button onClick={() => fileRef.current?.click()} className="h-10 px-4 rounded-full text-[13.5px] font-semibold text-accent-ink bg-accent flex items-center gap-1.5 shadow-sm"><Upload size={15} />수업 파일 불러오기</button>
          {course && <button onClick={() => download(`${course.title}.educode.json`, courseToFile(course, s.stepKeys))} className="h-10 px-3 rounded-lg text-[13px] text-muted hover:text-ink hover:bg-sunken flex items-center gap-1.5"><Download size={15} />파일로 저장</button>}
          {course && <button onClick={() => setMeta(course)} className="h-10 px-3 rounded-lg text-[13px] text-muted hover:text-ink hover:bg-sunken flex items-center gap-1.5"><Settings2 size={15} />코스 정보</button>}
        </span>
        <input ref={fileRef} type="file" accept=".json,application/json" className="hidden" onChange={async e => {
          const f = e.target.files?.[0]; e.target.value = ''; if (!f) return
          try { const r = fileToCourse(await f.text(), s.session!.branchId); setImp({ ...r, name: f.name }) }
          catch (err) { s.toast({ title: '파일을 불러오지 못했어요', body: (err as Error).message, tone: 'bad' }) }
        }} />
      </div>

      {!course ? (
        <div className="rounded-2xl border border-dashed border-line p-12 text-center">
          <div className="text-[18px] font-bold">아직 코스가 없어요</div>
          <div className="text-[14px] text-muted mt-1">Claude에서 만든 <b>수업 파일(.educode.json)</b>을 <b>수업 파일 불러오기</b>로 넣거나, <b>기본 코스 불러오기</b>로 샘플을 가져오세요.</div>
        </div>
      ) : (
        <div className="grid gap-4 items-start" style={{ gridTemplateColumns: '280px minmax(0,1fr)' }}>
          {/* 주차 목록 */}
          <div className="grid gap-2">
            {course.lessons.map((l, i) => {
              const todo = l.steps.reduce((n, st) => n + missing(st).length, 0)
              const on = l.id === lesson?.id
              return (
                <div key={l.id} className={`group rounded-2xl border p-3.5 cursor-pointer transition-colors ${on ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-accent'}`} onClick={() => setLid(l.id)}>
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-bold text-accent">{l.week}주차</span>
                    <span className="flex opacity-0 group-hover:opacity-100 transition-opacity">
                      <button aria-label="위로" className="p-1 text-faint hover:text-ink" onClick={e => { e.stopPropagation(); putCourse({ ...course, lessons: move(course.lessons, i, -1) }) }}><ArrowUp size={14} /></button>
                      <button aria-label="아래로" className="p-1 text-faint hover:text-ink" onClick={e => { e.stopPropagation(); putCourse({ ...course, lessons: move(course.lessons, i, 1) }) }}><ArrowDown size={14} /></button>
                    </span>
                  </div>
                  <div className="text-[15px] font-semibold mt-0.5 leading-snug">{l.title || '제목 없음'}</div>
                  <div className="flex items-center gap-2 mt-2 text-[12px]">
                    <span className="text-muted">활동 {l.steps.length}개{isMaterial(l) ? ' · PPT' : ''}</span>
                    {todo ? <span className="text-amber-600 flex items-center gap-1"><AlertCircle size={12} />채울 곳 {todo}</span> : <span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 size={12} />완성</span>}
                  </div>
                </div>
              )
            })}
            <button onClick={() => setNewWeek(true)} className="rounded-2xl border border-dashed border-line p-3.5 text-[14px] font-semibold text-muted hover:text-ink hover:border-accent flex items-center justify-center gap-1.5"><Plus size={16} />새 주차 만들기</button>
          </div>

          {/* 주차 편집 */}
          {lesson ? <WeekEditor key={lesson.id} lesson={lesson} subject={course.subject} onSave={saveLesson} onPreview={() => setPreview(true)}
            onDelete={() => {
              if (!confirm(`'${lesson.week}주차 ${lesson.title}'를 지울까요?${s.progress.some(p => p.lessonId === lesson.id) ? '\n학생 기록은 남지만 학생 화면에서 사라져요.' : ''}`)) return
              putCourse({ ...course, lessons: course.lessons.filter(x => x.id !== lesson.id) }); setLid('')
            }} />
            : <div className="rounded-2xl border border-dashed border-line p-12 text-center text-muted">왼쪽에서 <b>새 주차 만들기</b>를 눌러 첫 수업을 만들어 보세요.</div>}
        </div>
      )}

      {newWeek && course && <NewWeek week={(course.lessons.at(-1)?.week ?? 0) + 1} subject={course.subject} onClose={() => setNewWeek(false)} onCreate={l => { putCourse({ ...course, lessons: [...course.lessons, l] }); setLid(l.id); setNewWeek(false) }} />}
      {meta && <CourseMeta course={meta} onClose={() => setMeta(null)} onSave={c => { putCourse(c); setCid(c.id); setMeta(null) }} onDelete={courses.some(c => c.id === meta.id) ? () => {
        if (s.classCourses.some(x => x.courseId === meta.id)) { alert('반에 배정된 코스는 지울 수 없어요. 먼저 코스 배정에서 빼 주세요.'); return }
        if (!confirm(`'${meta.title}' 코스를 지울까요?`)) return
        useStore.setState(st => ({ courses: st.courses.filter(c => c.id !== meta.id) })); setMeta(null); setCid('')
      } : undefined} />}
      {imp && <ImportDialog file={imp} courses={courses} current={course?.id} onClose={() => setImp(null)} onDone={(cId, lId) => { setImp(null); setCid(cId); setLid(lId) }} />}
      {preview && course && lesson && <PreviewPlayer course={course} lesson={lesson} onClose={closePreview} />}
    </div>
  )
}

function NewWeek({ week, subject, onClose, onCreate }: { week: number; subject: Subject; onClose: () => void; onCreate: (l: Lesson) => void }) {
  const [title, setTitle] = useState('')
  const [tpl, setTpl] = useState<'primm' | 'simple'>('primm')
  const kinds: Kind[] = tpl === 'simple' ? ['slide', 'wrap']
    : subject === 'scratch' ? ['slide', 'quiz', 'scratch', 'wrap']
    : subject === 'robot' ? ['slide', 'robot', 'wrap']
    : ['slide', 'quiz', 'predict', 'run', 'bug', 'mission', 'wrap']
  return (
    <Modal open onClose={onClose} title={`${week}주차 만들기`} width={620}
      footer={<><Button onClick={onClose}>취소</Button><Button variant="primary" disabled={!title.trim()} onClick={() => onCreate({ id: rid('ls'), week, title: title.trim(), summary: '', steps: kinds.map(blank) })}>만들기</Button></>}>
      <div className="grid gap-5">
        <Field label="이번 주 수업 제목"><Input autoFocus value={title} onChange={e => setTitle(e.target.value)} placeholder="예: 컴퓨터와 첫 대화 — 출력과 입력" /></Field>
        <div>
          <div className="text-[13px] font-semibold mb-2">어떻게 시작할까요?</div>
          <div className="grid grid-cols-2 gap-3">
            {([['primm', '기본 틀로 시작 (추천)', '자주 쓰는 활동이 순서대로 들어가 있어요. 빈칸만 채우면 돼요.'], ['simple', '빈 수업으로 시작', 'PPT와 정리만 있어요. 활동은 직접 골라 넣어요.']] as const).map(([v, t, d]) => (
              <button key={v} onClick={() => setTpl(v)} className={`text-left p-4 rounded-xl border-2 transition-colors ${tpl === v ? 'border-accent bg-accent-soft' : 'border-line hover:border-accent'}`}>
                <div className="text-[14px] font-bold">{t}</div><div className="text-[12.5px] text-muted mt-1 leading-relaxed">{d}</div>
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5 mt-3 text-[12px] text-muted">
            들어가는 활동:{kinds.map((k, i) => <span key={i} className="px-2 py-0.5 rounded-full bg-sunken text-ink">{k === 'slide' ? 'PPT·설명' : kindLabel(k)}</span>)}
          </div>
        </div>
      </div>
    </Modal>
  )
}

function WeekEditor({ lesson, subject, onSave, onPreview, onDelete }: { lesson: Lesson; subject: Subject; onSave: (l: Lesson) => void; onPreview: () => void; onDelete: () => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [picking, setPicking] = useState(false)
  const material = lesson.steps[0]?.kind === 'slide' ? lesson.steps[0] : null
  const acts = lesson.steps.filter(st => st !== material || !(material.kind === 'slide' && material.embedUrl))
  const setStep = (st: Step) => onSave({ ...lesson, steps: lesson.steps.map(x => x.id === st.id ? st : x) })
  const setPpt = (url: string) => {
    const embedUrl = toEmbed(url) || undefined
    if (material) setStep({ ...material, embedUrl, title: material.title || '오늘의 수업' })
    else onSave({ ...lesson, steps: [{ ...(blank('slide') as Extract<Step, { kind: 'slide' }>), title: '오늘의 수업', embedUrl }, ...lesson.steps] })
  }
  const add = (k: Kind) => {
    const st = blank(k), steps = [...lesson.steps]
    const at = steps.findIndex(x => STAGE_ORDER.indexOf(x.stage) > STAGE_ORDER.indexOf(st.stage))
    steps.splice(at < 0 ? steps.length : at, 0, st)
    onSave({ ...lesson, steps }); setPicking(false); setOpen(st.id)
  }
  const embed = material?.kind === 'slide' ? material.embedUrl : undefined

  return (
    <div className="grid gap-4 min-w-0">
      {/* 머리 */}
      <div className="rounded-2xl border border-line bg-surface p-5">
        <div className="flex items-start gap-3">
          <div className="w-[72px] shrink-0"><div className="text-[11px] text-muted mb-1">주차</div><Input type="number" min={1} value={lesson.week} onChange={e => onSave({ ...lesson, week: +e.target.value || 1 })} /></div>
          <div className="flex-1 min-w-0"><div className="text-[11px] text-muted mb-1">수업 제목</div><Input value={lesson.title} onChange={e => onSave({ ...lesson, title: e.target.value })} className="font-semibold" /></div>
          <div className="pt-5 flex gap-2 shrink-0">
            <Button variant="primary" icon={<MonitorPlay size={15} />} onClick={onPreview}>자료 보기 (선생님)</Button>
            <Button variant="ghost" icon={<Trash2 size={14} />} onClick={onDelete} aria-label="주차 삭제" />
          </div>
        </div>
        <div className="mt-3"><div className="text-[11px] text-muted mb-1">한 줄 소개 <span className="text-faint">· 학생 수업 목록에 보여요</span></div><Input value={lesson.summary} onChange={e => onSave({ ...lesson, summary: e.target.value })} placeholder="예: print()로 화면에 글자를 보여 주고, input()으로 대답을 받아요" /></div>
      </div>

      {/* ① 수업 자료 */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <SectionTitle n={1} title="수업 자료 (PPT)" sub="학생이 수업 처음에 보는 슬라이드예요. 링크만 붙여 넣으면 돼요." />
        <div className="grid gap-4 mt-4" style={{ gridTemplateColumns: embed ? 'minmax(0,1fr) 320px' : '1fr' }}>
          <div className="grid gap-2 content-start">
            <div className="relative">
              <Link2 size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <Input value={embed ?? ''} onChange={e => setPpt(e.target.value)} placeholder="구글 슬라이드 또는 Canva 링크를 여기에 붙여 넣으세요" className="pl-9 h-11" />
            </div>
            {embed ? <div className="flex items-center gap-3 text-[13px]"><span className="text-emerald-600 flex items-center gap-1"><CheckCircle2 size={14} />연결됨</span><button className="text-muted hover:text-ink underline" onClick={() => setPpt('')}>링크 빼기</button></div>
              : <details className="text-[13px] text-muted">
                  <summary className="cursor-pointer hover:text-ink">링크는 어디서 얻나요?</summary>
                  <ul className="mt-2 grid gap-1 pl-4 list-disc leading-relaxed">
                    <li><b>구글 슬라이드</b>: 파일 → 공유 → <b>웹에 게시</b> → 게시 → 나온 링크 복사 (가장 빠르고 애니메이션도 돼요)</li>
                    <li><b>Canva</b>: 공유 → <b>보기 전용 링크</b> 복사</li>
                    <li>PPT 파일은 구글 드라이브에 올려 구글 슬라이드로 연 뒤 위 방법으로 게시해요.</li>
                    <li>PPT 없이 쓰려면 아래 활동에서 <b>설명 카드</b>를 추가하세요.</li>
                  </ul>
                </details>}
          </div>
          {embed && <iframe title="PPT 미리보기" src={safeFrameUrl(embed)} sandbox={FRAME_SANDBOX} className="w-full aspect-video rounded-xl border border-line bg-sunken" />}
        </div>
      </section>

      {/* ② 수업 활동 */}
      <section className="rounded-2xl border border-line bg-surface p-5">
        <SectionTitle n={2} title="수업 활동" sub="학생은 위에서부터 차례로 해요. 카드를 누르면 바로 내용을 채울 수 있어요. 바꾼 내용은 자동 저장돼요." />
        <div className="grid gap-2 mt-4">
          {acts.map(st => {
            const i = lesson.steps.indexOf(st), k = kindInfo(st.kind), miss = missing(st), isOpen = open === st.id
            return (
              <div key={st.id} className={`rounded-xl border transition-colors ${isOpen ? 'border-accent shadow-sm' : 'border-line hover:border-accent'}`}>
                <div className="flex items-center gap-3 px-3.5 py-3 cursor-pointer" onClick={() => setOpen(isOpen ? null : st.id)}>
                  <span className="w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0" style={{ background: k.tone }}>{k.icon}</span>
                  <span className="flex-1 min-w-0">
                    <span className="text-[11.5px] font-semibold" style={{ color: k.tone }}>{st.bonus ? '⭐ 보너스 · ' : ''}{k.label}</span>
                    <span className="block text-[14.5px] font-semibold truncate">{st.title || <span className="text-faint font-normal">제목을 정해 주세요</span>}</span>
                  </span>
                  {miss.length ? <span className="text-[12px] text-amber-600 flex items-center gap-1 shrink-0"><AlertCircle size={13} />{miss.join(', ')} 채우기</span> : <span className="text-[12px] text-emerald-600 flex items-center gap-1 shrink-0"><CheckCircle2 size={13} />완성</span>}
                  <span className="flex shrink-0" onClick={e => e.stopPropagation()}>
                    <button aria-label="위로" title="위로" className="p-1.5 text-faint hover:text-ink" onClick={() => onSave({ ...lesson, steps: move(lesson.steps, i, -1) })}><ArrowUp size={14} /></button>
                    <button aria-label="아래로" title="아래로" className="p-1.5 text-faint hover:text-ink" onClick={() => onSave({ ...lesson, steps: move(lesson.steps, i, 1) })}><ArrowDown size={14} /></button>
                    <button aria-label="복제" title="복제" className="p-1.5 text-faint hover:text-ink" onClick={() => { const c = { ...structuredClone(st), id: rid('st'), title: st.title + ' (복사)' }; const a = [...lesson.steps]; a.splice(i + 1, 0, c); onSave({ ...lesson, steps: a }) }}><Copy size={14} /></button>
                    <button aria-label="삭제" title="삭제" className="p-1.5 text-faint hover:text-rose-600" onClick={() => { if (confirm(`'${st.title || k.label}' 활동을 지울까요?`)) onSave({ ...lesson, steps: lesson.steps.filter(x => x.id !== st.id) }) }}><Trash2 size={14} /></button>
                  </span>
                  <ChevronDown size={16} className={`text-faint transition-transform ${isOpen ? 'rotate-180' : ''}`} />
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                      <div className="border-t border-line px-4 py-4 grid gap-3 bg-sunken/40">
                        <Tip kind={st.kind} />
                        <Field label="제목 (학생에게 보이는 이름)"><Input value={st.title} onChange={e => setStep({ ...st, title: e.target.value })} placeholder={k.label} /></Field>
                        <Body st={st} set={p => setStep({ ...st, ...p } as Step)} subject={subject} />
                        <div className="flex justify-end"><Button size="sm" onClick={() => setOpen(null)}>접기</Button></div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}

          {!picking ? (
            <button onClick={() => setPicking(true)} className="rounded-xl border border-dashed border-line py-3.5 text-[14px] font-semibold text-muted hover:text-ink hover:border-accent flex items-center justify-center gap-1.5"><Plus size={16} />활동 추가하기</button>
          ) : (
            <div className="rounded-xl border border-accent p-4">
              <div className="flex items-center justify-between mb-3"><div className="text-[14px] font-bold">어떤 활동을 넣을까요?</div><button aria-label="닫기" className="p-1 text-faint hover:text-ink" onClick={() => setPicking(false)}><X size={16} /></button></div>
              <div className="grid gap-3">
                {GROUPS.map(g => (
                  <div key={g.title}>
                    <div className="text-[12px] text-muted mb-1.5"><b className="text-ink">{g.title}</b>{g.sub && ` · ${g.sub}`}</div>
                    <div className="grid grid-cols-3 gap-2">
                      {g.kinds.filter(k => subject === 'python' || subject === 'c' ? !['scratch', 'robot'].includes(k) : true).map(kk => { const k = kindInfo(kk); return (
                        <button key={kk} onClick={() => add(kk)} className="text-left p-3 rounded-lg border border-line hover:border-accent hover:bg-sunken flex gap-2.5">
                          <span className="w-7 h-7 rounded-md flex items-center justify-center text-white shrink-0" style={{ background: k.tone }}>{k.icon}</span>
                          <span><span className="block text-[13.5px] font-semibold">{k.label}</span><span className="block text-[12px] text-muted leading-snug mt-0.5">{k.desc}</span></span>
                        </button>
                      ) })}
                    </div>
                  </div>
                ))}
              </div>
              <div className="text-[12px] text-faint mt-3">새 활동은 수업 흐름(알려주기 → 맞히기 → 고치기 → 만들기 → 마무리)에 맞는 자리에 자동으로 들어가요.</div>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

function ImportDialog({ file, courses, current, onClose, onDone }: { file: { course: Course; keys: StepKey[]; name: string }; courses: Course[]; current?: string; onClose: () => void; onDone: (courseId: string, lessonId: string) => void }) {
  const s = useStore()
  const inc = [...file.course.lessons].sort((a, b) => a.week - b.week)
  const same = courses.find(c => c.title === file.course.title)
  const [target, setTarget] = useState<string>(same?.id ?? (inc.length >= 6 || !current ? 'new' : current))
  const tc = courses.find(c => c.id === target)
  const clash = tc ? inc.filter(l => tc.lessons.some(x => x.week === l.week)).map(l => l.week) : []
  const pics = inc.reduce((n, l) => n + l.steps.reduce((m, st) => m + (st.kind === 'slide' ? st.cards.filter(c => c.image).length : 0), 0), 0)
  const [busy, setBusy] = useState(false)
  const apply = async () => {
    const keys = file.keys
    // 설명 그림을 서버 보관함에 올리고 주소로 바꿔 둠 (실패하면 파일째 그대로 둬도 화면에는 보여요)
    setBusy(true)
    const hosted = await hostCourseImages(file.course, file.course.branchId).catch(() => ({ course: file.course, uploaded: 0, kept: 0, shrunk: 0 }))
    setBusy(false)
    const fc = hosted.course
    const incH = [...fc.lessons].sort((a, b) => a.week - b.week)
    if (hosted.kept) s.toast({ title: `설명 그림 ${hosted.kept}장은 줄여서 코스 안에 넣었어요`, body: '서버 그림 보관함이 없어요. 설정 SQL(setup.sql)을 다시 실행하면 다음부터 자동으로 올려요.', tone: 'warn' })
    if (target === 'new') {
      useStore.setState(st => ({ courses: [...st.courses, fc], stepKeys: [...st.stepKeys, ...keys] }))
      s.toast({ title: `「${file.course.title}」 코스를 만들었어요`, body: `${inc.length}주차`, tone: 'good' })
      return onDone(fc.id, incH[0]?.id ?? '')
    }
    if (!tc) return
    const weeks = new Set(incH.map(l => l.week))
    const lessons = [...tc.lessons.filter(l => !weeks.has(l.week)), ...incH].sort((a, b) => a.week - b.week)
    putCourse({ ...tc, lessons })
    useStore.setState(st => ({ stepKeys: [...st.stepKeys, ...keys] }))
    s.toast({ title: `「${tc.title}」에 ${inc.length}주차를 넣었어요`, body: clash.length ? `${clash.join(', ')}주차는 새 내용으로 바꿨어요` : undefined, tone: 'good' })
    onDone(tc.id, incH[0]?.id ?? '')
  }
  return (
    <Modal open onClose={onClose} title="수업 파일 불러오기" sub={file.name} width={620}
      footer={<><Button onClick={onClose} disabled={busy}>취소</Button><Button variant="primary" onClick={() => { void apply() }} disabled={busy}>{busy ? <><Loader2 size={14} className="animate-spin" /> 설명 그림 올리는 중…</> : target === 'new' ? '새 코스로 만들기' : `${inc.length}개 주차 넣기`}</Button></>}>
      <div className="grid gap-4">
        <div className="rounded-xl bg-sunken p-4">
          <div className="text-[12px] text-muted">{SUBJECTS.find(x => x.v === file.course.subject)?.label} · {file.course.level}</div>
          <div className="text-[17px] font-bold mt-0.5">{file.course.title}</div>
          {pics > 0 && <div className="text-[12.5px] text-muted mt-1">설명 그림 {pics}장이 함께 들어가요</div>}
          <div className="grid gap-1 mt-3 max-h-[200px] overflow-auto">
            {inc.map(l => { const todo = l.steps.reduce((n, st) => n + missing(st).length, 0); return (
              <div key={l.id} className="flex items-center gap-2 text-[13.5px]"><b className="w-12 text-accent">{l.week}주차</b><span className="flex-1 truncate">{l.title}</span><span className="text-muted text-[12px]">활동 {l.steps.length}개</span>{todo ? <span className="text-amber-600 text-[12px]">채울 곳 {todo}</span> : <CheckCircle2 size={13} className="text-emerald-600" />}</div>
            ) })}
          </div>
        </div>
        <Field label="어디에 넣을까요?">
          <Select value={target} onChange={e => setTarget(e.target.value)}>
            <option value="new">새 코스로 만들기 — 「{file.course.title}」</option>
            {courses.map(c => <option key={c.id} value={c.id}>기존 코스에 넣기 — 「{c.title}」 ({c.lessons.length}주차)</option>)}
          </Select>
        </Field>
        {tc && <div className="text-[13px] leading-relaxed">{clash.length
          ? <span className="text-amber-700">⚠ {clash.join(', ')}주차는 이미 있어서 파일 내용으로 <b>바뀌어요</b>. 나머지 주차는 그대로 두고 새 주차만 더해요.</span>
          : <span className="text-muted">같은 주차가 없어서 그대로 더해져요. 기존 주차는 바뀌지 않아요.</span>}</div>}
      </div>
    </Modal>
  )
}

/** 설명 카드 그림: 미리보기 · 바꾸기 · 빼기 (고른 그림은 줄여서 서버 보관함에 올려요) */
function CardImage({ image, onChange }: { image?: string; onChange: (v: string | undefined) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const pick = async (f?: File) => {
    if (!f) return
    setBusy(true)
    try {
      const data = await shrinkData(await fileToSmallImage(f))
      const url = await uploadImage(data, useStore.getState().session?.branchId ?? '')
      onChange(url ?? data)
    } catch { /* 그림이 아닌 파일 */ } finally { setBusy(false); if (ref.current) ref.current.value = '' }
  }
  return (
    <div className="flex items-center gap-2">
      {image ? <img src={safeImageUrl(image)} alt="" className="h-16 aspect-video object-contain rounded-md border border-line bg-white" /> : <div className="h-16 aspect-video rounded-md border border-dashed border-line flex items-center justify-center text-faint"><ImageOff size={16} /></div>}
      <div className="flex flex-col gap-1 items-start">
        <button className="text-[12.5px] text-accent inline-flex items-center gap-1" disabled={busy} onClick={() => ref.current?.click()}>{busy ? <Loader2 size={12} className="animate-spin" /> : <ImagePlus size={12} />} {image ? '그림 바꾸기' : '설명 그림 넣기'}</button>
        {image && <button className="text-[12px] text-muted" onClick={() => onChange(undefined)}>그림 빼기</button>}
      </div>
      <input ref={ref} type="file" accept="image/*" hidden onChange={e => { void pick(e.target.files?.[0]) }} />
    </div>
  )
}

function SectionTitle({ n, title, sub }: { n: number; title: string; sub: string }) {
  return <div className="flex items-start gap-3"><span className="w-7 h-7 rounded-full bg-accent text-accent-ink text-[13px] font-bold flex items-center justify-center shrink-0">{n}</span><div><div className="text-[16px] font-bold">{title}</div><div className="text-[13px] text-muted mt-0.5">{sub}</div></div></div>
}

const TIPS: Partial<Record<Kind, string>> = {
  slide: 'PPT 없이 카드 몇 장으로 설명할 때 써요. 카드 한 장에 한 가지 생각만, 짧게!',
  quiz: '방금 배운 걸 바로 확인해요. 헷갈리기 쉬운 보기를 섞으면 더 좋아요.',
  predict: '실행하기 전에 결과를 먼저 맞혀 보게 해요. 학생은 자신감을 걸고 맞히면 보너스를 받아요.',
  run: '코드를 직접 실행해 보고 무엇이 일어나는지 관찰해요. "이것도 해 봐요"에 작은 도전을 적어 주세요.',
  bug: '일부러 틀린 코드를 주고 고치게 해요. 테스트를 통과하면 성공이에요.',
  parsons: '정답 코드를 한 줄씩 적으면 학생에게는 섞여서 보여요.',
  modify: '돌아가는 코드를 주고 조금 바꿔서 새 결과를 만들게 해요.',
  mission: '빈 칸에서 스스로 만들어요. 테스트(입력 → 기대 출력)로 자동 채점돼요. 막히면 힌트가 3단계로 열려요.',
  scratch: '화면 안 스크래치 편집기에서 만들고 .sb3 파일로 제출해요.',
  robot: '설명서 단계를 하나씩 체크하고 완성 사진을 올려요.',
  wrap: '오늘 배운 핵심을 2~3줄로 적어 주세요. 학생은 쉬웠는지 어려웠는지 고르고 수업을 마쳐요.',
}
function Tip({ kind }: { kind: Kind }) {
  const t = TIPS[kind]; if (!t) return null
  return <div className="text-[13px] leading-relaxed rounded-lg px-3 py-2 bg-accent-soft text-ink flex gap-2"><Sparkles size={15} className="text-accent shrink-0 mt-0.5" />{t}</div>
}

export const clearPreview = () => useStore.setState(st => ({ progress: st.progress.filter(p => p.studentId !== '__preview'), learners: st.learners.filter(l => l.id !== '__preview') }))

/** 선생님 보기: 학생 화면 그대로, 순서 상관없이 스텝 이동 · 기록은 남지 않음 */
export function PreviewPlayer({ course, lesson, onClose }: { course: Course; lesson: Lesson; onClose: () => void }) {
  const mc: MyCourse = { cc: { id: '__preview_cc', classId: '', courseId: course.id, start: '', end: '', openMode: 'all', openedLessons: [] }, course, className: '미리보기', daysLeft: 30, open: () => true, openOn: () => undefined }
  return (
    <div className="fixed inset-0 z-[70]">
      <div className="ec" style={{ height: '100%' }}><Player studentId="__preview" mc={mc} lesson={lesson} onExit={onClose} onCert={() => {}} teacher /></div>
      <div className="fixed bottom-[84px] left-6 z-[80] flex items-center gap-3 rounded-full bg-black/75 text-white text-[12.5px] pl-4 pr-1.5 py-1.5 shadow-lg">
        기록이 남지 않아요
        <button className="rounded-full bg-white text-black px-3 py-1 font-semibold" onClick={onClose}>닫기</button>
      </div>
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

export function Body({ st, set, subject }: { st: Step; set: (p: Partial<Step>) => void; subject: Subject }) {
  switch (st.kind) {
    case 'slide': return <>
      <Field label="구글 슬라이드 · Canva 링크 (붙여넣으면 수업용 링크로 바뀌어요)" hint="구글 슬라이드: 파일 → 공유 → 웹에 게시 링크가 가장 빨라요. 비워 두면 아래 카드로 설명해요.">
        <Input value={st.embedUrl ?? ''} onChange={e => set({ embedUrl: toEmbed(e.target.value) || undefined })} placeholder="https://docs.google.com/presentation/d/…" />
      </Field>
      {st.embedUrl && <iframe title="미리보기" src={safeFrameUrl(st.embedUrl)} sandbox={FRAME_SANDBOX} className="w-full aspect-video rounded-lg border border-line" />}
      {!st.embedUrl && <Field label="설명 카드">
        <div className="flex flex-col gap-2">
          {st.cards.map((c, i) => <div key={i} className="p-3 rounded-xl border border-line grid gap-1.5">
            <Input value={c.head} placeholder="카드 제목" onChange={e => set({ cards: st.cards.map((x, j) => j === i ? { ...x, head: e.target.value } : x) })} />
            <Area value={c.body} rows={2} placeholder="쉽고 짧게 설명해요" onChange={v => set({ cards: st.cards.map((x, j) => j === i ? { ...x, body: v } : x) })} />
            <Area value={c.code ?? ''} rows={2} code placeholder="(선택) 예시 코드" onChange={v => set({ cards: st.cards.map((x, j) => j === i ? { ...x, code: v || undefined } : x) })} />
            <CardImage image={c.image} onChange={image => set({ cards: st.cards.map((x, j) => j === i ? { ...x, image } : x) })} />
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
  const keyCode = useStore(x => x.stepKeys.find(k => k.id === st.id)?.code)
  const [answer, setAnswer] = useState(keyCode ?? '')
  const [res, setRes] = useState<TestResult[] | null>(null)
  const [busy, setBusy] = useState(false)
  const tests = st.tests
  const setTest = (i: number, p: Partial<TestCase>) => set({ tests: tests.map((t, j) => j === i ? { ...t, ...p } : t) })
  return <>
    <div className="grid grid-cols-2 gap-3">
      <Field label="이야기 (상황 설명)"><Area value={st.story} rows={3} onChange={v => set({ story: v })} /></Field>
      <Field label="목표 (한 문장)"><Area value={st.goal} rows={3} onChange={v => set({ goal: v })} /></Field>
    </div>
    <label className="flex items-center gap-2 text-[13px] cursor-pointer select-none"><input type="checkbox" checked={!!st.bonus} onChange={e => set({ bonus: e.target.checked || undefined })} />⭐ 보너스 문제 (잘하는 학생용 · 정리 뒤에 두면 차시 완료·수료에 들어가지 않아요)</label>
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
      <div className="text-[13px] font-semibold">정답 코드로 테스트 확인 <span className="font-normal text-muted">· 선생님만 보여요</span></div>
      <Area value={answer} rows={5} code onChange={v => { setAnswer(v); saveKey(st.id, v) }} placeholder="선생님 정답 코드를 넣고 확인을 누르면 테스트가 맞게 만들어졌는지 보여줘요" />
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
