---
name: educode-lesson-builder
description: 수업 자료(PPT·Canva·PDF·메모)나 주제로 EduCode용 PRIMM 주차 수업을 만들어 LMS가 불러오는 .educode.json 파일로 내보낼 때 사용
---

# EduCode 수업 파일 만들기

선생님이 준 수업 자료(PPT·PDF·Canva 링크·메모)나 주제를 **EduCode 주차 수업**으로 바꿔서 `.educode.json` 파일로 넘겨요.
선생님은 LMS → **수업 · EduCode → 코스 편집 → 수업 파일 불러오기**로 이 파일을 넣고, 새 코스로 만들거나 기존 코스에 주차 번호대로 넣어요(같은 주차는 교체).

## 진행 순서

1. **확인할 것** (모르면 한 번에 짧게 물어보기, 알 수 있으면 묻지 않기)
   - 과목: `python` · `c` · `scratch` · `robot`
   - 코스 이름, 대상 학년, 몇 주차인지 (보통 12주 코스), 이번에 만들 주차 번호
   - 주차별 PPT 링크(구글 슬라이드 '웹에 게시' 링크나 Canva 보기 링크)가 있으면 받기
2. **자료 읽기**: 첨부한 PPT·PDF는 내용을 다 읽고, 그 주차에서 가르치는 개념·예제·용어를 그대로 살려 문제를 만들어요. 자료에 없는 문법은 앞 주차에서 배운 것만 써요.
3. **초안 쓰기**: 아래 형식으로 주차마다 `week01.json` … 파일을 쓰고, 코스 정보는 `course.json`에 써요.
4. **빌드·검사**: 아래 스크립트를 `build_educode.py`로 저장해 실행해요.
   `python3 build_educode.py course.json week*.json -o "<코스이름>.educode.json"`
   - ✗ 오류가 나오면 초안을 고쳐 다시 실행 (오류가 있으면 파일이 안 만들어져요)
   - ⚠ 경고는 읽고 필요하면 고치기
5. **전달**: 만든 `.educode.json` 파일을 보내고, 주차별 활동 구성을 한 줄씩 요약해 줘요. 불러오는 방법도 한 줄로 알려 줘요.

12주처럼 길면 2~3주씩 나눠 쓰고, 마지막에 한 번에 빌드해 하나의 파일로 만들어요. 한 주차만 고칠 때는 그 주차만 빌드해서 보내면 기존 코스에 그 주차만 바뀌어 들어가요.

## 수업 구조: 강습법 4단계 + PRIMM

학생 화면에는 강습법 이름을 절대 쓰지 않아요. 단계(stage)는 아래처럼 맞춰요.

| 강습법 | stage | 활동(kind) | 하는 일 |
|---|---|---|---|
| 워밍업 | `warmup` | slide 1장, quiz | 아이들 일상·게임 상황으로 궁금증 열기 |
| 개념 연결 | `concept` | slide 3~4장, quiz | 비유 + 예시 2개 이상으로 개념 설명, 바로 확인 |
| 예제 실습 (PRIMM 예측·실행·탐구·바꾸기) | `predict` `run` `investigate` `modify` | predict → run → bug / parsons → modify | 코드를 읽고 맞히고, 돌려 보고, 고치고, 조금 바꾸기 |
| 도전 (PRIMM 만들기) | `make` | mission (스크래치는 scratch, 로봇은 robot) | 배운 걸로 스스로 만들기, 자동 채점 |
| 마무리 | `wrap` | wrap | 배운 것 2~3줄 + 자기평가 |

**⭐ 보너스 문제 (파이썬·C는 매 주차 필수 5개)**
- 잘하는 학생용 **기초 수준** 추가 문제 5개를 정리(wrap) **뒤에** 붙여요. 단계마다 `"bonus": true`를 넣어요.
- 그 주차까지 배운 문법만 쓰고, 본 미션보다 쉽거나 비슷하게. 한 문제 = 한 가지 개념, 짧은 생활 상황(용돈·간식·게임·동물).
- 파이썬은 `mission` 5개(테스트 3~4개, 마지막 1개 hidden, 힌트 3개), C는 `predict`·`quiz`·`parsons`로 5개.
- 차시 완료·수료·협동 게이지에는 들어가지 않아요. 학생이 정리를 끝내면 '⭐ 보너스 도전' 버튼으로 자유롭게 풀어요.

**과목별 기본 구성**
- 파이썬(한 주차 9~11개): (warmup slide) → slide → quiz → predict → run → bug → parsons → modify → mission → wrap
- C: slide → quiz → predict → quiz → parsons → wrap (C는 학생 화면에서 실행·채점을 안 해요)
- 스크래치: slide → quiz → scratch → wrap
- 로봇: slide → quiz → robot → wrap

## 설명 이미지 (설명 카드마다 1장 이상, Canva)
- 카드의 비유를 그린 Canva 이미지를 `generate-image`로 만들고(16:9, 파스텔 플랫 벡터, 흰 배경, 글자·코드 없음), Canva 디자인에 담아 `export-design`(jpg, width 1280)으로 내려받아 `cards/<키>.jpg`로 저장해요.
- 카드에 `"image": "cards/<키>.jpg"`를 적으면 빌드 스크립트가 수업 파일 안에 그림째 넣어요.
- LMS에서 불러오면 그림이 자동으로 서버 보관함(`educode-images`)에 올라가고 주소로 바뀌어요. 학생 화면 설명 카드에 제목 → 그림 → 설명 순서로 보여요.

## 글쓰기 규칙 (쉽고 재밌고 읽기 좋게)
- **글자는 적게, 개조식으로** (요즘 학생들은 긴 글을 잘 읽지 않아요)
  - 설명 카드: 제목 15자 안팎 + 본문은 한 줄 요약 1개 + `•` 목록 2~3줄. 한 줄은 25자 안팎의 완결된 짧은 문장이나 구로 써요.
  - 카드 본문은 80자 안팎까지만. 더 길어지면 카드를 나눠요. 설명은 그림과 예시 코드가 대신하게 해요.
  - 핵심 단어는 `**강조**`, 코드·함수 이름은 `` `코드` ``로 감싸요 (학생 화면에서 색 강조·코드 글씨로 보여요).
  - story 1줄, goal 1~2줄, explain 1줄, 조건·힌트도 한 줄씩 짧게.
  - **goal에는 할 일만** 써요 (예: "레벨을 1 올려 **레벨업 알림**을 출력해요."). 출력 문자열·출력 모양은 goal·조건에 쓰지 않아요. 정확한 출력은 학생 화면의 '입력 / 출력 예시' 상자(examples, 스크립트가 정답 코드로 계산)가 보여 줘요.
- 대상은 초등 고학년~중학생. 짧은 문장, "~해요" 존댓말, 어려운 말은 일상 비유로 (변수 = 이름표 붙은 상자).
- 설명 카드는 한 장에 한 가지 생각만. 실생활 예시 2개 이상.
- story는 게임·간식·학교·동물처럼 아이들이 좋아하는 상황. 학원·회사 이름은 넣지 않기.
- 활동 title은 짧고 재밌게 (예: "고장 난 표지판", "게임 레벨 판정기").
- 퀴즈 오답은 아이들이 실제로 헷갈리는 것으로 (예: `=` 와 `==`).
- 힌트 3단계: ① 방향만 살짝 ② 쓸 명령어 알려주기 ③ 거의 정답에 가까운 틀 (정답 전체는 넣지 않기).

## 파이썬 규칙 (학생 화면은 브라우저 파이썬 Skulpt)
- 써도 돼요: print, input, int/float/str, if/elif/else, for/while, 리스트·딕셔너리, 문자열 메서드, f-string, .format, 함수(def).
- 쓰면 안 돼요: `:=`, `match`, `import random`(채점 불가), 파일 읽기, 외부 모듈.
- `input()` 괄호 안에 안내 문구를 넣지 않기 (학생 화면에 출력되지 않아 채점이 어긋나요). 무엇을 입력하는지는 goal·examples에 써요.
- 입력이 여러 개면 tests·stdin의 input에 줄바꿈(`\n`)으로 구분.
- 채점할 활동(bug·modify·mission)은 반드시 `solution`(정답 코드)을 넣어요. 테스트의 output은 비워 둬도 스크립트가 정답 코드를 실행해 채워요. 정답 코드는 선생님 화면에만 저장되고 학생에게는 가지 않아요.
- predict의 options 4개는 **실제 출력 그대로의 글자**(여러 줄이면 `\n` 포함). 스크립트가 실제 실행 결과와 같은 보기를 찾아 answer를 맞춰요.
- bug의 starter는 버그가 1~2개 있어 테스트 중 하나 이상에서 틀려야 해요.
- mission tests는 3~4개, 마지막 1개는 `"hidden": true`.

## 초안 형식

`course.json`
```json
{ "course": { "title": "파이썬 첫걸음 12주", "subject": "python", "level": "초등 5~6학년", "badge": "PYTHON STARTER", "description": "한 줄 소개" } }
```

`week04.json` (lessons 배열에 주차 하나 이상)
```json
{ "lessons": [ {
  "week": 4, "title": "갈림길 만들기: if 조건문", "summary": "학생 목록에 보일 한 줄 소개",
  "ppt": "https://docs.google.com/presentation/d/…/pub  (선택: 넣으면 맨 앞에 PPT 활동이 자동으로 들어가요)",
  "steps": [
    { "kind": "slide", "stage": "warmup", "title": "놀이공원 키 재기", "cards": [ { "head": "…", "body": "…", "code": "(선택)", "image": "cards/w1.jpg", "imageAlt": "(선택) 그림 설명" } ] },
    { "kind": "quiz", "title": "…", "question": "…", "options": ["…","…","…","…"], "answer": 1, "explain": "…" },
    { "kind": "predict", "title": "…", "code": "…", "stdin": "(선택)", "options": ["실제 출력","…","…","…"], "answer": 0, "explain": "…" },
    { "kind": "run", "title": "…", "code": "…", "stdin": "130", "prompt": "무엇을 관찰할지", "tryThis": "작은 도전" },
    { "kind": "bug", "title": "…", "story": "…", "goal": "…", "starter": "버그 있는 코드", "solution": "고친 코드", "bugs": 1, "tests": [ { "input": "80" }, { "input": "30" } ], "hints": ["…","…","…"] },
    { "kind": "parsons", "title": "…", "goal": "…", "lines": ["n = int(input())", "if n % 2 == 0:", "    print(\"짝수\")"], "distractors": ["if n % 2 = 0:"], "explain": "…" },
    { "kind": "modify", "title": "…", "story": "…", "goal": "…", "starter": "돌아가는 코드", "solution": "바꾼 코드", "conditions": ["…"], "tests": [ { "input": "2500" } ], "hints": ["…","…","…"] },
    { "kind": "mission", "title": "…", "story": "…", "goal": "…", "starter": "", "solution": "…", "conditions": ["…"], "examples": [ { "input": "95" } ], "tests": [ { "input": "95" }, { "input": "75" }, { "input": "40" }, { "input": "90", "hidden": true } ], "hints": ["…","…","…"] },
    { "kind": "scratch", "title": "…", "story": "…", "goal": "…", "checklist": ["…", "파일 이름을 '내이름_4주차'로 저장했어요"] },
    { "kind": "robot", "title": "…", "goal": "…", "ppt": "(선택) 조립 설명 링크", "parts": [ { "title": "본체 판 준비", "body": "…" } ] },
    { "kind": "wrap", "title": "오늘 배운 것", "points": ["…", "…"] },
    { "kind": "mission", "bonus": true, "title": "⭐ 앵무새 따라쟁이", "story": "…", "goal": "…", "solution": "…", "tests": [ { "input": "…" }, { "input": "…", "hidden": true } ], "hints": ["…","…","…"] }
  ] } ] }
```
- `stage`를 생략하면 kind에 맞는 기본 단계로 들어가요 (slide·quiz=concept, predict, run, bug·parsons=investigate, modify, mission·scratch·robot=make, wrap).
- `answer`는 0부터 시작하는 번호예요.

## 빌드 스크립트 (build_educode.py)

아래 내용을 그대로 `build_educode.py`로 저장해서 써요.

```python
#!/usr/bin/env python3
"""EduCode 수업 파일 만들기: draft.json(사람이 쓰기 쉬운 초안) → 검사·실행 → <이름>.educode.json (LMS '수업 파일 불러오기'용)

사용: python3 build_educode.py 초안.json [초안2.json ...] [-o 출력파일.educode.json]
   여러 파일을 주면 하나의 코스로 합쳐요 (course 정보는 처음 나오는 것, lessons 는 모두 이어 붙임).
- 파이썬 정답(solution)을 실제로 실행해 채점 테스트·예시 출력을 채워 넣어요 (직접 쓴 output 은 무시하고 다시 계산).
- 예측(predict) 정답 번호는 실제 실행 결과와 같은 보기로 맞춰요. 같은 보기가 없으면 오류.
- 버그 찾기는 틀린 코드(starter)가 테스트 하나 이상에서 실패해야 해요.
- 오류가 하나라도 있으면 파일을 만들지 않고 고칠 곳을 알려 줘요 (exit 1).
"""
import json, re, secrets, subprocess, sys, datetime

KINDS = {'slide', 'quiz', 'predict', 'run', 'bug', 'parsons', 'modify', 'mission', 'scratch', 'robot', 'wrap'}
STAGES = ['warmup', 'concept', 'predict', 'run', 'investigate', 'modify', 'make', 'wrap']
DEFAULT_STAGE = {'slide': 'concept', 'quiz': 'concept', 'predict': 'predict', 'run': 'run', 'bug': 'investigate', 'parsons': 'investigate',
                 'modify': 'modify', 'mission': 'make', 'scratch': 'make', 'robot': 'make', 'wrap': 'wrap'}
SUBJECTS = {'python', 'c', 'scratch', 'robot'}
# 학생 화면(Skulpt)과 똑같이: input() 안내 문구는 화면에 찍히지 않음
PRELUDE = "import sys as _s, builtins as _b\n_b.input = lambda p='': (_s.stdin.readline() or (_ for _ in ()).throw(EOFError('입력이 모자라요'))).rstrip('\\n')\n"

errors, warns = [], []
rid = lambda p: f"{p}_{secrets.token_hex(3)}"
def norm(s: str) -> str:
    return '\n'.join(l.rstrip() for l in s.replace('\r', '').split('\n')).rstrip('\n')

def run_py(code: str, stdin: str = ''):
    try:
        r = subprocess.run([sys.executable, '-c', PRELUDE + code], input=(stdin or '') + '\n', capture_output=True, text=True, timeout=5)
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
    if not out['title']: errors.append(f'{where}: title 이 비었어요')
    py = subject == 'python'
    if k == 'slide':
        cards = [{'head': c.get('head', ''), 'body': c.get('body', ''), **({'code': c['code']} if c.get('code') else {})} for c in st.get('cards', [])]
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
                        if not ok or res != t['output']: fails += 1
                    if fails == 0: errors.append(f'{where}: 틀린 코드(starter)가 모든 테스트를 통과해요. 버그가 드러나는 테스트를 넣어 주세요')
        elif any(not t['output'] for t in tests): errors.append(f'{where}: 테스트마다 output 을 적어 주세요')
        out.update(story=st.get('story', ''), goal=st.get('goal', ''), starter=st.get('starter', ''), examples=examples,
                   conditions=[c for c in st.get('conditions', []) if c.strip()], tests=tests, hints=hints[:3])
        if k == 'bug': out['bugs'] = int(st.get('bugs') or 1)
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
        if steps and steps[-1]['kind'] != 'wrap': warns.append(f'{where0}: 정리(wrap)는 맨 끝에 두는 게 좋아요')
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
        print(f"✓ {l['week']}주차 {l['title']} — 활동 {len(l['steps'])}개: " + ' → '.join(s['kind'] for s in l['steps']))
    print(f'\n완료: {out}  (LMS → 수업 · EduCode → 코스 편집 → 수업 파일 불러오기)')

if __name__ == '__main__':
    main()
```

## 끝나면
- 파일을 보내고 "LMS → 수업 · EduCode → 코스 편집 → **수업 파일 불러오기** → 새 코스로 만들기 / 기존 코스에 넣기"라고 한 줄로 안내해요.
- 배정할 때 **수업 요일마다 자동**을 고르면 반 수업 요일에 맞춰 한 주차씩 열린다는 것도 처음 한 번만 알려 줘요.

## 터틀 그래픽 (파이썬)
- `import turtle` 코드는 학생 화면 🐢 그림판에 그려져요.
- 그리기 문제(bug·modify·mission)는 정답 코드로 **목표 그림**을 자동으로 만들고, 그은 선을 비교해 채점해요 (순서·방향·시작 위치 무관).
- 크기를 `input()`으로 받게 하면 테스트를 여러 개 만들 수 있어요. 색칠은 채점하지 않아요.
- 그림 예측(predict)은 보기를 '삼각형 🔺'처럼 글로 쓰고 answer 를 직접 맞춰요.
