#!/usr/bin/env python3
"""EduCode 수업 파일 만들기: draft.json(사람이 쓰기 쉬운 초안) → 검사·실행 → <이름>.educode.json (LMS '수업 파일 불러오기'용)

사용: python3 build_educode.py 초안.json [초안2.json ...] [-o 출력파일.educode.json]
   여러 파일을 주면 하나의 코스로 합쳐요 (course 정보는 처음 나오는 것, lessons 는 모두 이어 붙임).
- 파이썬 정답(solution)을 실제로 실행해 채점 테스트·예시 출력을 채워 넣어요 (직접 쓴 output 은 무시하고 다시 계산).
- 예측(predict) 정답 번호는 실제 실행 결과와 같은 보기로 맞춰요. 같은 보기가 없으면 오류.
- 버그 찾기는 틀린 코드(starter)가 테스트 하나 이상에서 실패해야 해요.
- 오류가 하나라도 있으면 파일을 만들지 않고 고칠 곳을 알려 줘요 (exit 1).
"""
import json, re, secrets, subprocess, sys, datetime, base64, os

KINDS = {'slide', 'quiz', 'predict', 'run', 'bug', 'parsons', 'modify', 'mission', 'scratch', 'robot', 'wrap'}
STAGES = ['warmup', 'concept', 'predict', 'run', 'investigate', 'modify', 'make', 'wrap']
DEFAULT_STAGE = {'slide': 'concept', 'quiz': 'concept', 'predict': 'predict', 'run': 'run', 'bug': 'investigate', 'parsons': 'investigate',
                 'modify': 'modify', 'mission': 'make', 'scratch': 'make', 'robot': 'make', 'wrap': 'wrap'}
SUBJECTS = {'python', 'c', 'scratch', 'robot'}
# 학생 화면(Skulpt)과 똑같이: input() 안내 문구는 화면에 찍히지 않음
PRELUDE = "import sys as _s, builtins as _b\n_b.input = lambda p='': (_s.stdin.readline() or (_ for _ in ()).throw(EOFError('입력이 모자라요'))).rstrip('\\n')\n"

# 터틀: 학생 화면 채점과 똑같이, 그림 대신 그은 선분을 "\0x1 y1 x2 y2" 줄로 출력하는 가짜 turtle (LMS python.ts 와 같은 코드)
TURTLE_REC = "import math\n_SEGS = []\n_FILLS = []\n_OUT = [True]\n_BG = ['white']\n\ndef _emit(x1, y1, x2, y2, col, w):\n    _SEGS.append((x1, y1, x2, y2, col, w))\n    if _OUT[0]:\n        print('\\x00%d %d %d %d' % (int(round(x1)), int(round(y1)), int(round(x2)), int(round(y2))))\n\ndef _col(a):\n    if len(a) == 1:\n        a = a[0]\n    if isinstance(a, (tuple, list)):\n        if len(a) == 3:\n            r, g, b = a\n            if r <= 1 and g <= 1 and b <= 1 and (isinstance(r, float) or isinstance(g, float) or isinstance(b, float)):\n                r, g, b = int(r * 255), int(g * 255), int(b * 255)\n            return '#%02x%02x%02x' % (int(r), int(g), int(b))\n    return str(a)\n\nclass Turtle:\n    def __init__(self, *a, **k):\n        self._x = 0.0\n        self._y = 0.0\n        self._h = 0.0\n        self._down = True\n        self._pc = 'black'\n        self._fc = 'black'\n        self._w = 1\n        self._poly = None\n        self._vis = True\n\n    def forward(self, d):\n        r = math.radians(self._h)\n        self._move(self._x + d * math.cos(r), self._y + d * math.sin(r))\n    fd = forward\n\n    def backward(self, d):\n        self.forward(-d)\n    bk = backward\n    back = backward\n\n    def _move(self, x, y):\n        if self._down:\n            _emit(self._x, self._y, x, y, self._pc, self._w)\n        self._x = x\n        self._y = y\n        if self._poly is not None:\n            self._poly.append((x, y))\n\n    def right(self, a):\n        self._h = (self._h - a) % 360\n    rt = right\n\n    def left(self, a):\n        self._h = (self._h + a) % 360\n    lt = left\n\n    def goto(self, x, y=None):\n        if y is None:\n            x, y = x\n        self._move(float(x), float(y))\n    setpos = goto\n    setposition = goto\n\n    def setx(self, x):\n        self._move(float(x), self._y)\n\n    def sety(self, y):\n        self._move(self._x, float(y))\n\n    def setheading(self, a):\n        self._h = a % 360\n    seth = setheading\n\n    def home(self):\n        self._move(0.0, 0.0)\n        self._h = 0.0\n\n    def circle(self, radius, extent=None, steps=None):\n        if extent is None:\n            extent = 360\n        frac = abs(extent) / 360.0\n        if steps is None:\n            steps = 1 + int(min(11 + abs(radius) / 6.0, 59.0) * frac)\n        w = 1.0 * extent / steps\n        w2 = 0.5 * w\n        l = 2.0 * radius * math.sin(math.radians(w2))\n        if radius < 0:\n            l, w, w2 = -l, -w, -w2\n        self.left(w2)\n        for i in range(steps):\n            self.forward(l)\n            self.left(w)\n        self.left(-w2)\n\n    def penup(self):\n        self._down = False\n    pu = penup\n    up = penup\n\n    def pendown(self):\n        self._down = True\n    pd = pendown\n    down = pendown\n\n    def isdown(self):\n        return self._down\n\n    def pensize(self, w=None):\n        if w is None:\n            return self._w\n        self._w = w\n    width = pensize\n\n    def pencolor(self, *a):\n        if a:\n            self._pc = _col(a)\n        return self._pc\n\n    def fillcolor(self, *a):\n        if a:\n            self._fc = _col(a)\n        return self._fc\n\n    def color(self, *a):\n        if len(a) == 2 and not isinstance(a[0], (int, float)):\n            self._pc = _col((a[0],))\n            self._fc = _col((a[1],))\n        elif a:\n            self._pc = self._fc = _col(a)\n\n    def begin_fill(self):\n        self._poly = [(self._x, self._y)]\n\n    def end_fill(self):\n        if self._poly is not None and len(self._poly) > 2:\n            _FILLS.append((list(self._poly), self._fc))\n        self._poly = None\n\n    def dot(self, size=None, *col):\n        pass\n\n    def position(self):\n        return (self._x, self._y)\n    pos = position\n\n    def xcor(self):\n        return self._x\n\n    def ycor(self):\n        return self._y\n\n    def heading(self):\n        return self._h\n\n    def speed(self, *a):\n        pass\n\n    def shape(self, *a):\n        pass\n\n    def shapesize(self, *a, **k):\n        pass\n\n    def hideturtle(self):\n        self._vis = False\n    ht = hideturtle\n\n    def showturtle(self):\n        self._vis = True\n    st = showturtle\n\n    def write(self, *a, **k):\n        pass\n\n    def stamp(self):\n        pass\n\n    def clear(self):\n        pass\n\n    def reset(self):\n        self.__init__()\n\nPen = Turtle\nRawTurtle = Turtle\n\nclass _Screen:\n    def bgcolor(self, *a):\n        if a:\n            _BG[0] = _col(a)\n    def title(self, *a): pass\n    def setup(self, *a, **k): pass\n    def screensize(self, *a, **k): pass\n    def tracer(self, *a, **k): pass\n    def update(self): pass\n    def exitonclick(self): pass\n    def mainloop(self): pass\n    def done(self): pass\n    def onclick(self, *a, **k): pass\n    def onkey(self, *a, **k): pass\n    def listen(self): pass\n\n_screen = _Screen()\n\ndef Screen():\n    return _screen\n\n_t = Turtle()\n\ndef forward(d): _t.forward(d)\ndef fd(d): _t.forward(d)\ndef backward(d): _t.backward(d)\ndef bk(d): _t.backward(d)\ndef back(d): _t.backward(d)\ndef right(a): _t.right(a)\ndef rt(a): _t.right(a)\ndef left(a): _t.left(a)\ndef lt(a): _t.left(a)\ndef goto(x, y=None): _t.goto(x, y)\ndef setpos(x, y=None): _t.goto(x, y)\ndef setposition(x, y=None): _t.goto(x, y)\ndef setx(x): _t.setx(x)\ndef sety(y): _t.sety(y)\ndef setheading(a): _t.setheading(a)\ndef seth(a): _t.setheading(a)\ndef home(): _t.home()\ndef circle(r, extent=None, steps=None): _t.circle(r, extent, steps)\ndef penup(): _t.penup()\ndef pu(): _t.penup()\ndef up(): _t.penup()\ndef pendown(): _t.pendown()\ndef pd(): _t.pendown()\ndef down(): _t.pendown()\ndef isdown(): return _t.isdown()\ndef pensize(w=None): return _t.pensize(w)\ndef width(w=None): return _t.pensize(w)\ndef pencolor(*a): return _t.pencolor(*a)\ndef fillcolor(*a): return _t.fillcolor(*a)\ndef color(*a): _t.color(*a)\ndef begin_fill(): _t.begin_fill()\ndef end_fill(): _t.end_fill()\ndef dot(*a): pass\ndef position(): return _t.position()\ndef pos(): return _t.position()\ndef xcor(): return _t.xcor()\ndef ycor(): return _t.ycor()\ndef heading(): return _t.heading()\ndef speed(*a): pass\ndef shape(*a): pass\ndef shapesize(*a, **k): pass\ndef hideturtle(): pass\ndef ht(): pass\ndef showturtle(): pass\ndef st(): pass\ndef write(*a, **k): pass\ndef stamp(): pass\ndef clear(): pass\ndef bgcolor(*a): _screen.bgcolor(*a)\ndef title(*a): pass\ndef setup(*a, **k): pass\ndef tracer(*a, **k): pass\ndef update(): pass\ndef done(): pass\ndef mainloop(): pass\ndef exitonclick(): pass\n"
uses_turtle = lambda code: bool(re.search(r'^\s*(import\s+turtle|from\s+turtle\s+import)', code or '', re.M))
TURTLE_PRE = "import types as _ty, sys as _sy\n_tm = _ty.ModuleType('turtle'); exec(" + repr(TURTLE_REC) + ", _tm.__dict__); _sy.modules['turtle'] = _tm\n"
SEG = '\x00'

def text_only(s): return '\n'.join(l for l in s.split('\n') if not l.startswith(SEG))
def _segs(s):
    out = []
    for l in s.split('\n'):
        if l.startswith(SEG):
            a, b, c, d = map(int, l[1:].split())
            if (a, b) != (c, d): out.append((a, b, c, d) if (a, b) <= (c, d) else (c, d, a, b))
    if out:
        mx = min(min(x[0], x[2]) for x in out); my = min(min(x[1], x[3]) for x in out)
        out = [(a - mx, b - my, c - mx, d - my) for a, b, c, d in out]
    return out
def same_output(exp, act):
    """학생 화면 채점과 같은 비교: 글자는 똑같이, 터틀 선분은 순서·방향·시작 위치 무관 2칸 오차"""
    if SEG not in exp and SEG not in act: return exp == act
    if norm(text_only(exp)) != norm(text_only(act)): return False
    e, a = _segs(exp), _segs(act)
    near = lambda p, q: all(abs(p[i] - q[i]) <= 2 for i in range(4))
    return all(any(near(p, q) for q in a) for p in e) and all(any(near(p, q) for p in e) for q in a)

def turtle_image(code, stdin=''):
    """정답 터틀 코드를 실행해 목표 그림(PNG data 주소)을 만들어요"""
    try:
        from PIL import Image, ImageDraw
    except ImportError:
        warns.append('PIL(Pillow)이 없어 목표 그림을 못 만들었어요 (pip install pillow)'); return None
    dump = "\nimport json as _js, sys as _sy2\n_r = _sy2.modules['turtle']\n_sy2.stderr.write('@@' + _js.dumps({'s': _r._SEGS, 'f': _r._FILLS, 'bg': _r._BG[0]}))\n"
    r = subprocess.run([sys.executable, '-c', PRELUDE + TURTLE_PRE + code + dump], input=(stdin or '') + '\n', capture_output=True, text=True, timeout=10)
    if '@@' not in r.stderr: return None
    d = json.loads(r.stderr.split('@@', 1)[1])
    pts = [(x, y) for s_ in d['s'] for x, y in ((s_[0], s_[1]), (s_[2], s_[3]))] + [p for f in d['f'] for p in f[0]]
    if not pts: return None
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts); y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    S, M = 480, 40; k = min((S - 2 * M) / max(x1 - x0, 1), (S - 2 * M) / max(y1 - y0, 1), 2.0)
    ox = (S - (x1 - x0) * k) / 2; oy = (S - (y1 - y0) * k) / 2
    tf = lambda x, y: (ox + (x - x0) * k, S - (oy + (y - y0) * k))
    def colr(c):
        try:
            from PIL import ImageColor; return ImageColor.getrgb(c)
        except Exception: return (0, 0, 0)
    try: bg = colr(d['bg'])
    except Exception: bg = (255, 255, 255)
    im = Image.new('RGB', (S, S), bg); g = ImageDraw.Draw(im)
    for poly, c in d['f']: g.polygon([tf(*p) for p in poly], fill=colr(c))
    for x1_, y1_, x2_, y2_, c, w in d['s']: g.line([tf(x1_, y1_), tf(x2_, y2_)], fill=colr(c), width=max(4, int(round(w * k * 2))))
    import io
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True)
    return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()

errors, warns = [], []
rid = lambda p: f"{p}_{secrets.token_hex(3)}"
def norm(s: str) -> str:
    return '\n'.join(l.rstrip() for l in s.replace('\r', '').split('\n')).rstrip('\n')

def run_py(code: str, stdin: str = ''):
    try:
        r = subprocess.run([sys.executable, '-c', PRELUDE + (TURTLE_PRE if uses_turtle(code) else '') + code], input=(stdin or '') + '\n', capture_output=True, text=True, timeout=5)
    except subprocess.TimeoutExpired:
        return False, '5초 안에 끝나지 않아요 (무한 반복?)'
    if r.returncode != 0:
        return False, (r.stderr.strip().splitlines() or ['오류'])[-1]
    return True, norm(r.stdout)

def lint_py(code: str, where: str):
    if re.search(r':=', code): errors.append(f'{where}: := 는 학생 화면에서 안 돼요')
    if re.search(r'^\s*match\s+.+:\s*$', code, re.M): errors.append(f'{where}: match 문은 학생 화면에서 안 돼요')
    if re.search(r'\bimport\s+random\b|\bfrom\s+random\b', code): errors.append(f'{where}: random 은 채점할 수 없어요 (결과가 매번 달라요)')
    if re.search(r'\binput\s*\(\s*["\']', code): warns.append(f'{where}: input("안내") 의 안내 문구는 학생 화면 출력에 안 보여요. 문제 설명에 써 주세요')

def embed(url: str) -> str:
    u = (url or '').strip()
    if not u: return ''
    m = re.search(r'docs\.google\.com/presentation/d/(e/)?([\w-]+)', u)
    if m: return f"https://docs.google.com/presentation/d/{'e/' if m.group(1) else ''}{m.group(2)}/embed?start=false&loop=false&delayms=3000"
    m = re.search(r'canva\.com/design/([\w-]+)/([\w-]+)', u)
    if m: return f'https://www.canva.com/design/{m.group(1)}/{m.group(2)}/view?embed'
    return u

IMG_MAX = 1600     # 수업 카드 그림은 화면에서 약 860px — 선명한 태블릿 화면에서도 깨지지 않는 크기
IMG_QUALITY = 85

def shrink_image(mime: str, data: bytes) -> tuple:
    """그림을 긴 쪽 1600px 이하 WebP(화질 85)로 줄여요. 투명 배경은 유지, 더 작아질 때만 바꿈."""
    try:
        from PIL import Image
        import io
        im = Image.open(io.BytesIO(data))
        if getattr(im, 'is_animated', False): return mime, data
        im.load()
        if im.mode not in ('RGB', 'RGBA'): im = im.convert('RGBA' if 'A' in im.mode or 'transparency' in im.info else 'RGB')
        if max(im.size) > IMG_MAX:
            k = IMG_MAX / max(im.size)
            im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
        out = io.BytesIO(); im.save(out, 'WEBP', quality=IMG_QUALITY, method=6)
        small = out.getvalue()
        if len(small) < len(data): return 'webp', small
    except Exception as e:
        warns.append(f'그림을 줄이지 못해 원본 그대로 넣었어요 ({e})')
    return mime, data

def card_out(c: dict, where: str) -> dict:
    out = {'head': c.get('head', ''), 'body': c.get('body', '')}
    if c.get('code'): out['code'] = c['code']
    img = (c.get('image') or '').strip()
    if img:
        if not img.startswith(('data:', 'http://', 'https://')):
            if not os.path.exists(img): errors.append(f'{where}: 이미지 파일이 없어요: {img}'); return out
            ext = os.path.splitext(img)[1].lower().lstrip('.')
            mime = {'jpg': 'jpeg', 'jpeg': 'jpeg', 'png': 'png', 'webp': 'webp'}.get(ext, 'jpeg')
            data = open(img, 'rb').read()
            mime, data = shrink_image(mime, data)
            img = f'data:image/{mime};base64,' + base64.b64encode(data).decode()
        elif img.startswith('data:image/'):
            m = re.match(r'data:image/([a-z]+);base64,(.+)$', img, re.S)
            if m:
                mime, data = shrink_image(m.group(1), base64.b64decode(m.group(2)))
                img = f'data:image/{mime};base64,' + base64.b64encode(data).decode()
        out['image'] = img
        out['imageAlt'] = c.get('imageAlt') or c.get('head', '')
    else:
        warns.append(f"{where}: 설명 카드 '{c.get('head', '')}'에 이미지가 없어요 (Canva 이미지 1장 이상 권장)")
    return out

def need(st, field, where, kind=str):
    v = st.get(field)
    if kind is str and (not isinstance(v, str) or not v.strip()): errors.append(f'{where}: {field} 가 비었어요'); return False
    if kind is list and (not isinstance(v, list) or not v): errors.append(f'{where}: {field} 가 비었어요'); return False
    return True

def build_step(st: dict, subject: str, where: str, keys: list):
    k = st.get('kind')
    if k not in KINDS: errors.append(f'{where}: kind "{k}" 는 없는 활동이에요'); return None
    stage = st.get('stage') or DEFAULT_STAGE[k]
    if stage not in STAGES: errors.append(f'{where}: stage "{stage}" 는 쓸 수 없어요'); stage = DEFAULT_STAGE[k]
    out = {'id': rid('st'), 'kind': k, 'stage': stage, 'title': (st.get('title') or '').strip()}
    if st.get('bonus'):
        if k not in ('bug', 'modify', 'mission', 'quiz', 'predict', 'parsons'): errors.append(f'{where}: 보너스는 문제 활동(mission·bug·modify·quiz·predict·parsons)만 돼요')
        out['bonus'] = True
    if not out['title']: errors.append(f'{where}: title 이 비었어요')
    py = subject == 'python'
    if k == 'slide':
        cards = [card_out(c, where) for c in st.get('cards', [])]
        if not cards and not st.get('embedUrl'): errors.append(f'{where}: 설명 카드(cards)가 없어요')
        out['cards'] = cards
        if st.get('embedUrl'): out['embedUrl'] = embed(st['embedUrl'])
    elif k in ('quiz', 'predict'):
        opts = st.get('options') or []
        if len(opts) != 4: errors.append(f'{where}: 보기(options)는 4개여야 해요 (지금 {len(opts)}개)')
        ans = st.get('answer', 0)
        if not isinstance(ans, int) or not 0 <= ans < max(1, len(opts)): errors.append(f'{where}: answer 는 0~3 번호예요')
        out.update(options=opts, answer=ans, explain=st.get('explain', ''), question=st.get('question') or ('이 코드를 실행하면 어떻게 나올까요?' if k == 'predict' else ''))
        if k == 'quiz': need(st, 'question', where)
        if st.get('code'): out['code'] = st['code']
        if k == 'predict':
            if need(st, 'code', where) and py:
                lint_py(st['code'], where)
                ok, res = run_py(st['code'], st.get('stdin', ''))
                if not ok: errors.append(f'{where}: 예측 코드 실행 오류 — {res}')
                elif uses_turtle(st['code']): pass  # 그림 예측은 보기 글자를 실행 결과와 맞출 수 없어요 (answer 를 직접 확인)
                else:
                    hit = [i for i, o in enumerate(opts) if norm(o) == res]
                    if not hit: errors.append(f'{where}: 실제 출력 {res!r} 과 같은 보기가 없어요')
                    elif len(hit) > 1: errors.append(f'{where}: 정답과 같은 보기가 2개 이상이에요')
                    elif hit[0] != ans: warns.append(f'{where}: answer 를 {ans} → {hit[0]} 로 고쳤어요 (실제 출력 기준)'); out['answer'] = hit[0]
            if st.get('stdin'): out['stdin'] = st['stdin']
    elif k == 'run':
        need(st, 'code', where)
        out.update(code=st.get('code', ''), stdin=st.get('stdin', ''), prompt=st.get('prompt', ''), tryThis=st.get('tryThis', ''))
        if py and st.get('code'):
            lint_py(st['code'], where)
            ok, res = run_py(st['code'], st.get('stdin', ''))
            if not ok: errors.append(f'{where}: 실행 코드 오류 — {res}')
    elif k == 'parsons':
        lines = [l for l in st.get('lines', []) if l.strip()]
        if len(lines) < 2: errors.append(f'{where}: 퍼즐 줄(lines)이 2줄 이상 필요해요')
        need(st, 'goal', where)
        out.update(goal=st.get('goal', ''), lines=lines, distractors=[l for l in st.get('distractors', []) if l.strip()], explain=st.get('explain', ''))
        if py and lines:
            try: compile('\n'.join(lines), 'puzzle', 'exec')
            except SyntaxError as e: errors.append(f'{where}: 퍼즐 정답 코드 문법 오류 — {e.msg} ({e.lineno}번째 줄)')
            for d in out['distractors']:
                if d.strip() in [l.strip() for l in lines]: errors.append(f'{where}: 함정 줄이 정답 줄과 같아요: {d!r}')
    elif k in ('bug', 'modify', 'mission'):
        need(st, 'goal', where)
        if k != 'mission': need(st, 'starter', where)
        hints = (st.get('hints') or []) + ['', '', '']
        if not all(h.strip() for h in hints[:3]): warns.append(f'{where}: 힌트 3개를 모두 채우면 좋아요')
        tests = [{'input': t.get('input', ''), 'output': t.get('output', ''), **({'hidden': True} if t.get('hidden') else {})} for t in st.get('tests', [])]
        examples = [{'input': e.get('input', ''), 'output': e.get('output', '')} for e in st.get('examples', [])]
        if not examples and tests:  # 예시가 없으면 첫 공개 테스트를 예시로 (학생 '실행' 버튼 입력값)
            first = next((t for t in tests if not t.get('hidden')), tests[0])
            examples = [{'input': first['input'], 'output': ''}]
        if not tests: errors.append(f'{where}: 채점 테스트(tests)가 없어요')
        sol = st.get('solution', '')
        if py:
            if not sol: errors.append(f'{where}: 파이썬 정답 코드(solution)가 필요해요 (테스트 출력을 계산해요)')
            else:
                lint_py(sol, where + ' 정답'); lint_py(st.get('starter', ''), where + ' 시작 코드')
                for t in tests + examples:
                    ok, res = run_py(sol, t['input'])
                    if not ok: errors.append(f'{where}: 정답 코드가 입력 {t["input"]!r} 에서 오류 — {res}')
                    else: t['output'] = res
                if k == 'bug' and tests and st.get('starter'):
                    fails = 0
                    for t in tests:
                        ok, res = run_py(st['starter'], t['input'])
                        if not ok or not same_output(t['output'], res): fails += 1
                    if fails == 0: errors.append(f'{where}: 틀린 코드(starter)가 모든 테스트를 통과해요. 버그가 드러나는 테스트를 넣어 주세요')
        elif any(not t['output'] for t in tests): errors.append(f'{where}: 테스트마다 output 을 적어 주세요')
        out.update(story=st.get('story', ''), goal=st.get('goal', ''), starter=st.get('starter', ''), examples=examples,
                   conditions=[c for c in st.get('conditions', []) if c.strip()], tests=tests, hints=hints[:3])
        if k == 'bug': out['bugs'] = int(st.get('bugs') or 1)
        if py and sol and uses_turtle(sol):
            first = (examples or tests or [{'input': ''}])[0]
            img = turtle_image(sol, first['input'])
            if img: out['target'] = img
            else: errors.append(f'{where}: 정답 터틀 코드로 목표 그림을 만들지 못했어요')
        if sol: keys.append({'id': out['id'], 'code': sol})
    elif k == 'scratch':
        need(st, 'goal', where); need(st, 'checklist', where, list)
        out.update(story=st.get('story', ''), goal=st.get('goal', ''), checklist=st.get('checklist', []))
        if st.get('starterUrl'): out['starterUrl'] = st['starterUrl']
    elif k == 'robot':
        need(st, 'goal', where); need(st, 'parts', where, list)
        out.update(goal=st.get('goal', ''), parts=[{'title': p.get('title', ''), 'body': p.get('body', '')} for p in st.get('parts', [])], photo=st.get('photo', True))
        if st.get('ppt'): out['embedUrl'] = embed(st['ppt'])
    elif k == 'wrap':
        need(st, 'points', where, list)
        out['points'] = st.get('points', [])
    return out

def main():
    args = sys.argv[1:]
    out_path = None
    if '-o' in args:
        i = args.index('-o'); out_path = args[i + 1]; args = args[:i] + args[i + 2:]
    if not args: print(__doc__); sys.exit(2)
    drafts = [json.load(open(a, encoding='utf-8')) for a in args]
    draft = {'course': next((d['course'] for d in drafts if d.get('course')), {}), 'lessons': [l for d in drafts for l in d.get('lessons', [])]}
    c = draft.get('course', {})
    subject = c.get('subject', 'python')
    if subject not in SUBJECTS: errors.append(f'course.subject 는 {sorted(SUBJECTS)} 중 하나예요')
    if not c.get('title'): errors.append('course.title 이 비었어요')
    keys, lessons = [], []
    for L in draft.get('lessons', []):
        wk = L.get('week')
        where0 = f'{wk}주차'
        if not isinstance(wk, int) or wk < 1: errors.append(f'{where0}: week 는 1 이상 숫자예요')
        steps = []
        if L.get('ppt'):
            steps.append({'id': rid('st'), 'kind': 'slide', 'stage': 'concept', 'title': L.get('pptTitle') or '오늘의 수업', 'embedUrl': embed(L['ppt']), 'cards': []})
        for i, st in enumerate(L.get('steps', []), 1):
            s = build_step(st, subject, f"{where0} {i}번 활동({st.get('kind')} '{st.get('title', '')}')", keys)
            if s: steps.append(s)
        if not any(s['kind'] == 'wrap' for s in steps): warns.append(f'{where0}: 정리(wrap) 활동이 없어요')
        core = [s for s in steps if not s.get('bonus')]
        if core and core[-1]['kind'] != 'wrap': warns.append(f'{where0}: 정리(wrap)는 기본 활동 맨 끝에 두는 게 좋아요')
        wi = max((i for i, s in enumerate(steps) if s['kind'] == 'wrap'), default=-1)
        if any(s.get('bonus') and i < wi for i, s in enumerate(steps)): errors.append(f'{where0}: 보너스 문제는 정리(wrap) 뒤에 두어야 해요')
        if any(not s.get('bonus') and i > wi >= 0 for i, s in enumerate(steps)): errors.append(f'{where0}: 정리(wrap) 뒤에는 보너스 문제만 둘 수 있어요')
        nb = sum(1 for s in steps if s.get('bonus'))
        if subject in ('python', 'c') and nb < 5: warns.append(f'{where0}: 보너스 문제가 {nb}개예요 (기본 5개)')
        lessons.append({'id': rid('ls'), 'week': wk, 'title': L.get('title', ''), 'summary': L.get('summary', ''), 'steps': steps})
        if not L.get('title'): errors.append(f'{where0}: title 이 비었어요')
    weeks = [l['week'] for l in lessons]
    if len(weeks) != len(set(weeks)): errors.append(f'같은 주차 번호가 겹쳐요: {weeks}')
    badge = c.get('badge') or c.get('title', '')
    course = {'id': rid('course'), 'title': c.get('title', ''), 'subject': subject, 'level': c.get('level', ''), 'description': c.get('description', ''),
              'badge': badge if isinstance(badge, dict) else {'name': badge, 'color': c.get('badgeColor', '#F4C77B')}, 'passRate': c.get('passRate', 0.8),
              'lessons': sorted(lessons, key=lambda l: l['week'] or 0)}
    for w in warns: print('⚠', w)
    if errors:
        for e in errors: print('✗', e)
        print(f'\n오류 {len(errors)}개 — 파일을 만들지 않았어요. 고친 뒤 다시 실행하세요.'); sys.exit(1)
    out = out_path or re.sub(r'[\\/:*?"<>|]', '', course['title']) + '.educode.json'
    json.dump({'format': 'educode-course', 'version': 1, 'savedAt': datetime.datetime.now().isoformat(timespec='seconds'), 'course': course, 'keys': keys},
              open(out, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    for l in course['lessons']:
        core = [s for s in l['steps'] if not s.get('bonus')]; nb = len(l['steps']) - len(core)
        print(f"✓ {l['week']}주차 {l['title']} — 활동 {len(core)}개: " + ' → '.join(s['kind'] for s in core) + (f'  + ⭐보너스 {nb}개' if nb else ''))
    print(f'\n완료: {out}  (LMS → 수업 · EduCode → 코스 편집 → 수업 파일 불러오기)')

if __name__ == '__main__':
    main()
