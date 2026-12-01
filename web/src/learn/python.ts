// 브라우저 안에서 파이썬 실행 (Skulpt). 처음 실행할 때만 불러옵니다.
import type { TestCase } from './types'

declare global { interface Window { Sk?: SkulptApi } }
interface SkulptApi {
  configure: (o: Record<string, unknown>) => void
  misceval: { asyncToPromise: (f: () => unknown) => Promise<unknown> }
  importMainWithBody: (name: string, dump: boolean, body: string, canSuspend: boolean) => unknown
  builtinFiles?: { files: Record<string, string> }
  execLimit?: number
}

let loading: Promise<void> | null = null
const SRC = ['https://cdn.jsdelivr.net/npm/skulpt@1.2.0/dist/skulpt.min.js', 'https://cdn.jsdelivr.net/npm/skulpt@1.2.0/dist/skulpt-stdlib.js']

function loadScript(src: string) {
  return new Promise<void>((ok, fail) => {
    const s = document.createElement('script'); s.src = src; s.async = false
    s.onload = () => ok(); s.onerror = () => fail(new Error('파이썬 실행기를 불러오지 못했어요. 인터넷 연결을 확인해 주세요.'))
    document.head.appendChild(s)
  })
}
export function loadPython() {
  if (window.Sk) return Promise.resolve()
  if (!loading) loading = SRC.reduce((p, s) => p.then(() => loadScript(s)), Promise.resolve()).catch(e => { loading = null; throw e })
  return loading
}

export interface RunOut { ok: boolean; output: string; error?: string; line?: number; ms: number }

/** 영어 오류를 초등학생이 읽을 수 있는 말로 */
function friendly(msg: string): { text: string; line?: number } {
  const line = Number(/on line (\d+)/.exec(msg)?.[1]) || undefined
  const at = line ? `${line}번 줄: ` : ''
  if (/EOL while scanning|EOF in multi-line string|unterminated string/i.test(msg)) return { text: `${at}따옴표가 닫히지 않았어요. 문자열은 따옴표로 시작하고 따옴표로 끝내요.`, line }
  if (/NameError/.test(msg)) { const n = /name '(.+?)'/.exec(msg)?.[1]; return { text: `${at}'${n ?? '?'}'라는 이름을 몰라요. 철자나 대소문자를 확인하거나, 먼저 값을 담았는지 확인해요.`, line } }
  if (/SyntaxError/.test(msg)) return { text: `${at}문법이 맞지 않아요. 괄호·따옴표·콜론(:) 짝을 확인해 보세요.`, line }
  if (/IndentationError/.test(msg)) return { text: `${at}들여쓰기가 맞지 않아요. 줄 앞의 칸을 확인해요.`, line }
  if (/TypeError/.test(msg)) return { text: `${at}서로 다른 종류의 값을 섞어 썼어요. 문자와 숫자를 + 로 더했는지 확인해요.`, line }
  if (/ValueError/.test(msg) && /invalid literal|could not convert/.test(msg)) {
    const v = /: '(.*?)'\s*$/.exec(msg.replace(/ on line \d+/, ''))?.[1] ?? ''
    return { text: v === '' ? `${at}입력값이 비어 있어요. 실행 결과 탭의 입력칸에 값을 넣고 다시 실행해요.` : `${at}'${v}'는 숫자로 바꿀 수 없어요. int()·float()에는 숫자만 넣어요.`, line }
  }
  if (/ZeroDivisionError/.test(msg)) return { text: `${at}0으로 나눌 수 없어요.`, line }
  if (/TimeLimitError|time limit/i.test(msg)) return { text: '실행 시간이 너무 길어요. 끝나지 않는 반복이 있는지 확인해요.' }
  if (/input/i.test(msg) && /EOF/.test(msg)) return { text: '입력이 부족해요. 입력칸에 값을 더 넣어 주세요.' }
  return { text: at + msg.replace(/ on line \d+/, '') , line }
}

export async function runPython(code: string, stdin = ''): Promise<RunOut> {
  await loadPython()
  const Sk = window.Sk!
  const lines = stdin.split('\n'); let li = 0
  let out = ''
  const t0 = performance.now()
  Sk.configure({
    output: (t: string) => { out += t },
    read: (f: string) => { const v = Sk.builtinFiles?.files[f]; if (v === undefined) throw new Error(`파일 없음: ${f}`); return v },
    inputfun: () => { if (li >= lines.length) throw new Error('EOFError: input'); return lines[li++] },
    inputfunTakesPrompt: true,
    execLimit: 3000,
    __future__: (Sk as unknown as { python3: unknown }).python3,
  })
  try {
    await Sk.misceval.asyncToPromise(() => Sk.importMainWithBody('<stdin>', false, code, true))
    return { ok: true, output: out, ms: Math.round(performance.now() - t0) }
  } catch (e) {
    const f = friendly(String((e as { toString(): string }).toString()))
    return { ok: false, output: out, error: f.text, line: f.line, ms: Math.round(performance.now() - t0) }
  }
}

const norm = (s: string) => s.replace(/\r/g, '').split('\n').map(l => l.replace(/\s+$/, '')).join('\n').replace(/\n+$/, '')

export interface TestResult { input: string; expected: string; actual: string; pass: boolean; hidden?: boolean; error?: string }
export async function runTests(code: string, tests: TestCase[]): Promise<TestResult[]> {
  const res: TestResult[] = []
  for (const t of tests) {
    const r = await runPython(code, t.input)
    res.push({ input: t.input, expected: t.output, actual: r.output, pass: r.ok && norm(r.output) === norm(t.output), hidden: t.hidden, error: r.error })
  }
  return res
}

// ── 문법 색칠 (명령어마다 다른 색)
const KW = new Set(['if', 'elif', 'else', 'for', 'while', 'in', 'def', 'return', 'and', 'or', 'not', 'True', 'False', 'None', 'break', 'continue', 'import', 'from', 'as', 'pass', 'class', 'is', 'lambda', 'try', 'except'])
const FN = new Set(['print', 'input', 'int', 'float', 'str', 'len', 'range', 'list', 'abs', 'max', 'min', 'sum', 'round', 'type', 'sorted'])
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export function highlight(code: string): string {
  const re = /(#[^\n]*)|("(?:[^"\\\n]|\\.)*"?|'(?:[^'\\\n]|\\.)*'?)|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)|([=+\-*/%<>!]=?|[()[\]{}:,.])/g
  let out = '', last = 0, m: RegExpExecArray | null
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index)); last = re.lastIndex
    const [t] = m
    if (m[1]) out += `<span class="tk-c">${esc(t)}</span>`
    else if (m[2]) out += `<span class="tk-s">${esc(t)}</span>`
    else if (m[3]) out += `<span class="tk-n">${esc(t)}</span>`
    else if (m[4]) out += KW.has(t) ? `<span class="tk-k">${t}</span>` : FN.has(t) ? `<span class="tk-f">${t}</span>` : esc(t)
    else if (m[5]) out += /[()[\]{}:,.]/.test(t) ? `<span class="tk-p">${esc(t)}</span>` : `<span class="tk-o">${esc(t)}</span>`
  }
  return out + esc(code.slice(last))
}
