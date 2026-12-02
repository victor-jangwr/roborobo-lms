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

// ── 터틀 그래픽
/** 코드가 turtle 을 쓰는지 */
export const usesTurtle = (code: string) => /^\s*(import\s+turtle|from\s+turtle\s+import)/m.test(code)
/** 채점용 터틀: 그림을 그리지 않고 그은 선분을 "\0x1 y1 x2 y2" 줄로 출력해요 (만들기 도구의 turtle_rec.py 와 같은 코드) */
const TURTLE_REC = "import math\n_SEGS = []\n_FILLS = []\n_OUT = [True]\n_BG = ['white']\n\ndef _emit(x1, y1, x2, y2, col, w):\n    _SEGS.append((x1, y1, x2, y2, col, w))\n    if _OUT[0]:\n        print('\\x00%d %d %d %d' % (int(round(x1)), int(round(y1)), int(round(x2)), int(round(y2))))\n\ndef _col(a):\n    if len(a) == 1:\n        a = a[0]\n    if isinstance(a, (tuple, list)):\n        if len(a) == 3:\n            r, g, b = a\n            if r <= 1 and g <= 1 and b <= 1 and (isinstance(r, float) or isinstance(g, float) or isinstance(b, float)):\n                r, g, b = int(r * 255), int(g * 255), int(b * 255)\n            return '#%02x%02x%02x' % (int(r), int(g), int(b))\n    return str(a)\n\nclass Turtle:\n    def __init__(self, *a, **k):\n        self._x = 0.0\n        self._y = 0.0\n        self._h = 0.0\n        self._down = True\n        self._pc = 'black'\n        self._fc = 'black'\n        self._w = 1\n        self._poly = None\n        self._vis = True\n\n    def forward(self, d):\n        r = math.radians(self._h)\n        self._move(self._x + d * math.cos(r), self._y + d * math.sin(r))\n    fd = forward\n\n    def backward(self, d):\n        self.forward(-d)\n    bk = backward\n    back = backward\n\n    def _move(self, x, y):\n        if self._down:\n            _emit(self._x, self._y, x, y, self._pc, self._w)\n        self._x = x\n        self._y = y\n        if self._poly is not None:\n            self._poly.append((x, y))\n\n    def right(self, a):\n        self._h = (self._h - a) % 360\n    rt = right\n\n    def left(self, a):\n        self._h = (self._h + a) % 360\n    lt = left\n\n    def goto(self, x, y=None):\n        if y is None:\n            x, y = x\n        self._move(float(x), float(y))\n    setpos = goto\n    setposition = goto\n\n    def setx(self, x):\n        self._move(float(x), self._y)\n\n    def sety(self, y):\n        self._move(self._x, float(y))\n\n    def setheading(self, a):\n        self._h = a % 360\n    seth = setheading\n\n    def home(self):\n        self._move(0.0, 0.0)\n        self._h = 0.0\n\n    def circle(self, radius, extent=None, steps=None):\n        if extent is None:\n            extent = 360\n        frac = abs(extent) / 360.0\n        if steps is None:\n            steps = 1 + int(min(11 + abs(radius) / 6.0, 59.0) * frac)\n        w = 1.0 * extent / steps\n        w2 = 0.5 * w\n        l = 2.0 * radius * math.sin(math.radians(w2))\n        if radius < 0:\n            l, w, w2 = -l, -w, -w2\n        self.left(w2)\n        for i in range(steps):\n            self.forward(l)\n            self.left(w)\n        self.left(-w2)\n\n    def penup(self):\n        self._down = False\n    pu = penup\n    up = penup\n\n    def pendown(self):\n        self._down = True\n    pd = pendown\n    down = pendown\n\n    def isdown(self):\n        return self._down\n\n    def pensize(self, w=None):\n        if w is None:\n            return self._w\n        self._w = w\n    width = pensize\n\n    def pencolor(self, *a):\n        if a:\n            self._pc = _col(a)\n        return self._pc\n\n    def fillcolor(self, *a):\n        if a:\n            self._fc = _col(a)\n        return self._fc\n\n    def color(self, *a):\n        if len(a) == 2 and not isinstance(a[0], (int, float)):\n            self._pc = _col((a[0],))\n            self._fc = _col((a[1],))\n        elif a:\n            self._pc = self._fc = _col(a)\n\n    def begin_fill(self):\n        self._poly = [(self._x, self._y)]\n\n    def end_fill(self):\n        if self._poly is not None and len(self._poly) > 2:\n            _FILLS.append((list(self._poly), self._fc))\n        self._poly = None\n\n    def dot(self, size=None, *col):\n        pass\n\n    def position(self):\n        return (self._x, self._y)\n    pos = position\n\n    def xcor(self):\n        return self._x\n\n    def ycor(self):\n        return self._y\n\n    def heading(self):\n        return self._h\n\n    def speed(self, *a):\n        pass\n\n    def shape(self, *a):\n        pass\n\n    def shapesize(self, *a, **k):\n        pass\n\n    def hideturtle(self):\n        self._vis = False\n    ht = hideturtle\n\n    def showturtle(self):\n        self._vis = True\n    st = showturtle\n\n    def write(self, *a, **k):\n        pass\n\n    def stamp(self):\n        pass\n\n    def clear(self):\n        pass\n\n    def reset(self):\n        self.__init__()\n\nPen = Turtle\nRawTurtle = Turtle\n\nclass _Screen:\n    def bgcolor(self, *a):\n        if a:\n            _BG[0] = _col(a)\n    def title(self, *a): pass\n    def setup(self, *a, **k): pass\n    def screensize(self, *a, **k): pass\n    def tracer(self, *a, **k): pass\n    def update(self): pass\n    def exitonclick(self): pass\n    def mainloop(self): pass\n    def done(self): pass\n    def onclick(self, *a, **k): pass\n    def onkey(self, *a, **k): pass\n    def listen(self): pass\n\n_screen = _Screen()\n\ndef Screen():\n    return _screen\n\n_t = Turtle()\n\ndef forward(d): _t.forward(d)\ndef fd(d): _t.forward(d)\ndef backward(d): _t.backward(d)\ndef bk(d): _t.backward(d)\ndef back(d): _t.backward(d)\ndef right(a): _t.right(a)\ndef rt(a): _t.right(a)\ndef left(a): _t.left(a)\ndef lt(a): _t.left(a)\ndef goto(x, y=None): _t.goto(x, y)\ndef setpos(x, y=None): _t.goto(x, y)\ndef setposition(x, y=None): _t.goto(x, y)\ndef setx(x): _t.setx(x)\ndef sety(y): _t.sety(y)\ndef setheading(a): _t.setheading(a)\ndef seth(a): _t.setheading(a)\ndef home(): _t.home()\ndef circle(r, extent=None, steps=None): _t.circle(r, extent, steps)\ndef penup(): _t.penup()\ndef pu(): _t.penup()\ndef up(): _t.penup()\ndef pendown(): _t.pendown()\ndef pd(): _t.pendown()\ndef down(): _t.pendown()\ndef isdown(): return _t.isdown()\ndef pensize(w=None): return _t.pensize(w)\ndef width(w=None): return _t.pensize(w)\ndef pencolor(*a): return _t.pencolor(*a)\ndef fillcolor(*a): return _t.fillcolor(*a)\ndef color(*a): _t.color(*a)\ndef begin_fill(): _t.begin_fill()\ndef end_fill(): _t.end_fill()\ndef dot(*a): pass\ndef position(): return _t.position()\ndef pos(): return _t.position()\ndef xcor(): return _t.xcor()\ndef ycor(): return _t.ycor()\ndef heading(): return _t.heading()\ndef speed(*a): pass\ndef shape(*a): pass\ndef shapesize(*a, **k): pass\ndef hideturtle(): pass\ndef ht(): pass\ndef showturtle(): pass\ndef st(): pass\ndef write(*a, **k): pass\ndef stamp(): pass\ndef clear(): pass\ndef bgcolor(*a): _screen.bgcolor(*a)\ndef title(*a): pass\ndef setup(*a, **k): pass\ndef tracer(*a, **k): pass\ndef update(): pass\ndef done(): pass\ndef mainloop(): pass\ndef exitonclick(): pass\n"
const SEG = '\u0000'
/** 출력에서 터틀 선분 줄을 뺀 글자만 */
export const textOnly = (s: string) => s.split('\n').filter(l => !l.startsWith(SEG)).join('\n')
type Seg = [number, number, number, number]
function segsOf(s: string): Seg[] {
  const out: Seg[] = []
  for (const l of s.split('\n')) if (l.startsWith(SEG)) {
    const [a, b, c, d] = l.slice(1).trim().split(/\s+/).map(Number)
    if (a === c && b === d) continue
    out.push(a < c || (a === c && b <= d) ? [a, b, c, d] : [c, d, a, b])
  }
  return out
}
/** 두 그림(선분 묶음)이 같은지: 순서·방향·시작 위치는 상관없이, 2칸까지 차이는 같은 것으로 봐요 */
export function sameDrawing(expected: string, actual: string): boolean {
  const norm = (ss: Seg[]) => {
    if (!ss.length) return ss
    const mx = Math.min(...ss.flatMap(s => [s[0], s[2]])), my = Math.min(...ss.flatMap(s => [s[1], s[3]]))
    return ss.map(s => [s[0] - mx, s[1] - my, s[2] - mx, s[3] - my] as Seg)
  }
  const e = norm(segsOf(expected)), a = norm(segsOf(actual))
  if (!e.length && !a.length) return true
  if (!e.length || !a.length) return false
  const near = (p: Seg, q: Seg) => Math.abs(p[0] - q[0]) <= 2 && Math.abs(p[1] - q[1]) <= 2 && Math.abs(p[2] - q[2]) <= 2 && Math.abs(p[3] - q[3]) <= 2
  return e.every(p => a.some(q => near(p, q))) && a.every(q => e.some(p => near(p, q)))
}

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

/** 실행: turtleEl 을 주면 그 상자에 터틀 그림을 그리고, 안 주면 터틀은 선분 기록만 해요 (채점용) */
export async function runPython(code: string, stdin = '', turtleEl?: HTMLElement | null, turtleSize = 400): Promise<RunOut> {
  await loadPython()
  const Sk = window.Sk!
  const turtle = usesTurtle(code)
  const draw = turtle && !!turtleEl
  if (draw) {
    const SkT = Sk as unknown as { TurtleGraphics?: { reset?: () => void } }
    try { SkT.TurtleGraphics?.reset?.() } catch { /* 처음 */ }
    turtleEl!.innerHTML = ''
    if (!turtleEl!.id) turtleEl!.id = 'ec-turtle-' + Math.random().toString(36).slice(2)
    SkT.TurtleGraphics = { target: turtleEl!.id, width: turtleSize, height: turtleSize, animate: true } as never
  }
  const lines = stdin.split('\n'); let li = 0
  let out = ''
  const t0 = performance.now()
  Sk.configure({
    output: (t: string) => { out += t },
    read: (f: string) => {
      if (turtle && !draw) { if (f === 'src/lib/turtle.py') return TURTLE_REC; if (/turtle/.test(f)) throw new Error(`파일 없음: ${f}`) }
      const v = Sk.builtinFiles?.files[f]; if (v === undefined) throw new Error(`파일 없음: ${f}`); return v
    },
    inputfun: () => { if (li >= lines.length) throw new Error('EOFError: input'); return lines[li++] },
    inputfunTakesPrompt: true,
    execLimit: draw ? 30000 : 3000,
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

export interface TestResult { input: string; expected: string; actual: string; pass: boolean; hidden?: boolean; error?: string; drawing?: boolean }
export async function runTests(code: string, tests: TestCase[]): Promise<TestResult[]> {
  const res: TestResult[] = []
  for (const t of tests) {
    const r = await runPython(code, t.input)
    if (usesTurtle(code) || t.output.includes(SEG)) {
      const textOk = norm(textOnly(r.output)) === norm(textOnly(t.output))
      const drawOk = sameDrawing(t.output, r.output)
      res.push({ input: t.input, expected: textOnly(t.output), actual: textOnly(r.output), pass: r.ok && textOk && drawOk, hidden: t.hidden, error: r.error ?? (r.ok && textOk && !drawOk ? '그림이 목표 그림과 달라요. ▶ 실행으로 그려 보고 목표 그림과 비교해 보세요.' : undefined), drawing: true })
      continue
    }
    res.push({ input: t.input, expected: t.output, actual: r.output, pass: r.ok && norm(r.output) === norm(t.output), hidden: t.hidden, error: r.error })
  }
  return res
}

// ── 문법 색칠 (명령어마다 다른 색)
const KW = new Set(['if', 'elif', 'else', 'for', 'while', 'in', 'def', 'return', 'and', 'or', 'not', 'True', 'False', 'None', 'break', 'continue', 'import', 'from', 'as', 'pass', 'class', 'is', 'lambda', 'try', 'except'])
const FN = new Set(['forward', 'right', 'left', 'backward', 'circle', 'penup', 'pendown', 'goto', 'color', 'pencolor', 'fillcolor', 'begin_fill', 'end_fill', 'pensize', 'speed', 'shape', 'Turtle', 'print', 'input', 'int', 'float', 'str', 'len', 'range', 'list', 'abs', 'max', 'min', 'sum', 'round', 'type', 'sorted'])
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
