// AI 수업 초안: 서버 함수(lms-learn-generate)로 Gemini 초안을 받고, 파이썬은 직접 돌려 보며 검사·보정
import { cloud } from '../lib/cloud'
import { runPython, runTests } from './python'
import type { Course, Lesson, Step, StepKey, Subject } from './types'

export const AI_FN = 'lms-learn-generate'
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 8)}`

type Invoke = (body: Record<string, unknown>) => Promise<Record<string, unknown>>
/** 테스트용으로 바꿔 끼울 수 있게 (window.__EDUCODE_AI) */
const invoke: Invoke = async (body) => {
  const mock = (globalThis as { __EDUCODE_AI?: Invoke }).__EDUCODE_AI
  if (mock) return mock(body)
  if (!cloud) throw new Error('AI 초안은 서버(Supabase)에 연결된 LMS에서 쓸 수 있어요')
  const { data, error } = await cloud.functions.invoke(AI_FN, { body })
  if (error) {
    const msg = String((error as { message?: string }).message ?? error)
    if (/not found|404|Failed to send/i.test(msg)) throw new Error('AI 수업 만들기 서버가 아직 없어요. 아래 안내대로 한 번만 설치해 주세요.')
    throw new Error(msg)
  }
  const d = data as { ok?: boolean; message?: string }
  if (!d?.ok) throw new Error(d?.message ?? 'AI 서버 오류')
  return data as Record<string, unknown>
}

export async function aiPing() { return invoke({ ping: true }) as Promise<{ ok: boolean; key?: boolean; model?: string; version?: number }> }

export interface WeekPlan { week: number; title: string; summary: string; topic: string; notes?: string; pptUrl?: string }
export async function aiOutline(c: { title: string; subject: Subject; level: string }, weeks: number, notes: string): Promise<WeekPlan[]> {
  const r = await invoke({ mode: 'outline', course: c, weeks, notes }) as { weeks: WeekPlan[] }
  return r.weeks.map((w, i) => ({ week: i + 1, title: w.title ?? '', summary: w.summary ?? '', topic: w.topic ?? '' }))
}

// ── Gemini 답 → EduCode 활동 ──────────────────
type Raw = Record<string, unknown> & { kind: string }
const str = (v: unknown) => (typeof v === 'string' ? v : '')
const strs = (v: unknown) => (Array.isArray(v) ? v.map(str) : [])
const STAGE: Record<string, Step['stage']> = { slide: 'concept', quiz: 'concept', predict: 'predict', run: 'run', bug: 'investigate', parsons: 'investigate', modify: 'modify', mission: 'make', scratch: 'make', robot: 'make', wrap: 'wrap' }

export function toSteps(rawSteps: Raw[]): { steps: Step[]; solutions: Record<string, string> } {
  const steps: Step[] = [], solutions: Record<string, string> = {}
  for (const r of rawSteps) {
    const base = { id: rid('st'), title: str(r.title) || '활동', stage: STAGE[r.kind] ?? 'concept' }
    const opts = () => { const o = strs(r.options).slice(0, 4); while (o.length < 4) o.push(''); return o }
    const ans = () => Math.min(3, Math.max(0, Number(r.answer) || 0))
    switch (r.kind) {
      case 'slide': steps.push({ ...base, kind: 'slide', cards: (Array.isArray(r.cards) ? r.cards : []).map((c: Record<string, unknown>) => ({ head: str(c.head), body: str(c.body), ...(str(c.code) ? { code: str(c.code) } : {}) })) }); break
      case 'quiz': steps.push({ ...base, kind: 'quiz', question: str(r.question), ...(str(r.code) ? { code: str(r.code) } : {}), options: opts(), answer: ans(), explain: str(r.explain) }); break
      case 'predict': steps.push({ ...base, kind: 'predict', code: str(r.code), ...(str(r.stdin) ? { stdin: str(r.stdin) } : {}), question: str(r.question) || '이 코드를 실행하면 어떻게 나올까요?', options: opts(), answer: ans(), explain: str(r.explain) }); break
      case 'run': steps.push({ ...base, kind: 'run', code: str(r.code), stdin: str(r.stdin), prompt: str(r.prompt), tryThis: str(r.tryThis) }); break
      case 'parsons': steps.push({ ...base, kind: 'parsons', goal: str(r.goal), lines: strs(r.lines).filter(l => l.trim()), distractors: strs(r.distractors).filter(l => l.trim()), explain: str(r.explain) }); break
      case 'bug': case 'modify': case 'mission': {
        const h = strs(r.hints); while (h.length < 3) h.push('')
        const st: Step = {
          ...base, kind: r.kind, story: str(r.story), goal: str(r.goal), starter: str(r.starter),
          examples: (Array.isArray(r.examples) ? r.examples : []).map((e: Record<string, unknown>) => ({ input: str(e.input), output: str(e.output) })),
          conditions: strs(r.conditions).filter(Boolean),
          tests: (Array.isArray(r.tests) ? r.tests : []).map((t: Record<string, unknown>) => ({ input: str(t.input), output: str(t.output), ...(t.hidden ? { hidden: true } : {}) })),
          hints: [h[0], h[1], h[2]], ...(r.kind === 'bug' ? { bugs: Number(r.bugs) || 1 } : {}),
        }
        if (str(r.solution)) solutions[st.id] = str(r.solution)
        steps.push(st); break
      }
      case 'scratch': steps.push({ ...base, kind: 'scratch', story: str(r.story), goal: str(r.goal), checklist: strs(r.checklist).filter(Boolean) }); break
      case 'robot': steps.push({ ...base, kind: 'robot', goal: str(r.goal), parts: (Array.isArray(r.parts) ? r.parts : []).map((p: Record<string, unknown>) => ({ title: str(p.title), body: str(p.body) })), photo: true }); break
      case 'wrap': steps.push({ ...base, kind: 'wrap', points: strs(r.points).filter(Boolean) }); break
    }
  }
  return { steps, solutions }
}

const norm = (s: string) => s.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '')

/** 파이썬 초안 검사: 정답 코드로 테스트 출력을 다시 계산하고, 예측 정답을 실제 출력과 맞춤 */
export async function verifyPython(steps: Step[], solutions: Record<string, string>): Promise<{ steps: Step[]; issues: { stepId: string; msg: string }[] }> {
  const issues: { stepId: string; msg: string }[] = []
  const out: Step[] = []
  for (const st of steps) {
    if (st.kind === 'predict') {
      const r = await runPython(st.code, st.stdin ?? '')
      if (!r.ok) { issues.push({ stepId: st.id, msg: `예측 코드가 실행되지 않아요: ${r.error ?? ''}` }); out.push(st); continue }
      const i = st.options.findIndex(o => norm(o) === norm(r.output))
      if (i >= 0) out.push({ ...st, answer: i })
      else { const opts = [...st.options]; opts[st.answer] = norm(r.output); out.push({ ...st, options: opts }); issues.push({ stepId: st.id, msg: '정답 보기를 실제 실행 결과로 고쳤어요. 오답 보기가 자연스러운지 확인해 주세요.' }) }
      continue
    }
    if (st.kind === 'run') {
      const r = await runPython(st.code, st.stdin)
      if (!r.ok) issues.push({ stepId: st.id, msg: `실행 코드에 오류가 있어요: ${r.error ?? ''}` })
      out.push(st); continue
    }
    if (st.kind === 'bug' || st.kind === 'modify' || st.kind === 'mission') {
      const sol = solutions[st.id]
      if (!sol) { issues.push({ stepId: st.id, msg: '정답 코드가 없어 채점 테스트를 검사하지 못했어요.' }); out.push(st); continue }
      const tests = []
      let bad = false
      for (const t of st.tests) {
        const r = await runPython(sol, t.input)
        if (!r.ok) { bad = true; issues.push({ stepId: st.id, msg: `정답 코드가 입력 "${t.input}"에서 오류가 나요: ${r.error ?? ''}` }); tests.push(t) }
        else tests.push({ ...t, output: norm(r.output) })
      }
      const examples = []
      for (const e of st.examples) { const r = await runPython(sol, e.input); examples.push(r.ok ? { ...e, output: norm(r.output) } : e) }
      const next: Step = { ...st, tests, examples }
      if (!bad && st.kind === 'bug' && st.starter) {
        const res = await runTests(st.starter, tests)
        if (res.every(x => x.pass)) issues.push({ stepId: st.id, msg: '버그 코드가 이미 모든 테스트를 통과해요. 버그가 드러나는 테스트를 추가해 주세요.' })
      }
      if (!tests.length) issues.push({ stepId: st.id, msg: '채점 테스트가 없어요.' })
      out.push(next); continue
    }
    out.push(st)
  }
  return { steps: out, issues }
}

export async function aiLesson(course: { title: string; subject: Subject; level: string }, week: WeekPlan, prev: string[]): Promise<{ lesson: Lesson; issues: { stepId: string; msg: string }[]; keys: StepKey[] }> {
  const r = await invoke({ mode: 'lesson', course, week, prev }) as { lesson: { title: string; summary: string; steps: Raw[] } }
  const { steps, solutions } = toSteps(r.lesson.steps ?? [])
  const checked = course.subject === 'python' ? await verifyPython(steps, solutions) : { steps, issues: [] }
  const material: Step[] = week.pptUrl ? [{ id: rid('st'), kind: 'slide', stage: 'concept', title: '오늘의 수업', embedUrl: week.pptUrl, cards: [] }] : []
  return {
    lesson: { id: rid('ls'), week: week.week, title: week.title || r.lesson.title, summary: week.summary || r.lesson.summary, steps: [...material, ...checked.steps] },
    issues: checked.issues,
    keys: Object.entries(solutions).map(([id, code]) => ({ id, code })),
  }
}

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
  const course = { ...c, id: rid('course'), branchId, lessons: c.lessons.map(l => ({ ...l, id: rid('ls'), steps: l.steps.map(s => { const id = rid('st'); const k = old.get(s.id); if (k) keys.push({ id, code: k }); return { ...s, id } }) })) } as Course
  return { course, keys }
}
export function download(name: string, text: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}
