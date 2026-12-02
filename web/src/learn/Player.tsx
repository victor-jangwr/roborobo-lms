import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, Check, ChevronRight, Lightbulb, Lock, Maximize2, Minus, Play, Plus, RotateCcw, Sparkles, Volume2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { useStore } from '../lib/store'
import { award, checkCourse, finishLesson, getProgress, learnerOf, saveStep, setCurrent, type MyCourse } from './actions'
import { REWARD, levelOf } from './content'
import { preloadLessonImages } from './images'
import { Inline, Rich, plain } from './RichText'
import { runPython, runTests, textOnly, usesTurtle, type RunOut, type TestResult } from './python'
import type { CodeStep, Lesson, ParsonsStep, PredictStep, QuizStep, RobotStep, RunStep, ScratchStep, SlideStep, Step, WrapStep } from './types'
import { Bar, CodeEditor, CodeView, PetAvatar } from './widgets'

const ease = [0.22, 1, 0.36, 1] as const
const STAGE_LABEL: Record<Step['stage'], string> = { warmup: '워밍업', concept: '개념', predict: '① 예측', run: '② 실행', investigate: '③ 탐구', modify: '④ 바꾸기', make: '⑤ 만들기', wrap: '정리' }

export type Gain = { xp: number; coin: number; levelUp?: number; label?: string } | null
interface Ctx { studentId: string; courseId: string; lessonId: string; classId: string }

/** teacher: 선생님 보기 — 순서와 상관없이 아무 스텝으로나 바로 이동 */
export default function Player({ studentId, mc, lesson, onExit, onCert, teacher }: { studentId: string; mc: MyCourse; lesson: Lesson; onExit: () => void; onCert: (no: string) => void; teacher?: boolean }) {
  const s = useStore()
  const learner = learnerOf(s, studentId)
  const lv = levelOf(learner.xp)
  const prog = getProgress(s, studentId, lesson.id)
  const cc = s.classCourses.find(c => c.id === mc.cc.id) ?? mc.cc
  const live = cc.live?.lessonId === lesson.id ? cc.live : undefined
  const current = prog?.current ?? 0
  const maxOpen = live ? live.openStep : lesson.steps.length - 1
  const reach = Math.min(maxOpen, current)
  const [idx, setIdx] = useState(() => Math.min(reach, lesson.steps.length - 1))
  const [gain, setGain] = useState<Gain>(null)
  const [focus, setFocus] = useState(false)
  const [codeSize, setCodeSize] = useState(16)
  const [pick, setPick] = useState(false)
  const pickRef = useRef<HTMLSpanElement>(null)
  useEffect(() => { if (!pick) return; const h = (e: MouseEvent) => { if (!pickRef.current?.contains(e.target as Node)) setPick(false) }; document.addEventListener('mousedown', h); return () => document.removeEventListener('mousedown', h) }, [pick])
  const step = lesson.steps[idx]
  const ctx: Ctx = { studentId, courseId: mc.course.id, lessonId: lesson.id, classId: cc.classId }
  const rec = prog?.steps[step.id]

  useEffect(() => { if (!gain) return; const t = setTimeout(() => setGain(null), 2600); return () => clearTimeout(t) }, [gain])
  useEffect(() => { preloadLessonImages(lesson.steps) }, [lesson.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const complete = (g: Gain) => {
    if (g) setGain(g)
    setCurrent(studentId, lesson.id, idx + 1)
  }
  // 보너스: 차시를 끝낸(정리까지 한) 학생은 보너스 문제를 순서 상관없이 자유롭게 열어요
  const lessonDone = !!prog?.doneAt
  const coreCount = lesson.steps.filter(st => !st.bonus).length
  const bonusSteps = lesson.steps.filter(st => st.bonus)
  const canGo = (i: number) => !!teacher || (!!lesson.steps[i]?.bonus && lessonDone) || i <= Math.min(maxOpen, Math.max(current, prog?.steps[step.id]?.done ? idx + 1 : current))
  const next = () => { if (idx + 1 < lesson.steps.length && canGo(idx + 1)) setIdx(idx + 1) }
  const nextLocked = idx + 1 < lesson.steps.length && !canGo(idx + 1)
  const waitingTeacher = !!live && idx + 1 < lesson.steps.length && idx + 1 > live.openStep && rec?.done

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      {!focus && (
        <header className="h-[68px] shrink-0 flex items-center gap-5 px-6 border-b" style={{ borderColor: 'var(--ec-line)', background: 'color-mix(in srgb, var(--ec-bg) 55%, transparent)', backdropFilter: 'blur(14px)' }}>
          <button onClick={onExit} className="flex items-center gap-3 min-w-0 text-left" aria-label="수업 목록으로">
            <span className="w-9 h-9 rounded-xl flex items-center justify-center ec-panel-2"><ArrowLeft size={18} /></span>
            <span className="min-w-0">
              <span className="block text-[12px]" style={{ color: 'var(--ec-muted)' }}>{mc.course.title} · {lesson.week}주차</span>
              <span className="block text-[16px] font-semibold truncate max-w-[300px]">{lesson.title}</span>
            </span>
          </button>
          <nav aria-label="스텝" className="flex-1 flex items-center justify-center gap-1.5 overflow-x-auto">
            {lesson.steps.map((st, i) => {
              const done = !!prog?.steps[st.id]?.done, now = i === idx, open = canGo(i)
              return (
                <button key={st.id} disabled={!open} onClick={() => setIdx(i)} title={`${STAGE_LABEL[st.stage]} · ${st.title}`} aria-label={`${i + 1}. ${st.title}`}
                  className="relative flex items-center justify-center" style={{ height: 22 }}>
                  {st.bonus && !now ? <span style={{ fontSize: 13, lineHeight: 1, opacity: open ? 1 : 0.35, filter: prog?.steps[st.id]?.correct ? undefined : 'grayscale(1)' }}>⭐</span> : <span className={now ? 'ec-grad' : ''} style={{ display: 'block', width: now ? 54 : 30, height: 6, borderRadius: 99, transition: 'all .3s', background: now ? undefined : done ? 'color-mix(in srgb, var(--ec-a) 55%, transparent)' : open ? 'color-mix(in srgb, var(--ec-ink) 22%, transparent)' : 'color-mix(in srgb, var(--ec-ink) 9%, transparent)', boxShadow: now ? '0 0 14px color-mix(in srgb, var(--ec-b) 60%, transparent)' : undefined }} />}
                </button>
              )
            })}
            <span className="ml-3 text-[13px] whitespace-nowrap" style={{ color: 'var(--ec-sub)' }}>{step.bonus
              ? <>⭐ 보너스 <b className="ec-text-accent">{bonusSteps.indexOf(step) + 1}</b> / {bonusSteps.length} · <b>{bonusSteps.filter(b => prog?.steps[b.id]?.correct).length}</b>개 해결</>
              : <>스텝 <b className="ec-text-accent">{Math.min(idx + 1, coreCount)}</b> / {coreCount} · {STAGE_LABEL[step.stage]}</>}</span>
            {live && <span className="ec-chip ml-2" style={{ background: 'color-mix(in srgb, var(--ec-b) 18%, transparent)', color: 'var(--ec-b)' }}>● 라이브 수업</span>}
          </nav>
          {teacher && <span className="relative" ref={pickRef}>
              <button onClick={() => setPick(!pick)} className="ec-btn ec-btn-ghost h-9 text-[13px]" aria-expanded={pick}>📑 스텝 고르기 <ChevronRight size={14} className={pick ? 'rotate-90 transition-transform' : 'transition-transform'} /></button>
              {pick && <>
                <span className="absolute right-0 top-11 z-[61] w-[360px] max-h-[70vh] overflow-auto ec-scroll ec-panel p-2 flex flex-col" style={{ background: 'var(--ec-bg)' }}>
                  {lesson.steps.map((st, i) => (
                    <button key={st.id} onClick={() => { setIdx(i); setPick(false) }} className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-[14px]" style={i === idx ? { background: 'color-mix(in srgb, var(--ec-a) 16%, transparent)' } : undefined}>
                      <b className="w-6 text-right shrink-0 ec-text-accent">{st.bonus ? '⭐' : i + 1}</b>
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{st.title}</span><span className="block text-[12px]" style={{ color: 'var(--ec-muted)' }}>{st.bonus ? '보너스' : STAGE_LABEL[st.stage]}</span></span>
                      {i === idx && <span className="text-[12px] ec-text-accent shrink-0">지금</span>}
                    </button>
                  ))}
                </span>
              </>}
            </span>}
          {teacher ? <span className="ec-chip" style={{ background: 'color-mix(in srgb, var(--ec-b) 18%, transparent)', color: 'var(--ec-b)' }}>👩‍🏫 선생님 보기</span> : <div className="flex items-center gap-4">
            <span className="ec-chip" style={{ background: 'color-mix(in srgb, var(--ec-a) 14%, transparent)', color: 'var(--ec-accent-text)', border: '1px solid color-mix(in srgb, var(--ec-a) 30%, transparent)' }}>● {learner.coins.toLocaleString()} 코인</span>
            <div className="w-[120px]">
              <div className="flex justify-between text-[12px] mb-1"><b>Lv {lv.level}</b><span style={{ color: 'var(--ec-muted)' }}>{lv.into}/{lv.need}</span></div>
              <Bar pct={lv.pct} />
            </div>
            <PetAvatar species={learner.pet?.species} level={lv.level} size={42} equipped={learner.equipped} />
          </div>}
        </header>
      )}

      <main className="flex-1 min-h-0 p-5 flex overflow-hidden">
        <AnimatePresence mode="wait">
          <motion.div key={step.id} className="flex-1 min-h-0 flex" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.25, ease }}>
            <StepView step={step} ctx={ctx} done={!!rec?.done} onDone={complete} codeSize={codeSize} setCodeSize={setCodeSize} focus={focus} setFocus={setFocus} onCert={onCert} lessonCourse={mc} />
          </motion.div>
        </AnimatePresence>
      </main>

      <footer className="h-[72px] shrink-0 flex items-center gap-3 px-6 border-t" style={{ borderColor: 'var(--ec-line)', background: 'color-mix(in srgb, var(--ec-bg) 55%, transparent)', backdropFilter: 'blur(14px)' }}>
        <button className="ec-btn ec-btn-ghost" disabled={idx === 0} onClick={() => setIdx(idx - 1)}><ArrowLeft size={16} /> 이전 스텝</button>
        <div className="flex-1 flex items-center justify-center text-[13px]" style={{ color: 'var(--ec-muted)' }}>
          {teacher ? '선생님 보기 · 위의 막대나 📑 스텝 고르기로 아무 스텝이나 바로 갈 수 있어요'
            : step.bonus ? `보너스 문제는 선택이에요. 하나 풀 때마다 +${REWARD.bonus.xp} XP · +${REWARD.bonus.coin} 코인 (힌트 없이 풀면 더!)`
            : step.kind === 'wrap' && rec?.done && bonusSteps.length ? <span className="ec-text-accent font-semibold">⭐ 더 하고 싶다면 보너스 문제 {bonusSteps.length}개에 도전해 보세요 (선택)</span>
            : waitingTeacher ? <span className="flex items-center gap-2"><Lock size={14} /> 선생님이 다음 스텝을 열어 주실 때까지 기다려요</span> : !rec?.done ? '이 스텝을 끝내면 다음 스텝이 열려요' : ''}
        </div>
        {step.kind === 'wrap' && rec?.done && bonusSteps.length ? <span className="flex gap-2">
            <button className="ec-btn ec-btn-ghost" onClick={onExit}>수업 목록으로</button>
            <button className="ec-btn ec-btn-primary" onClick={() => setIdx(lesson.steps.indexOf(bonusSteps[0]))}>⭐ 보너스 도전 <ChevronRight size={18} /></button>
          </span>
          : step.bonus ? <span className="flex gap-2">
            <button className="ec-btn ec-btn-ghost" onClick={onExit}>그만하기</button>
            {idx + 1 < lesson.steps.length && <button className="ec-btn ec-btn-primary" onClick={() => setIdx(idx + 1)}>다음 보너스 <ChevronRight size={18} /></button>}
          </span>
          : idx + 1 < lesson.steps.length ? <button className="ec-btn ec-btn-primary" disabled={!teacher && (nextLocked || !rec?.done)} onClick={next}>다음 스텝 <ChevronRight size={18} /></button> : rec?.done && <button className="ec-btn ec-btn-primary" onClick={onExit}>수업 목록으로 <ChevronRight size={18} /></button>}
      </footer>

      <AnimatePresence>
        {gain && (
          <motion.div initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 10 }} transition={{ duration: 0.3, ease }}
            className="fixed top-[84px] right-8 ec-panel px-5 py-4 flex items-center gap-4 z-50" style={{ borderColor: 'var(--ec-line-2)' }}>
            <PetAvatar species={learner.pet?.species} level={lv.level} size={48} equipped={learner.equipped} />
            <div>
              <div className="text-[15px] font-semibold flex items-center gap-1.5"><Sparkles size={16} className="ec-text-accent" /> {gain.label ?? '해냈어요!'}</div>
              <div className="flex gap-2 mt-2">
                {gain.xp > 0 && <span className="ec-chip ec-text-accent" style={{ background: 'color-mix(in srgb, var(--ec-a) 14%, transparent)' }}>+{gain.xp} XP</span>}
                {gain.coin > 0 && <span className="ec-chip" style={{ background: 'color-mix(in srgb, var(--ec-b) 14%, transparent)', color: 'var(--ec-b)' }}>+{gain.coin} 코인</span>}
                {gain.levelUp && <span className="ec-chip ec-grad" style={{ color: 'var(--ec-on-accent)' }}>레벨 {gain.levelUp} 달성!</span>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

interface SVProps { step: Step; ctx: Ctx; done: boolean; onDone: (g: Gain) => void; codeSize: number; setCodeSize: (n: number) => void; focus: boolean; setFocus: (b: boolean) => void; onCert: (no: string) => void; lessonCourse: MyCourse }
function StepView(p: SVProps) {
  switch (p.step.kind) {
    case 'slide': return <SlideView {...p} step={p.step} />
    case 'quiz': return <QuizView {...p} step={p.step} />
    case 'predict': return <PredictView {...p} step={p.step} />
    case 'run': return <RunView {...p} step={p.step} />
    case 'parsons': return <ParsonsView {...p} step={p.step} />
    case 'wrap': return <WrapView {...p} step={p.step} />
    case 'scratch': return <ScratchView {...p} step={p.step} />
    case 'robot': return <RobotView {...p} step={p.step} />
    default: return <CodeTask {...p} step={p.step} />
  }
}

const key = (ctx: Ctx, id: string) => `${ctx.lessonId}:${id}`
function Center({ children, w = 860 }: { children: ReactNode; w?: number }) { return <div className="flex-1 flex items-start justify-center overflow-auto ec-scroll py-4"><div className="w-full" style={{ maxWidth: w }}>{children}</div></div> }
function Kicker({ step }: { step: Step }) { return <div className="text-[12px] font-semibold tracking-[0.08em] mb-2" style={{ color: step.bonus ? 'var(--ec-b)' : 'var(--ec-muted)' }}>{step.bonus ? '⭐ 보너스' : STAGE_LABEL[step.stage]} · {step.title.toUpperCase()}</div> }
function Explain({ ok, children }: { ok: boolean; children: ReactNode }) {
  return <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-5 p-4 rounded-2xl text-[15px] leading-relaxed" style={{ background: ok ? 'color-mix(in srgb, var(--ec-good) 12%, transparent)' : 'color-mix(in srgb, var(--ec-bad) 10%, transparent)', border: `1px solid color-mix(in srgb, ${ok ? 'var(--ec-good)' : 'var(--ec-bad)'} 30%, transparent)` }}>
    <b style={{ color: ok ? 'var(--ec-good)' : 'var(--ec-bad)' }}>{ok ? '정답이에요! ' : '아쉬워요. '}</b>{typeof children === 'string' ? <Inline text={children} /> : children}
  </motion.div>
}

/** 설명 그림: 16:9 자리를 미리 잡아 두고, 다 받으면 부드럽게 나타나요 (글이 덜컹거리지 않게) */
function CardPic({ src, alt }: { src: string; alt: string }) {
  const [ok, setOk] = useState(false)
  return (
    <div className="w-full mb-6 rounded-2xl overflow-hidden relative" style={{ aspectRatio: '16 / 9', maxHeight: 460, background: 'color-mix(in srgb, var(--ec-ink) 4%, transparent)' }}>
      {!ok && <div className="absolute inset-0 animate-pulse" style={{ background: 'color-mix(in srgb, var(--ec-ink) 6%, transparent)' }} />}
      <img src={src} alt={alt} decoding="async" fetchPriority="high" onLoad={() => setOk(true)} onError={() => setOk(true)}
        className="absolute inset-0 w-full h-full object-cover transition-opacity duration-300" style={{ opacity: ok ? 1 : 0 }} />
    </div>
  )
}

function SlideView({ step, ctx, done, onDone }: SVProps & { step: SlideStep }) {
  const [i, setI] = useState(0)
  const last = i === step.cards.length - 1
  const finish = () => { saveStep(ctx, step.id, { done: true }); onDone(done ? null : award(ctx.studentId, key(ctx, step.id), REWARD.slide.xp, REWARD.slide.coin)) }
  if (step.embedUrl) return (
    <div className="flex-1 flex flex-col gap-4">
      <iframe title={step.title} src={step.embedUrl} className="flex-1 w-full rounded-2xl ec-panel" allowFullScreen />
      <div className="flex justify-end"><button className="ec-btn ec-btn-primary" onClick={finish}>{done ? '다 봤어요' : '다 봤어요 · 다음으로'} <Check size={16} /></button></div>
    </div>
  )
  const c = step.cards[i]
  return (
    <Center w={940}>
      <Kicker step={step} />
      <div className="ec-panel p-10 min-h-[440px] flex flex-col">
        <AnimatePresence mode="wait">
          <motion.div key={i} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3, ease }} className="flex-1">
            <div className="text-[13px] font-semibold ec-text-accent mb-3">{i + 1} / {step.cards.length}</div>
            <h2 className="text-[34px] font-bold leading-tight mb-5"><Inline text={c.head} /></h2>
            {c.image && <CardPic key={c.image} src={c.image} alt={c.imageAlt || c.head} />}
            <Rich text={c.body} className="text-[21px] leading-[1.7] mb-6" />
            {c.code && <CodeView code={c.code} size={18} />}
          </motion.div>
        </AnimatePresence>
        <div className="flex items-center justify-between mt-8">
          <button className="ec-btn ec-btn-ghost" disabled={i === 0} onClick={() => setI(i - 1)}><ArrowLeft size={16} /> 이전</button>
          <div className="flex gap-1.5">{step.cards.map((_, k) => <span key={k} className={k === i ? 'ec-grad' : ''} style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 99, background: k === i ? undefined : 'color-mix(in srgb, var(--ec-ink) 18%, transparent)', transition: 'all .3s' }} />)}</div>
          {last ? <button className="ec-btn ec-btn-primary" onClick={finish}>{done ? '다시 봤어요' : '다 봤어요'} <Check size={16} /></button> : <button className="ec-btn ec-btn-primary" onClick={() => setI(i + 1)}>다음 <ChevronRight size={16} /></button>}
        </div>
      </div>
    </Center>
  )
}

function Options({ options, picked, answer, show, onPick }: { options: string[]; picked: number | null; answer: number; show: boolean; onPick: (i: number) => void }) {
  return (
    <div className="grid grid-cols-2 gap-3 mt-6">
      {options.map((o, i) => {
        const right = show && i === answer, wrong = show && picked === i && i !== answer, on = picked === i
        return (
          <button key={i} onClick={() => onPick(i)} disabled={show && right}
            className="text-left p-4 rounded-2xl text-[16px] transition-all whitespace-pre-line min-h-[64px]"
            style={{ border: `1.5px solid ${right ? 'var(--ec-good)' : wrong ? 'var(--ec-bad)' : on ? 'var(--ec-a)' : 'var(--ec-line)'}`, background: right ? 'color-mix(in srgb, var(--ec-good) 12%, transparent)' : on ? 'color-mix(in srgb, var(--ec-a) 10%, transparent)' : 'color-mix(in srgb, var(--ec-ink) 3%, transparent)' }}>
            <span className="ec-mono mr-3 text-[13px]" style={{ color: 'var(--ec-muted)' }}>{String.fromCharCode(65 + i)}</span>{o}
          </button>
        )
      })}
    </div>
  )
}

function QuizView({ step, ctx, done, onDone }: SVProps & { step: QuizStep }) {
  const [picked, setPicked] = useState<number | null>(done ? step.answer : null)
  const [show, setShow] = useState(done)
  const [tries, setTries] = useState(0)
  const check = () => {
    if (picked === null) return
    setShow(true); setTries(tries + 1)
    const ok = picked === step.answer
    saveStep(ctx, step.id, { attempts: tries + 1, ...(ok ? { done: true, correct: tries === 0 } : {}) })
    if (ok) onDone(award(ctx.studentId, key(ctx, step.id), REWARD.quiz.xp, REWARD.quiz.coin))
  }
  return (
    <Center>
      <Kicker step={step} />
      <div className="ec-panel p-9">
        <h2 className="text-[26px] font-bold leading-snug"><Inline text={step.question} /></h2>
        {step.code && <div className="mt-5"><CodeView code={step.code} size={17} /></div>}
        <Options options={step.options} picked={picked} answer={step.answer} show={show} onPick={(i) => { if (show && picked === step.answer) return; setPicked(i); setShow(false) }} />
        {show && <Explain ok={picked === step.answer}>{picked === step.answer ? step.explain : '다른 답을 골라 다시 확인해 보세요.'}</Explain>}
        {!(show && picked === step.answer) && <div className="flex justify-end mt-6"><button className="ec-btn ec-btn-primary" disabled={picked === null} onClick={check}>확인하기</button></div>}
      </div>
    </Center>
  )
}

function PredictView({ step, ctx, done, onDone }: SVProps & { step: PredictStep }) {
  const [picked, setPicked] = useState<number | null>(done ? step.answer : null)
  const [bet, setBet] = useState(2)
  const [show, setShow] = useState(done)
  const submit = () => {
    if (picked === null) return
    const ok = picked === step.answer
    setShow(true)
    saveStep(ctx, step.id, { done: true, correct: ok, attempts: 1, bet })
    onDone(ok ? award(ctx.studentId, key(ctx, step.id), bet, REWARD.predict.coin) : (award(ctx.studentId, key(ctx, step.id), 0, 0), { xp: 0, coin: 0, label: '예측해 본 것만으로도 충분해요. 다음 스텝에서 실행해 확인해요!' }))
  }
  return (
    <Center>
      <Kicker step={step} />
      <div className="ec-panel p-9">
        <h2 className="text-[26px] font-bold leading-snug mb-5"><Inline text={step.question} /></h2>
        <CodeView code={step.code} size={18} />
        <Options options={step.options} picked={picked} answer={step.answer} show={show} onPick={(i) => { if (!show) setPicked(i) }} />
        {!show && (
          <div className="mt-6 flex items-center justify-between gap-4 p-4 rounded-2xl" style={{ background: 'var(--ec-goal)', border: '1px solid var(--ec-line-2)' }}>
            <div>
              <div className="text-[14px] font-semibold">얼마나 확신해요? XP를 걸어 보세요</div>
              <div className="text-[13px] mt-0.5" style={{ color: 'var(--ec-muted)' }}>맞히면 건 만큼 XP를 받아요. 틀려도 잃지 않아요.</div>
            </div>
            <div className="flex gap-2">{[1, 2, 3].map(b => <button key={b} onClick={() => setBet(b)} className={bet === b ? 'ec-btn ec-btn-primary' : 'ec-btn ec-btn-ghost'} style={{ width: 76, whiteSpace: 'nowrap' }}>{b} XP</button>)}</div>
          </div>
        )}
        {show && <Explain ok={picked === step.answer}>{step.explain}</Explain>}
        {!show && <div className="flex justify-end mt-6"><button className="ec-btn ec-btn-primary" disabled={picked === null} onClick={submit}>예측 제출</button></div>}
      </div>
    </Center>
  )
}

/** 터틀 그림판: 파이썬 화면(400×400)을 size 크기로 줄여 보여 줘요. run 을 주면 '크게 그리기' 버튼이 생겨요 */
function TurtleBox({ boxRef, size = 360, label = '🐢 그림판', run }: { boxRef: RefObject<HTMLDivElement | null>; size?: number; label?: string; run?: (el: HTMLElement, size: number) => Promise<unknown> }) {
  const [big, setBig] = useState(false)
  return (
    <div className="ec-panel-2 p-3 shrink-0 flex flex-col gap-2" style={{ width: size + 24 }}>
      <div className="flex items-center justify-between px-1">
        <span className="text-[13px] font-semibold" style={{ color: 'var(--ec-muted)' }}>{label}</span>
        {run && <button onClick={() => setBig(true)} className="flex items-center gap-1 text-[12.5px] font-semibold ec-text-accent px-2 py-1 rounded-lg" style={{ background: 'color-mix(in srgb, var(--ec-accent) 12%, transparent)' }} title="넓은 화면에서 그리기"><Maximize2 size={13} />크게 그리기</button>}
      </div>
      {big && run && <TurtleBig run={run} onClose={() => { setBig(false); if (boxRef.current) void run(boxRef.current, 400) }} />}
      <div className="rounded-xl overflow-hidden relative" style={{ width: size, height: size, background: '#fff', border: '1px solid var(--ec-line)' }}>
        <div ref={boxRef} className="ec-turtle absolute left-0 top-0" style={{ width: 400, height: 400, transform: `scale(${size / 400})`, transformOrigin: '0 0' }} />
      </div>
    </div>
  )
}

/** 크게 그리기: 화면 가득 넓은 그림판에서 같은 코드를 다시 실행 */
function TurtleBig({ run, onClose }: { run: (el: HTMLElement, size: number) => Promise<unknown>; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [mode, setMode] = useState<'wide' | 'zoom'>('wide')
  const [busy, setBusy] = useState(false)
  const box = Math.max(360, Math.min(innerWidth - 120, innerHeight - 170))
  const world = mode === 'wide' ? Math.round(box / 2) * 2 : 400   // 넓게: 실제 크기 그대로 공간만 넓게 / 확대: 원래 그림판을 크게 확대
  const go = async () => { if (!ref.current) return; setBusy(true); try { await run(ref.current, world) } finally { setBusy(false) } }
  useEffect(() => { void go() }, [mode]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }; addEventListener('keydown', k); return () => removeEventListener('keydown', k) }, [onClose])
  return (
    <div className="fixed inset-0 z-[95] flex flex-col items-center justify-center gap-4" style={{ background: 'color-mix(in srgb, var(--ec-bg) 94%, transparent)', backdropFilter: 'blur(6px)' }}>
      <div className="flex items-center gap-3">
        <span className="text-[16px] font-bold mr-2">🐢 크게 그리기</span>
        <div className="flex rounded-xl overflow-hidden" style={{ border: '1px solid var(--ec-line)' }}>
          {([['wide', '넓은 공간'], ['zoom', '확대해서 보기']] as const).map(([m, t]) => (
            <button key={m} onClick={() => setMode(m)} className={`px-4 h-9 text-[13.5px] font-semibold ${mode === m ? 'ec-grad' : ''}`} style={{ color: mode === m ? 'var(--ec-on-accent)' : 'var(--ec-sub)' }}>{t}</button>
          ))}
        </div>
        <button className="ec-btn ec-btn-primary h-9" disabled={busy} onClick={() => void go()}><Play size={15} />{busy ? '그리는 중…' : '다시 실행'}</button>
        <button className="ec-btn ec-btn-ghost h-9" onClick={onClose}><X size={15} />닫기</button>
      </div>
      <div className="rounded-2xl overflow-hidden relative shadow-2xl" style={{ width: box, height: box, background: '#fff', border: '1px solid var(--ec-line)' }}>
        {/* 파이썬 터틀은 그림판 칸에 크기를 기억해서, 모드가 바뀌면 새 칸을 만들어요 */}
        <div key={mode} ref={ref} className="ec-turtle absolute left-0 top-0" style={{ width: world, height: world, transform: `scale(${box / world})`, transformOrigin: '0 0' }} />
      </div>
      <div className="text-[12.5px]" style={{ color: 'var(--ec-faint)' }}>{mode === 'wide' ? `넓은 공간: 가로·세로 ${world}칸 (가운데가 0,0) · 작은 그림판보다 더 멀리까지 보여요` : '확대해서 보기: 작은 그림판(400칸)과 같은 그림을 크게 보여 줘요'} · Esc로 닫기</div>
    </div>
  )
}

function Output({ out, running }: { out: RunOut | null; running: boolean }) {
  return (
    <div className="ec-mono text-[15px] whitespace-pre-wrap leading-relaxed" style={{ minHeight: 60 }}>
      {running ? <span style={{ color: 'var(--ec-muted)' }}>실행 중…</span> : !out ? <span style={{ color: 'var(--ec-faint)' }}>▶ 실행을 누르면 결과가 여기에 나와요</span> : <>
        {out.output && <span>{out.output}</span>}
        {out.error && <div className="mt-1 font-sans text-[14px] p-3 rounded-xl" style={{ color: 'var(--ec-bad)', background: 'color-mix(in srgb, var(--ec-bad) 10%, transparent)' }}>{out.error}</div>}
        {out.ok && !out.output && <span style={{ color: 'var(--ec-muted)' }}>(출력 없음)</span>}
      </>}
    </div>
  )
}

function RunView({ step, ctx, done, onDone, codeSize }: SVProps & { step: RunStep }) {
  const [code, setCode] = useState(step.code)
  const [stdin, setStdin] = useState(step.stdin)
  const [out, setOut] = useState<RunOut | null>(null)
  const [running, setRunning] = useState(false)
  const turtleRef = useRef<HTMLDivElement>(null)
  const turtle = usesTurtle(code)
  const run = async () => {
    setRunning(true); const r = await runPython(code, stdin, turtle ? turtleRef.current : null); setOut(r); setRunning(false)
    if (!done) { saveStep(ctx, step.id, { done: true, attempts: 1 }); onDone(award(ctx.studentId, key(ctx, step.id), REWARD.run.xp, REWARD.run.coin)) }
  }
  return (
    <div className="flex-1 flex gap-5 min-h-0">
      <section className="ec-panel p-7 w-[36%] min-w-[340px] flex flex-col gap-4 overflow-auto ec-scroll">
        <Kicker step={step} />
        <h2 className="text-[24px] font-bold leading-snug">예측이 맞았는지 확인해요</h2>
        <Rich text={step.prompt} className="text-[17px] leading-[1.7]" />
        <div className="p-4 rounded-2xl" style={{ background: 'var(--ec-goal)', border: '1px solid var(--ec-line-2)' }}>
          <div className="text-[12px] font-semibold ec-text-accent mb-1">해 보기</div>
          <div className="text-[15px] leading-relaxed"><Inline text={step.tryThis} /></div>
        </div>
        <label className="block">
          <span className="text-[12px] font-semibold" style={{ color: 'var(--ec-muted)' }}>입력칸 (input()에 들어갈 값, 한 줄에 하나)</span>
          <textarea value={stdin} onChange={e => setStdin(e.target.value)} rows={3} className="ec-input ec-mono mt-2 py-3" style={{ height: 'auto' }} />
        </label>
      </section>
      <section className="flex-1 min-w-0 flex flex-col gap-4">
        <div className="flex-1 min-h-0 flex gap-4">
          <div className="flex-1 min-w-0 flex flex-col"><EditorCard code={code} setCode={setCode} onRun={run} size={codeSize} /></div>
          {turtle && <TurtleBox boxRef={turtleRef} run={(el, n) => runPython(code, stdin, el, n)} />}
        </div>
        <div className={`ec-panel-2 p-5 ${turtle ? 'h-[120px]' : 'h-[200px]'} overflow-auto ec-scroll`}>
          <div className="text-[13px] font-semibold mb-3" style={{ color: 'var(--ec-muted)' }}>실행 결과</div>
          <Output out={out} running={running} />
        </div>
        <div className="flex justify-end gap-3"><button className="ec-btn ec-btn-primary" onClick={run} disabled={running}><Play size={16} /> 실행 (Ctrl+Enter)</button></div>
      </section>
    </div>
  )
}

function EditorCard({ code, setCode, onRun, size, setSize, focus, setFocus, onReset, onPaste }: { code: string; setCode: (v: string) => void; onRun: () => void; size: number; setSize?: (n: number) => void; focus?: boolean; setFocus?: (b: boolean) => void; onReset?: () => void; onPaste?: () => void }) {
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden rounded-[20px]" style={{ background: 'var(--ec-editor)', border: '1px solid var(--ec-line)', boxShadow: 'var(--ec-shadow)' }}>
      <div className="h-12 shrink-0 flex items-center justify-between px-4 border-b" style={{ borderColor: 'var(--ec-line)' }}>
        <div className="flex items-center gap-3">
          <span className="flex gap-1.5" aria-hidden><i className="w-2.5 h-2.5 rounded-full bg-[#FF6B6B]" /><i className="w-2.5 h-2.5 rounded-full bg-[#FFC857]" /><i className="w-2.5 h-2.5 rounded-full bg-[#5BD99A]" /></span>
          <span className="ec-mono text-[13px] px-3 py-1 rounded-lg" style={{ background: 'color-mix(in srgb, var(--ec-ink) 6%, transparent)' }}>main.py</span>
          <span className="text-[12px] flex items-center gap-1.5" style={{ color: 'var(--ec-good)' }}><i className="w-1.5 h-1.5 rounded-full" style={{ background: 'var(--ec-good)' }} />자동 저장</span>
        </div>
        <div className="flex items-center gap-1.5">
          {setSize && <><button aria-label="글자 작게" className="w-9 h-8 rounded-lg ec-btn-ghost flex items-center justify-center" onClick={() => setSize(Math.max(14, size - 1))}><Minus size={14} /></button>
            <span className="ec-mono text-[12px] w-8 text-center" style={{ color: 'var(--ec-muted)' }}>{size}</span>
            <button aria-label="글자 크게" className="w-9 h-8 rounded-lg ec-btn-ghost flex items-center justify-center" onClick={() => setSize(Math.min(22, size + 1))}><Plus size={14} /></button></>}
          {onReset && <button aria-label="처음 코드로" className="h-8 px-3 rounded-lg ec-btn-ghost text-[12px] flex items-center gap-1" onClick={onReset}><RotateCcw size={13} /> 초기화</button>}
          {setFocus && <button className="h-8 px-3 rounded-lg ec-btn-ghost text-[12px] flex items-center gap-1" onClick={() => setFocus(!focus)}><Maximize2 size={13} /> {focus ? '집중 끄기' : '집중 모드'}</button>}
        </div>
      </div>
      <div className="flex-1 min-h-0"><CodeEditor value={code} onChange={setCode} onRun={onRun} size={size} onPaste={onPaste} /></div>
    </div>
  )
}

function shuffle<T>(a: T[], seed: number) { const r = [...a]; let x = seed; for (let i = r.length - 1; i > 0; i--) { x = (x * 9301 + 49297) % 233280; const j = Math.floor((x / 233280) * (i + 1)); [r[i], r[j]] = [r[j], r[i]] } return r }
function ParsonsView({ step, ctx, done, onDone }: SVProps & { step: ParsonsStep }) {
  const all = useMemo(() => shuffle([...step.lines, ...(step.distractors ?? [])], step.id.length * 7 + 3), [step])
  const [ans, setAns] = useState<string[]>(done ? step.lines : [])
  const [show, setShow] = useState<null | boolean>(done ? true : null)
  const [tries, setTries] = useState(0)
  const pool = all.filter(l => !ans.includes(l))
  const check = () => {
    const ok = ans.length === step.lines.length && ans.every((l, i) => l === step.lines[i])
    setShow(ok); setTries(tries + 1)
    saveStep(ctx, step.id, { attempts: tries + 1, ...(ok ? { done: true, correct: true } : {}) })
    if (ok) onDone(award(ctx.studentId, key(ctx, step.id), REWARD.parsons.xp, REWARD.parsons.coin))
  }
  const Line = ({ l, onClick, n }: { l: string; onClick: () => void; n?: number }) => (
    <motion.button layout onClick={onClick} className="w-full text-left flex items-center gap-3 px-4 py-3 rounded-xl ec-mono text-[15px]" style={{ background: 'var(--ec-editor)', border: '1px solid var(--ec-line)' }}>
      {n !== undefined && <span className="text-[12px] w-5" style={{ color: 'var(--ec-faint)' }}>{n}</span>}
      <span dangerouslySetInnerHTML={{ __html: l.replace(/&/g, '&amp;').replace(/</g, '&lt;') }} />
    </motion.button>
  )
  return (
    <Center w={1040}>
      <Kicker step={step} />
      <div className="ec-panel p-9">
        <h2 className="text-[24px] font-bold leading-snug"><Inline text={step.goal} /></h2>
        <p className="text-[14px] mt-2" style={{ color: 'var(--ec-muted)' }}>왼쪽 조각을 누르면 오른쪽 코드에 차례로 들어가요. 오른쪽 줄을 누르면 다시 빠져요. 쓰지 않는 조각도 섞여 있어요.</p>
        <div className="grid grid-cols-2 gap-5 mt-6">
          <div className="p-4 rounded-2xl min-h-[220px] flex flex-col gap-2" style={{ background: 'color-mix(in srgb, var(--ec-ink) 4%, transparent)' }}>
            <div className="text-[12px] font-semibold mb-1" style={{ color: 'var(--ec-muted)' }}>코드 조각</div>
            {pool.map(l => <Line key={l} l={l} onClick={() => { setAns([...ans, l]); setShow(null) }} />)}
          </div>
          <div className="p-4 rounded-2xl min-h-[220px] flex flex-col gap-2" style={{ border: '1.5px dashed var(--ec-line-2)' }}>
            <div className="text-[12px] font-semibold mb-1 ec-text-accent">내 코드</div>
            {ans.map((l, i) => <Line key={l} l={l} n={i + 1} onClick={() => { if (show) return; setAns(ans.filter(x => x !== l)); setShow(null) }} />)}
          </div>
        </div>
        {show !== null && <Explain ok={show}>{show ? step.explain : '순서나 조각을 다시 살펴보세요. 입력을 먼저 받아야 출력할 수 있어요.'}</Explain>}
        {!show && <div className="flex justify-end mt-6"><button className="ec-btn ec-btn-primary" disabled={!ans.length} onClick={check}>확인하기</button></div>}
      </div>
    </Center>
  )
}

function CodeTask({ step, ctx, done, onDone, codeSize, setCodeSize, focus, setFocus }: SVProps & { step: CodeStep }) {
  const s = useStore()
  const saved = getProgress(s, ctx.studentId, ctx.lessonId)?.steps[step.id]
  const [code, setCode] = useState(saved?.code ?? step.starter)
  const [hints, setHints] = useState(saved?.hints ?? 0)
  const [tab, setTab] = useState<'tests' | 'run'>('tests')
  const [out, setOut] = useState<RunOut | null>(null)
  const [results, setResults] = useState<TestResult[] | null>(null)
  const [running, setRunning] = useState(false)
  const [showProblem, setShowProblem] = useState(true)
  const [attempts, setAttempts] = useState(saved?.attempts ?? 0)
  useEffect(() => { const t = setTimeout(() => saveStep(ctx, step.id, { code }), 800); return () => clearTimeout(t) }, [code]) // eslint-disable-line react-hooks/exhaustive-deps
  // 실행 버튼: 예시 입력(없으면 첫 공개 테스트 입력)을 넣어 두고, 학생이 실행 결과 탭에서 바꿀 수 있어요
  const [stdin, setStdin] = useState(() => step.examples[0]?.input ?? step.tests.find(t => !t.hidden)?.input ?? '')
  const needsInput = /\binput\s*\(/.test(code)
  const turtleRef = useRef<HTMLDivElement>(null)
  const turtle = !!step.target || usesTurtle(code) || usesTurtle(step.starter)
  const run = async () => { setRunning(true); setTab('run'); setOut(await runPython(code, stdin, turtle ? turtleRef.current : null)); setRunning(false) }
  const submit = async () => {
    setRunning(true); setTab('tests')
    const res = await runTests(code, step.tests); setResults(res); setRunning(false)
    const ok = res.every(r => r.pass); const n = attempts + 1; setAttempts(n)
    saveStep(ctx, step.id, { attempts: n, code, hints, ...(ok ? { done: true, correct: true } : {}) })
    if (ok && !done) {
      const base = step.bonus ? REWARD.bonus : REWARD[step.kind]
      const noHint = (step.kind === 'mission' || !!step.bonus) && hints === 0
      const xp = base.xp + (noHint ? REWARD.noHint.xp : 0), coin = base.coin + (noHint ? REWARD.noHint.coin : 0)
      // 보너스 문제는 하루 코인 상한과 따로 받아요 (본 수업을 다 해도 보너스 코인은 꼭 받게)
      const g = award(ctx.studentId, key(ctx, step.id), xp, coin, !!step.bonus)
      onDone(g && { ...g, label: step.bonus ? (noHint ? '⭐ 보너스 성공! 힌트 없이 해냈어요' : '⭐ 보너스 성공!') : noHint ? '미션 성공! 힌트 없이 해냈어요' : '미션 성공!' })
    }
  }
  const openHint = () => { const h = Math.min(3, hints + 1); setHints(h); saveStep(ctx, step.id, { hints: h }) }
  const passed = results?.filter(r => r.pass).length ?? 0
  const speak = () => { try { const u = new SpeechSynthesisUtterance(`${plain(step.story)} 목표. ${plain(step.goal)}`); u.lang = 'ko-KR'; speechSynthesis.cancel(); speechSynthesis.speak(u) } catch { /* 지원 안 함 */ } }
  return (
    <div className="flex-1 flex gap-5 min-h-0">
      {showProblem && !focus && (
        <section className="ec-panel p-7 w-[37%] min-w-[360px] flex flex-col gap-4 overflow-auto ec-scroll" aria-label="문제">
          <div className="flex items-center justify-between">
            <Kicker step={step} />
            <div className="flex gap-2">
              <button onClick={speak} className="h-8 px-3 rounded-full ec-btn-ghost text-[12px] flex items-center gap-1.5"><Volume2 size={14} /> 읽어주기</button>
              <button onClick={() => setShowProblem(false)} aria-label="문제 접기" className="w-8 h-8 rounded-full ec-btn-ghost flex items-center justify-center"><X size={14} /></button>
            </div>
          </div>
          <h1 className="text-[26px] font-bold leading-tight -mt-2">{step.title.replace(/^미션:\s*/, '')}</h1>
          {step.kind === 'bug' && step.bugs && <span className="ec-chip self-start" style={{ background: 'color-mix(in srgb, var(--ec-bad) 14%, transparent)', color: 'var(--ec-bad)' }}>버그 {step.bugs}개 숨어 있어요</span>}
          <Rich text={step.story} className="text-[16px] leading-[1.7]" />
          <div className="p-4 rounded-2xl" style={{ background: 'linear-gradient(135deg, color-mix(in srgb, var(--ec-a) 16%, transparent), color-mix(in srgb, var(--ec-b) 10%, transparent))', border: '1px solid var(--ec-line-2)' }}>
            <div className="text-[12px] font-semibold ec-text-accent mb-1.5">목표</div>
            <Rich text={step.goal} className="text-[17px] font-semibold leading-snug" />
          </div>
          {step.target && <div className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--ec-line-2)' }}>
            <div className="px-4 pt-3 text-[12px] font-semibold" style={{ color: 'var(--ec-good)' }}>🎯 이렇게 그려야 해요</div>
            <img src={step.target} alt="목표 그림" className="w-full max-w-[300px] mx-auto block p-3" />
          </div>}
          {(step.examples.length ? step.examples : step.tests.filter(t => !t.hidden).slice(0, 1)).filter(ex => !step.target || ex.input || textOnly(ex.output).trim()).map((ex, i) => (
            <div key={i} className="rounded-2xl overflow-hidden" style={{ border: '1px solid var(--ec-line-2)' }}>
              {ex.input && <div className="px-4 py-3" style={{ background: 'color-mix(in srgb, var(--ec-ink) 4%, transparent)' }}>
                <div className="text-[12px] font-semibold mb-1.5" style={{ color: 'var(--ec-muted)' }}>⌨️ 이렇게 입력하면</div>
                <div className="ec-mono text-[15px] whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--tk-n)' }}>{ex.input}</div>
              </div>}
              {textOnly(ex.output).trim() && <div className="px-4 py-3" style={{ background: 'color-mix(in srgb, var(--ec-good) 8%, transparent)' }}>
                <div className="text-[12px] font-semibold mb-1.5" style={{ color: 'var(--ec-good)' }}>🖥️ 정확히 이렇게 출력돼야 해요</div>
                <div className="ec-mono text-[15px] whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--ec-ink)' }}>{textOnly(ex.output)}</div>
              </div>}
            </div>
          ))}
          {step.conditions.length > 0 && <div>
            <div className="text-[12px] font-semibold mb-2" style={{ color: 'var(--ec-muted)' }}>조건</div>
            {step.conditions.map(c => <div key={c} className="flex items-center gap-2.5 text-[15px] mb-1.5"><span className={done ? 'ec-grad' : ''} style={{ width: 20, height: 20, borderRadius: 6, border: done ? 0 : '1.5px solid var(--ec-line-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ec-on-accent)' }}>{done && <Check size={13} />}</span><Inline text={c} /></div>)}
          </div>}
          <div className="mt-auto flex flex-col gap-2">
            <div className="text-[12px] font-semibold" style={{ color: 'var(--ec-muted)' }}>힌트 (정답 코드는 알려주지 않아요)</div>
            {step.hints.map((h, i) => i < hints
              ? <motion.div key={i} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="p-3 rounded-xl text-[14px] leading-relaxed whitespace-pre-wrap" style={{ background: 'var(--ec-goal)', border: '1px solid var(--ec-line-2)' }}><b className="ec-text-accent">힌트 {i + 1}</b> · <Inline text={h} /></motion.div>
              : <button key={i} disabled={i > hints} onClick={openHint} className="h-11 px-4 rounded-xl text-[14px] flex items-center justify-between" style={{ border: `1px ${i === hints ? 'solid' : 'dashed'} var(--ec-line)`, color: i === hints ? 'var(--ec-ink)' : 'var(--ec-faint)' }}>
                  <span className="flex items-center gap-2"><Lightbulb size={15} /> 힌트 {i + 1} · {['어떤 방향으로 생각할까?', '필요한 문법', '비슷한 예시'][i]}</span>
                  <span className={i === hints ? 'ec-text-accent' : ''}>{i === hints ? '열기' : `힌트 ${i} 다음`}</span>
                </button>)}
          </div>
        </section>
      )}
      <section className="flex-1 min-w-0 flex flex-col gap-4" aria-label="코드 작업 공간">
        {(!showProblem || focus) && <div className="ec-panel-2 px-5 py-3 flex items-center justify-between"><span className="text-[15px]"><b className="ec-text-accent mr-2">목표</b><Inline text={plain(step.goal).split('\n')[0]} /></span>{!focus && <button className="text-[13px] ec-text-accent" onClick={() => setShowProblem(true)}>문제 펼치기</button>}</div>}
        <div className="flex-1 min-h-0 flex gap-4">
          <div className="flex-1 min-w-0 flex flex-col"><EditorCard code={code} setCode={setCode} onRun={run} size={codeSize} setSize={setCodeSize} focus={focus} setFocus={setFocus} onReset={() => setCode(step.starter)} onPaste={() => saveStep(ctx, step.id, { pasted: true })} /></div>
          {turtle && <TurtleBox boxRef={turtleRef} size={focus ? 400 : 340} label="🐢 내 그림 (▶ 실행)" run={(el, n) => runPython(code, stdin, el, n)} />}
        </div>
        <div className="h-[210px] shrink-0 flex gap-4">
          <div className="flex-1 min-w-0 ec-panel-2 flex flex-col overflow-hidden">
            <div className="h-11 flex items-center gap-5 px-5 border-b text-[13px]" style={{ borderColor: 'var(--ec-line)' }}>
              {(['tests', 'run'] as const).map(t => <button key={t} onClick={() => setTab(t)} className="h-full font-semibold" style={{ color: tab === t ? 'var(--ec-ink)' : 'var(--ec-faint)', boxShadow: tab === t ? 'inset 0 -2px 0 var(--ec-a)' : undefined }}>{t === 'tests' ? '테스트 결과' : '실행 결과'}</button>)}
              {results && tab === 'tests' && <span className="ml-auto ec-chip" style={{ background: passed === results.length ? 'color-mix(in srgb, var(--ec-good) 14%, transparent)' : 'color-mix(in srgb, var(--ec-bad) 12%, transparent)', color: passed === results.length ? 'var(--ec-good)' : 'var(--ec-bad)' }}>{passed} / {results.length} 통과</span>}
            </div>
            <div className="flex-1 overflow-auto ec-scroll px-5 py-3">
              {tab === 'run' ? <>
                {needsInput && <label className="flex items-start gap-3 mb-3 text-[13px]"><span className="pt-2 shrink-0 font-semibold" style={{ color: 'var(--ec-muted)' }}>입력값</span>
                  <textarea value={stdin} onChange={e => setStdin(e.target.value)} rows={Math.min(3, Math.max(1, stdin.split('\n').length))} placeholder="한 줄에 하나씩 넣어요" className="ec-input ec-mono flex-1 py-2 text-[14px]" style={{ height: 'auto' }} /></label>}
                <Output out={out} running={running} />
              </> : running ? <span style={{ color: 'var(--ec-muted)' }}>채점 중…</span> : !results ? <span className="text-[14px]" style={{ color: 'var(--ec-faint)' }}>제출하면 테스트 {step.tests.length}개로 채점해요 (숨은 테스트 {step.tests.filter(t => t.hidden).length}개 포함)</span> : (
                <div className="flex flex-col gap-2.5">
                  {results.map((r, i) => (
                    <div key={i} className="text-[14px]">
                      <div className="flex items-center gap-3">
                        <b style={{ color: r.pass ? 'var(--ec-good)' : 'var(--ec-bad)' }}>{r.pass ? '✓' : '✗'}</b>
                        <span style={{ color: 'var(--ec-muted)', width: 84 }}>{r.hidden ? '숨은 테스트' : `테스트 ${i + 1}`}</span>
                        {!r.hidden && <span className="ec-mono truncate" style={{ color: 'var(--tk-n)' }}>{r.input.replace(/\n/g, ' ⏎ ') || '(입력 없음)'}</span>}
                      </div>
                      {!r.pass && !r.hidden && r.drawing && r.expected === r.actual && r.error && <div className="mt-1.5 ml-7 text-[13px]" style={{ color: 'var(--ec-bad)' }}>{r.error}</div>}
                      {!r.pass && !r.hidden && !(r.drawing && r.expected === r.actual) && (
                        <div className="grid grid-cols-2 gap-3 mt-2 ml-7">
                          <div className="p-2.5 rounded-lg ec-mono text-[13px] whitespace-pre-wrap" style={{ background: 'color-mix(in srgb, var(--ec-good) 8%, transparent)' }}><div className="font-sans text-[11px] mb-1" style={{ color: 'var(--ec-muted)' }}>나와야 하는 결과</div>{r.expected}</div>
                          <div className="p-2.5 rounded-lg ec-mono text-[13px] whitespace-pre-wrap" style={{ background: 'color-mix(in srgb, var(--ec-bad) 8%, transparent)' }}><div className="font-sans text-[11px] mb-1" style={{ color: 'var(--ec-muted)' }}>내 결과</div>{r.error ?? (r.actual || '(출력 없음)')}</div>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
          <div className="w-[200px] flex flex-col gap-3">
            <button className="ec-btn ec-btn-ghost w-full" onClick={run} disabled={running}><Play size={16} /> 실행</button>
            <button className="ec-btn ec-btn-primary w-full flex-1" onClick={submit} disabled={running}>{done ? '다시 제출' : '제출하기'}</button>
            <div className="text-[12px] text-center" style={{ color: 'var(--ec-faint)' }}>Ctrl + Enter 실행 · 시도 {attempts}회</div>
          </div>
        </div>
      </section>
    </div>
  )
}

function WrapView({ step, ctx, done, onDone, onCert, lessonCourse }: SVProps & { step: WrapStep }) {
  const prog = getProgress(useStore.getState(), ctx.studentId, ctx.lessonId)
  const [ev, setEv] = useState<'easy' | 'ok' | 'hard' | undefined>(prog?.selfEval)
  const finish = () => {
    if (!ev) return
    saveStep(ctx, step.id, { done: true })
    finishLesson(ctx.studentId, ctx.lessonId, ev)
    const g = done ? null : award(ctx.studentId, key(ctx, step.id), REWARD.wrap.xp, REWARD.wrap.coin)
    onDone(g && { ...g, label: '차시 완주! 리포트가 선생님께 전달됐어요' })
    const r = checkCourse(ctx.studentId, lessonCourse.course)
    if (r.cert) setTimeout(() => onCert(r.cert!.no), 900)
  }
  return (
    <Center>
      <Kicker step={step} />
      <div className="ec-panel p-10">
        <h2 className="text-[30px] font-bold mb-6">오늘 배운 것</h2>
        <div className="flex flex-col gap-3">
          {step.points.map((p, i) => <motion.div key={i} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08, ease }} className="flex gap-4 p-4 rounded-2xl" style={{ background: 'color-mix(in srgb, var(--ec-ink) 4%, transparent)' }}><span className="ec-grad w-7 h-7 rounded-lg shrink-0 flex items-center justify-center text-[13px] font-bold" style={{ color: 'var(--ec-on-accent)' }}>{i + 1}</span><span className="text-[17px] leading-relaxed"><Inline text={p} /></span></motion.div>)}
        </div>
        <div className="mt-8">
          <div className="text-[15px] font-semibold mb-3">오늘 수업은 어땠어요?</div>
          <div className="grid grid-cols-3 gap-3">
            {([['easy', '쉬웠어요'], ['ok', '적당했어요'], ['hard', '어려웠어요']] as const).map(([v, l]) => <button key={v} onClick={() => setEv(v)} className={ev === v ? 'ec-btn ec-btn-primary' : 'ec-btn ec-btn-ghost'}>{l}</button>)}
          </div>
        </div>
        <div className="flex justify-end mt-8"><button className="ec-btn ec-btn-primary" disabled={!ev} onClick={finish}>{done ? '저장하기' : '차시 완주하기'} <Check size={16} /></button></div>
      </div>
    </Center>
  )
}

function ScratchView({ step, ctx, done, onDone }: SVProps & { step: ScratchStep }) {
  const s = useStore()
  const rec = getProgress(s, ctx.studentId, ctx.lessonId)?.steps[step.id]
  const [checks, setChecks] = useState<number[]>(rec?.checks ?? [])
  const [file, setFile] = useState(rec?.file)
  const src = `https://turbowarp.org/editor${step.starterUrl ? `?project_url=${encodeURIComponent(step.starterUrl)}` : ''}`
  const ready = !!file && checks.length === step.checklist.length
  const toggle = (i: number) => { const c = checks.includes(i) ? checks.filter(x => x !== i) : [...checks, i]; setChecks(c); saveStep(ctx, step.id, { checks: c }) }
  const submit = () => {
    saveStep(ctx, step.id, { done: true, correct: true, checks, file, attempts: (rec?.attempts ?? 0) + 1 })
    if (!done) onDone(award(ctx.studentId, key(ctx, step.id), REWARD.scratch.xp, REWARD.scratch.coin) && { xp: REWARD.scratch.xp, coin: REWARD.scratch.coin, label: '작품 제출 완료!' })
  }
  return (
    <div className="flex-1 flex gap-5 min-h-0">
      <section className="ec-panel p-7 w-[30%] min-w-[320px] flex flex-col gap-4 overflow-auto ec-scroll [&>*]:shrink-0">
        <Kicker step={step} />
        <h1 className="text-[24px] font-bold leading-tight -mt-2">{step.title}</h1>
        <Rich text={step.story} className="text-[16px] leading-[1.7]" />
        <div className="p-4 rounded-2xl" style={{ background: 'var(--ec-goal)', border: '1px solid var(--ec-line-2)' }}><div className="text-[12px] font-semibold ec-text-accent mb-1">목표</div><Rich text={step.goal} className="text-[16px] font-semibold" /></div>
        <div>
          <div className="text-[12px] font-semibold mb-2" style={{ color: 'var(--ec-muted)' }}>스스로 확인해요</div>
          {step.checklist.map((c, i) => <button key={i} onClick={() => toggle(i)} className="w-full flex items-center gap-2.5 text-left text-[15px] mb-2"><span className={checks.includes(i) ? 'ec-grad' : ''} style={{ width: 22, height: 22, borderRadius: 6, border: checks.includes(i) ? 0 : '1.5px solid var(--ec-line-2)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ec-on-accent)', flexShrink: 0 }}>{checks.includes(i) && <Check size={14} />}</span>{c}</button>)}
        </div>
        <div className="p-4 rounded-2xl text-[14px] leading-relaxed" style={{ background: 'color-mix(in srgb, var(--ec-ink) 4%, transparent)' }}>
          <b>저장하고 제출하는 법</b><br />편집기 위쪽 <b>File(파일) → Save to your computer(컴퓨터에 저장하기)</b>를 누르면 .sb3 파일이 내 컴퓨터에 저장돼요. 그 파일을 아래에서 골라 제출해요. 저장한 파일은 집에서도 스크래치로 열 수 있어요.
        </div>
        <label className="ec-btn ec-btn-ghost cursor-pointer">{file ? `${file.name} (${Math.round(file.size / 1024)}KB)` : '.sb3 파일 고르기'}
          <input type="file" accept=".sb3" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) { const v = { name: f.name, size: f.size }; setFile(v); saveStep(ctx, step.id, { file: v }) } }} /></label>
        <button className="ec-btn ec-btn-primary" disabled={!ready} onClick={submit}>{done ? '다시 제출' : '작품 제출하기'}</button>
        {!ready && <div className="text-[12px] text-center" style={{ color: 'var(--ec-faint)' }}>확인 항목을 모두 체크하고 파일을 고르면 제출할 수 있어요</div>}
      </section>
      <section className="flex-1 min-w-0 flex flex-col gap-3">
        <iframe title="스크래치 편집기" src={src} className="flex-1 w-full rounded-[20px]" style={{ border: '1px solid var(--ec-line)', background: '#fff' }} allow="microphone; camera; fullscreen" />
        <div className="flex justify-between text-[12px]" style={{ color: 'var(--ec-faint)' }}><span>스크래치 호환 편집기(TurboWarp)를 사용해요</span><a href={src} target="_blank" rel="noreferrer" className="ec-text-accent">새 창에서 크게 열기</a></div>
      </section>
    </div>
  )
}

async function shrinkPhoto(f: File): Promise<string> {
  const url = URL.createObjectURL(f)
  try {
    const img = await new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url })
    const k = Math.min(1, 900 / Math.max(img.width, img.height))
    const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.72)
  } finally { URL.revokeObjectURL(url) }
}

function RobotView({ step, ctx, done, onDone }: SVProps & { step: RobotStep }) {
  const s = useStore()
  const rec = getProgress(s, ctx.studentId, ctx.lessonId)?.steps[step.id]
  const [checks, setChecks] = useState<number[]>(rec?.checks ?? [])
  const [photo, setPhoto] = useState(rec?.photo)
  const allChecked = checks.length === step.parts.length
  const ready = allChecked && (!step.photo || !!photo)
  const toggle = (i: number) => { const c = checks.includes(i) ? checks.filter(x => x !== i) : [...checks, i]; setChecks(c); saveStep(ctx, step.id, { checks: c }) }
  const submit = () => {
    saveStep(ctx, step.id, { done: true, correct: true, checks, photo, attempts: (rec?.attempts ?? 0) + 1 })
    if (!done) onDone(award(ctx.studentId, key(ctx, step.id), REWARD.robot.xp, REWARD.robot.coin) && { xp: REWARD.robot.xp, coin: REWARD.robot.coin, label: '로봇 완성!' })
  }
  return (
    <div className="flex-1 flex gap-5 min-h-0">
      {step.embedUrl && <section className="flex-1 min-w-0"><iframe title="조립 설명" src={step.embedUrl} className="w-full h-full rounded-[20px]" style={{ border: '1px solid var(--ec-line)' }} allowFullScreen /></section>}
      <section className={`ec-panel p-7 flex flex-col gap-4 overflow-auto ec-scroll [&>*]:shrink-0 ${step.embedUrl ? 'w-[34%] min-w-[340px]' : 'flex-1 max-w-[900px] mx-auto'}`}>
        <Kicker step={step} />
        <h1 className="text-[24px] font-bold leading-tight -mt-2">{step.title}</h1>
        <div className="p-4 rounded-2xl" style={{ background: 'var(--ec-goal)', border: '1px solid var(--ec-line-2)' }}><div className="text-[12px] font-semibold ec-text-accent mb-1">목표</div><Rich text={step.goal} className="text-[16px] font-semibold" /></div>
        <div className="flex flex-col gap-2">
          {step.parts.map((pt, i) => (
            <button key={i} onClick={() => toggle(i)} className="flex items-start gap-3 p-4 rounded-2xl text-left" style={{ border: `1px solid ${checks.includes(i) ? 'var(--ec-line-2)' : 'var(--ec-line)'}`, background: checks.includes(i) ? 'var(--ec-goal)' : 'transparent' }}>
              <span className={checks.includes(i) ? 'ec-grad' : ''} style={{ width: 28, height: 28, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: checks.includes(i) ? 0 : '1.5px solid var(--ec-line-2)', color: 'var(--ec-on-accent)', fontWeight: 700, fontSize: 13 }}>{checks.includes(i) ? <Check size={15} /> : <span style={{ color: 'var(--ec-sub)' }}>{i + 1}</span>}</span>
              <span><span className="block text-[16px] font-semibold">{pt.title}</span><span className="block text-[14px] mt-0.5 leading-relaxed" style={{ color: 'var(--ec-muted)' }}>{pt.body}</span></span>
            </button>
          ))}
        </div>
        <div className="text-[13px]" style={{ color: 'var(--ec-muted)' }}>조립 {checks.length} / {step.parts.length} 단계 완료</div>
        <Bar pct={checks.length / Math.max(1, step.parts.length)} />
        {step.photo && (
          <label className="flex flex-col items-center justify-center gap-2 p-4 rounded-2xl cursor-pointer text-[14px]" style={{ border: '1.5px dashed var(--ec-line-2)', minHeight: 120 }}>
            {photo ? <img src={photo} alt="완성한 로봇 사진" className="max-h-[220px] rounded-xl" /> : <><span className="font-semibold">완성한 로봇 사진 올리기</span><span style={{ color: 'var(--ec-muted)' }}>태블릿 카메라로 찍거나 사진을 골라요</span></>}
            <input type="file" accept="image/*" capture="environment" className="hidden" onChange={async e => { const f = e.target.files?.[0]; if (f) { const d = await shrinkPhoto(f); setPhoto(d); saveStep(ctx, step.id, { photo: d }) } }} />
          </label>
        )}
        <button className="ec-btn ec-btn-primary" disabled={!ready} onClick={submit}>{done ? '다시 제출' : '완성! 제출하기'}</button>
      </section>
    </div>
  )
}
