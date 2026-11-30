// 로보로보 LMS · EduCode 수업 초안 만들기 (Supabase Edge Function)
// 선생님이 적은 코스·주차 주제로 Gemini 가 PRIMM 수업(설명·퀴즈·예측·실행·버그·퍼즐·미션·정리) 초안을 만들어요.
// 만들어진 초안은 LMS 화면에서 파이썬으로 직접 돌려 보며 검사한 뒤, 선생님이 고쳐서 저장합니다.
// 필요한 Secret: GEMINI_API_KEY (상담 녹음 정리와 같은 키). 선택: GEMINI_LEARN_MODEL (기본 gemini-3.6-flash)
// Verify JWT 는 켜 둔 채로 두세요 — 학원 원장·선생님 계정만 호출할 수 있어요.
import { createClient } from 'npm:@supabase/supabase-js@2.110.0'

const VERSION = 1
const DEFAULT_MODEL = 'gemini-3.6-flash'
const FALLBACK_MODELS = ['gemini-3.6-flash', 'gemini-2.5-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash-lite']
const API = 'https://generativelanguage.googleapis.com'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

function explain(status: number, raw: string, model: string) {
  const m = raw.toLowerCase()
  if (status === 400 && (m.includes('api key not valid') || m.includes('api_key_invalid'))) return 'Gemini 키가 올바르지 않아요. Supabase Secrets 의 GEMINI_API_KEY 를 확인해 주세요.'
  if (status === 403) return 'Gemini 키에 권한이 없어요. AI Studio에서 새 키를 만들어 GEMINI_API_KEY 를 바꿔 주세요.'
  if (status === 404) return `Gemini 모델 '${model}' 을 찾을 수 없어요. Supabase Secrets 의 GEMINI_LEARN_MODEL 을 지우거나 고쳐 주세요.`
  if (status === 429) return 'Gemini 사용량 한도를 넘었어요. 잠시 뒤 다시 시도하거나 AI Studio에서 결제를 등록해 주세요.'
  if (status >= 500 || m.includes('overloaded') || m.includes('high demand')) return 'Gemini 서버가 잠시 바빠요. 조금 뒤 다시 시도해 주세요.'
  return `Gemini 오류 (${status}): ${raw.slice(0, 160)}`
}

async function generate(key: string, prompt: string, schema: Record<string, unknown>) {
  const first = Deno.env.get('GEMINI_LEARN_MODEL')?.trim() || DEFAULT_MODEL
  const models = [...new Set([first, ...FALLBACK_MODELS])]
  let last = { status: 0, raw: '', model: first }
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const r = await fetch(`${API}/v1beta/models/${model}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: { temperature: 0.5, responseMimeType: 'application/json', responseSchema: schema } }),
      })
      const j = await r.json().catch(() => ({}))
      if (r.ok) {
        const cand = j.candidates?.[0]
        const text: string = cand?.content?.parts?.map((p: { text?: string }) => p.text ?? '').join('') ?? ''
        if (!text) throw new Error(`Gemini 가 답을 주지 않았어요 (${cand?.finishReason ?? j.promptFeedback?.blockReason ?? '빈 응답'})`)
        try { return { model, out: JSON.parse(text) } } catch { if (attempt === 0) continue; throw new Error('Gemini 답을 읽지 못했어요. 다시 시도해 주세요.') }
      }
      last = { status: r.status, raw: j.error?.message ?? JSON.stringify(j).slice(0, 300), model }
      if (r.status === 400 || r.status === 403) throw new Error(explain(last.status, last.raw, model))
      if ((r.status === 429 || r.status >= 500) && attempt === 0) { await new Promise(res => setTimeout(res, 2500)); continue }
      break
    }
  }
  throw new Error(explain(last.status, last.raw, last.model))
}

// ── 응답 모양 ──────────────────────────────
const S = { type: 'STRING' }, I = { type: 'INTEGER' }, B = { type: 'BOOLEAN' }
const arr = (items: unknown) => ({ type: 'ARRAY', items })
const obj = (properties: Record<string, unknown>, required?: string[]) => ({ type: 'OBJECT', properties, ...(required ? { required } : {}) })
const IO = obj({ input: S, output: S }, ['input', 'output'])
const OUTLINE = obj({ weeks: arr(obj({ week: I, title: S, summary: S, topic: S }, ['week', 'title', 'summary', 'topic'])) }, ['weeks'])
const STEP = obj({
  kind: { type: 'STRING', enum: ['slide', 'quiz', 'predict', 'run', 'bug', 'parsons', 'modify', 'mission', 'scratch', 'robot', 'wrap'] },
  title: S,
  cards: arr(obj({ head: S, body: S, code: S }, ['head', 'body'])),
  question: S, code: S, options: arr(S), answer: I, explain: S,
  stdin: S, prompt: S, tryThis: S,
  goal: S, lines: arr(S), distractors: arr(S),
  story: S, starter: S, solution: S, bugs: I,
  examples: arr(IO), conditions: arr(S), tests: arr(obj({ input: S, output: S, hidden: B }, ['input'])), hints: arr(S),
  checklist: arr(S), parts: arr(obj({ title: S, body: S }, ['title', 'body'])), points: arr(S),
}, ['kind', 'title'])
const LESSON = obj({ title: S, summary: S, steps: arr(STEP) }, ['title', 'summary', 'steps'])

const SUBJECT: Record<string, string> = { python: '파이썬', c: 'C 언어', scratch: '스크래치', robot: '로봇 조립' }

const STYLE = `
[말투와 쉬움]
- 대상은 초등 고학년~중학생. 쉬운 말, "~해요" 존댓말, 한 문장은 짧게.
- 어려운 용어는 처음 나올 때 일상 비유로 풀어 줘요 (예: 변수 = 이름표 붙은 상자).
- 설명 카드는 한 장에 한 가지 생각만. 3~4장. 실생활 예시 2개 이상.
- 이야기(story)는 게임·학교·간식·동물처럼 아이들이 좋아하는 상황으로 재밌게.
- 학원 이름이나 다른 회사 이름은 넣지 마세요.`

const PY_RULES = `
[파이썬 코드 규칙 — 브라우저(Skulpt)에서 실제로 실행해서 검사해요]
- print, input, int, float, str, len, range, if/elif/else, for, while, 리스트, 문자열 메서드, 간단한 함수(def)만 써요.
- import, 파일, f-string 은 쓰지 마세요. 문자열은 + 나 쉼표로 이어요.
- input() 괄호 안에 안내 문구를 넣지 마세요 (채점이 출력만 비교해요). 그냥 input() 으로.
- 입력이 여러 개면 tests·stdin 의 input 에 줄바꿈(\\n)으로 구분해서 넣어요.
- 코드 들여쓰기는 공백 4칸.`

function lessonPrompt(subject: string, course: { title: string; level: string }, week: { week: number; title: string; topic: string; notes?: string }, prev: string[]) {
  const sub = SUBJECT[subject] ?? subject
  const plan = subject === 'python' ? `
[활동 순서 — PRIMM: 예측 → 실행 → 탐구 → 바꾸기 → 만들기] 정확히 이 순서로 9개 만들어요:
1. slide: 오늘 개념 설명 카드 3~4장 (cards. 필요하면 짧은 예시 code)
2. quiz: 개념 확인 객관식 (options 4개, answer 는 0부터 시작하는 정답 번호, explain)
3. predict: 짧은 코드(code)를 보여 주고 실행 결과 맞히기. options 4개는 "실제 출력 그대로의 글자"(여러 줄이면 줄바꿈 포함). 하나만 정답. 헷갈리기 쉬운 오답. 입력이 필요하면 stdin.
4. run: 직접 실행해 볼 예시 코드(code), 관찰할 점(prompt), 작은 도전(tryThis), 입력이 필요하면 stdin
5. bug: 버그 1~2개가 든 코드(starter), 고친 정답(solution), bugs=버그 개수, story, goal, tests 2~3개
6. parsons: 순서를 맞출 정답 코드 줄들(lines, 4~7줄, 들여쓰기 포함), 함정 줄 1개(distractors), goal, explain
7. modify: 돌아가는 코드(starter)를 조금 바꿔 새 결과 만들기. solution, story, goal, conditions, tests 2~3개
8. mission: 오늘 배운 걸로 스스로 만들기. starter 는 빈 문자열이나 주석 한 줄. solution, story, goal, conditions 2~3개, examples 1~2개, tests 3~4개(마지막 1개는 hidden=true), hints 3개(1: 방향만 살짝, 2: 쓸 명령어 알려주기, 3: 거의 정답에 가까운 코드 틀)
9. wrap: 오늘 배운 핵심 points 2~3개
- tests 의 output 은 solution 을 실행했을 때의 정확한 출력이어야 해요 (화면이 다시 계산해서 검사해요).
- 각 활동 title 은 짧고 재밌게.${PY_RULES}`
    : subject === 'c' ? `
[활동 순서] slide(설명 카드 3~4장, C 예시 code) → quiz → predict(C 코드를 보고 출력 맞히기, options 는 실제 출력 그대로) → quiz(한 번 더 확인) → parsons(C 코드 줄 순서 맞추기, lines 4~7줄) → wrap(points 2~3개). C 코드는 화면에서 실행하지 않으니 정확하게 써 주세요.`
    : subject === 'scratch' ? `
[활동 순서] slide(설명 카드 3~4장. 블록 이름은 “따옴표”로, 예: “초록 깃발을 클릭했을 때”) → quiz → scratch(story, goal, checklist 3~5개: 학생이 스스로 확인할 수 있는 문장, 마지막은 파일 저장 확인) → wrap(points 2~3개)`
    : `
[활동 순서] slide(오늘 만들 로봇과 원리 설명 카드 3장) → quiz → robot(goal, parts 4~6개: 조립 단계 title·자세한 body) → wrap(points 2~3개)`
  return `너는 초등 코딩 학원의 베테랑 수업 설계자야. 아래 주차 수업을 학생용 온라인 실습 수업으로 만들어 줘.

[코스] ${course.title} (${sub}, 대상: ${course.level || '초등 고학년'})
[이번 주] ${week.week}주차 · ${week.title}
[핵심 내용] ${week.topic}
${week.notes ? `[선생님 메모·PPT 내용]\n${week.notes}\n` : ''}${prev.length ? `[앞에서 배운 주차] ${prev.join(' / ')} — 앞에서 배운 것만 써도 되고, 아직 안 배운 문법은 쓰지 마세요.\n` : ''}
${STYLE}
${plan}

summary 는 학생 수업 목록에 보일 한 줄 소개예요.`
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  try {
    const body = await req.json()
    if (body.ping) return json({ ok: true, version: VERSION, key: !!Deno.env.get('GEMINI_API_KEY'), model: Deno.env.get('GEMINI_LEARN_MODEL')?.trim() || DEFAULT_MODEL })

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })
    const jwt = (req.headers.get('Authorization') ?? '').replace('Bearer ', '')
    const { data: { user } } = await admin.auth.getUser(jwt)
    if (!user) return json({ ok: false, message: '로그인이 필요해요' }, 401)
    const { data: mem } = await admin.from('lms_members').select('role').eq('user_id', user.id).maybeSingle()
    if (!mem || !['owner', 'teacher', 'hq'].includes(mem.role)) return json({ ok: false, message: '원장·선생님 계정만 쓸 수 있어요' }, 403)

    const key = Deno.env.get('GEMINI_API_KEY')
    if (!key) return json({ ok: false, message: '수업 만들기 서버에 GEMINI_API_KEY 가 없어요' })

    const course = { title: String(body.course?.title ?? '').slice(0, 80), level: String(body.course?.level ?? '').slice(0, 40), subject: String(body.course?.subject ?? 'python') }

    if (body.mode === 'outline') {
      const weeks = Math.min(24, Math.max(1, Number(body.weeks) || 12))
      const prompt = `너는 초등 코딩 학원의 베테랑 커리큘럼 설계자야. 아래 코스를 ${weeks}주 과정으로 나눠 줘.
[코스] ${course.title} (${SUBJECT[course.subject] ?? course.subject}, 대상: ${course.level || '초등 고학년'})
${body.notes ? `[선생님 메모·교재 목차]\n${String(body.notes).slice(0, 4000)}\n` : ''}
- 정확히 ${weeks}개 주차. 쉬운 것부터 차근차근, 앞 주차에서 배운 걸 다음 주차에서 쓰도록.
- 마지막 1~2주는 배운 걸 모아 작은 프로젝트로 마무리.
- title: 아이들이 끌리는 재밌는 제목 (예: "이름표 붙이기: 변수와 문자열 더하기")
- summary: 학생에게 보일 한 줄 소개, topic: 이 주차에 꼭 배울 핵심 문법·개념 (선생님용, 쉼표로)
${STYLE}`
      const { model, out } = await generate(key, prompt, OUTLINE)
      return json({ ok: true, model, ...out })
    }

    if (body.mode === 'lesson') {
      const w = body.week ?? {}
      const week = { week: Number(w.week) || 1, title: String(w.title ?? '').slice(0, 120), topic: String(w.topic ?? '').slice(0, 400), notes: String(w.notes ?? '').slice(0, 6000) }
      const prev = Array.isArray(body.prev) ? body.prev.slice(0, 30).map((x: unknown) => String(x).slice(0, 120)) : []
      const { model, out } = await generate(key, lessonPrompt(course.subject, course, week, prev), LESSON)
      return json({ ok: true, model, lesson: out })
    }

    return json({ ok: false, message: '알 수 없는 요청이에요' }, 400)
  } catch (e) {
    return json({ ok: false, message: (e as Error).message })
  }
})
