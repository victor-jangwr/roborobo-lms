// 기본 코스(파이썬 입문 1주차), 펫, 레벨·보상 규칙
import type { Course, Learner } from './types'

export const PY_COURSE_ID = 'course_py_intro'

export function seedCourses(branchId: string): Course[] {
  return [{
    id: PY_COURSE_ID, branchId, title: '파이썬 입문', subject: 'python', level: '초등 5~6학년',
    description: '화면에 글자를 보여 주고, 키보드로 입력을 받는 것부터 시작해 조건과 반복까지 배우는 첫 파이썬 과정',
    badge: { name: 'PYTHON STARTER', color: '#F4C77B' }, passRate: 0.8,
    lessons: [
      {
        id: 'py_w1', week: 1, title: '컴퓨터와 첫 대화: 출력과 입력',
        summary: 'print()로 화면에 보여 주고, input()으로 입력을 받아요.',
        steps: [
          { id: 'w1_slide', kind: 'slide', stage: 'concept', title: '오늘의 이야기', cards: [
            { head: '컴퓨터는 시키는 것만 해요', body: '컴퓨터에게 일을 시키려면 컴퓨터가 알아듣는 말, 프로그래밍 언어로 말해야 해요. 오늘은 파이썬으로 첫 대화를 해 봐요.' },
            { head: 'print() — 화면에 보여 줘!', body: '괄호 안에 따옴표로 감싼 글자를 넣으면 그대로 화면에 나와요. 따옴표로 감싼 글자를 문자열이라고 불러요.', code: 'print("안녕, 파이썬!")' },
            { head: 'input() — 키보드로 받아 와!', body: '사용자가 입력한 글자를 받아 와요. 받은 글자는 이름표(변수)에 담아 두면 나중에 다시 쓸 수 있어요.', code: 'name = input()\nprint(name)' },
            { head: '쉼표로 이어서 출력하기', body: 'print 안에서 쉼표(,)로 여러 개를 이어 쓰면 사이에 한 칸씩 띄워서 출력해요.', code: 'print("나는", name, "이야")' },
          ] },
          { id: 'w1_quiz', kind: 'quiz', stage: 'concept', title: '확인 퀴즈', question: '화면에 글자를 보여 주는 명령어는 무엇일까요?', options: ['input()', 'print()', 'show()', 'write()'], answer: 1, explain: 'print()는 괄호 안의 내용을 화면에 출력해요. input()은 반대로 키보드에서 입력을 받아요.' },
          { id: 'w1_predict', kind: 'predict', stage: 'predict', title: '예측하기', question: '이 코드를 실행하면 화면에 어떻게 나올까요?', code: 'print("코딩")\nprint("재밌다")', options: ['코딩 재밌다 (한 줄)', '코딩\n재밌다 (두 줄)', '코딩재밌다', '오류가 나요'], answer: 1, explain: 'print()는 한 번 실행될 때마다 줄을 바꿔요. 그래서 print가 두 번이면 두 줄로 나와요.' },
          { id: 'w1_run', kind: 'run', stage: 'run', title: '실행하기', prompt: '예측이 맞았는지 직접 실행해 보고, 아래 입력칸의 이름도 바꿔서 다시 실행해 보세요.', code: 'print("코딩")\nprint("재밌다")\nname = input()\nprint(name, "님 반가워요!")', stdin: '민준', tryThis: '입력칸의 이름을 내 이름으로 바꾸면 결과가 어떻게 달라질까요?' },
          { id: 'w1_bug', kind: 'bug', stage: 'investigate', title: '버그 헌터', story: '로봇 안내원이 인사를 해야 하는데 고장이 났어요. 코드 속 버그 2개를 찾아 고쳐 주세요.', goal: '"어서 오세요!"와 "즐거운 하루 보내세요"를 두 줄로 출력하기', starter: 'print("어서 오세요!)\nPrint("즐거운 하루 보내세요")', examples: [{ input: '', output: '어서 오세요!\n즐거운 하루 보내세요' }], conditions: ['따옴표 짝 맞추기', 'print는 모두 소문자'], tests: [{ input: '', output: '어서 오세요!\n즐거운 하루 보내세요' }], hints: ['오류 메시지에 나오는 줄 번호부터 살펴보세요.', '문자열은 시작과 끝을 모두 따옴표로 감싸야 해요. 파이썬은 대문자와 소문자를 다르게 봐요.', '1번 줄은 "어서 오세요!" 처럼 따옴표를 닫고, 2번 줄의 Print를 print로 바꿔요.'], bugs: 2 },
          { id: 'w1_parsons', kind: 'parsons', stage: 'modify', title: '코드 퍼즐', goal: '이름과 나이를 입력받아 "OO는 O살"처럼 출력하는 코드가 되도록 줄을 순서대로 놓으세요.', lines: ['name = input()', 'age = input()', 'print(name, "는", age, "살")'], distractors: ['print(name, "는", age, "살"'], explain: '먼저 입력을 받아 이름표에 담아야 출력할 때 쓸 수 있어요. 괄호를 닫지 않은 줄은 오류가 나요.' },
          { id: 'w1_modify', kind: 'modify', stage: 'modify', title: '바꿔보기', story: '이 코드는 이름을 받아 인사해요. 이제 좋아하는 과일도 물어보도록 바꿔 볼까요?', goal: '이름과 좋아하는 과일을 차례로 입력받아 "OO의 최애 과일은 OO" 형태로 출력하기', starter: 'name = input()\nprint(name, "님 안녕하세요")', examples: [{ input: '서연\n딸기', output: '서연 의 최애 과일은 딸기' }], conditions: ['input()을 두 번 사용하기', 'print 안에서 쉼표로 이어 쓰기'], tests: [{ input: '서연\n딸기', output: '서연 의 최애 과일은 딸기' }, { input: '지호\n망고', output: '지호 의 최애 과일은 망고' }, { input: '하린\n수박', output: '하린 의 최애 과일은 수박', hidden: true }], hints: ['과일을 담을 이름표(변수)를 하나 더 만들어야 해요.', 'fruit = input() 처럼 두 번째 입력을 받아요.', 'print(name, "의 최애 과일은", fruit)'] },
          { id: 'w1_mission', kind: 'mission', stage: 'make', title: '미션: 놀이공원 입장권', story: '놀이공원 매표소에서 입장권을 출력하는 프로그램을 만들어요. 손님 이름과 놀이기구를 입력받아 입장권을 보여 줘요.', goal: '이름과 놀이기구를 입력받아 세 줄짜리 입장권을 출력하기', starter: '# 여기에 코드를 작성하세요\n', examples: [{ input: '도윤\n롤러코스터', output: '=== 입장권 ===\n손님: 도윤\n놀이기구: 롤러코스터' }], conditions: ['input()으로 두 번 입력받기', '첫 줄은 === 입장권 === 그대로 출력하기'], tests: [{ input: '도윤\n롤러코스터', output: '=== 입장권 ===\n손님: 도윤\n놀이기구: 롤러코스터' }, { input: '수아\n회전목마', output: '=== 입장권 ===\n손님: 수아\n놀이기구: 회전목마' }, { input: '이안\n범퍼카', output: '=== 입장권 ===\n손님: 이안\n놀이기구: 범퍼카', hidden: true }], hints: ['입력 두 개를 각각 다른 이름표에 담고, print를 세 번 써요.', '"손님:"과 이름은 쉼표로 이어 쓰면 사이에 한 칸이 띄워져요.', 'print("=== 입장권 ===")\nprint("손님:", name)\nprint("놀이기구:", ride)'] },
          { id: 'w1_wrap', kind: 'wrap', stage: 'wrap', title: '오늘 배운 것', points: ['print()는 괄호 안의 내용을 화면에 보여 주고, 실행할 때마다 줄을 바꿔요.', '문자열은 따옴표로 시작하고 따옴표로 끝내요.', 'input()으로 받은 값은 이름표(변수)에 담아서 다시 써요.', '쉼표로 이어 쓰면 사이에 한 칸이 띄워져요.'] },
        ],
      },
      {
        id: 'py_w2', week: 2, title: '이름표 붙이기: 변수와 문자열 더하기',
        summary: '변수에 값을 담고, 문자열을 + 로 이어 붙여요.',
        steps: [
          { id: 'w2_slide', kind: 'slide', stage: 'concept', title: '오늘의 이야기', cards: [
            { head: '변수는 이름표가 붙은 상자', body: '값을 담아 두고 이름으로 꺼내 써요. = 는 "같다"가 아니라 "오른쪽 값을 왼쪽 상자에 담아라"라는 뜻이에요.', code: 'pet = "구미호"\nprint(pet)' },
            { head: '문자열 더하기', body: '+ 로 문자열을 이어 붙이면 사이에 띄어쓰기가 없어요.', code: 'print("코딩" + "왕")' },
          ] },
          { id: 'w2_predict', kind: 'predict', stage: 'predict', title: '예측하기', question: '무엇이 출력될까요?', code: 'a = "파이"\nb = "썬"\nprint(a + b)', options: ['파이 썬', '파이썬', 'a + b', '오류'], answer: 1, explain: '+ 는 문자열을 띄어쓰기 없이 바로 이어 붙여요.' },
          { id: 'w2_mission', kind: 'mission', stage: 'make', title: '미션: 별명 만들기', story: '입력받은 이름 뒤에 "짱"을 붙여 별명을 만들어요.', goal: '이름을 입력받아 이름+짱 을 출력하기', starter: 'name = input()\n', examples: [{ input: '민준', output: '민준짱' }], conditions: ['+ 로 이어 붙이기'], tests: [{ input: '민준', output: '민준짱' }, { input: '서아', output: '서아짱', hidden: true }], hints: ['문자열 두 개를 + 로 이어 붙여요.', 'print(name + "짱")', 'name = input()\nprint(name + "짱")'] },
          { id: 'w2_wrap', kind: 'wrap', stage: 'wrap', title: '오늘 배운 것', points: ['변수는 값을 담는 이름표 상자예요.', '+ 는 문자열을 띄어쓰기 없이 이어 붙여요.'] },
        ],
      },
    ],
  }, {
    id: 'course_scratch_intro', branchId, title: '스크래치 첫걸음', subject: 'scratch', level: '초등 1~3학년',
    description: '블록을 끼워 맞춰 캐릭터를 움직이고, 나만의 작은 게임을 만드는 과정',
    badge: { name: 'SCRATCH MAKER', color: '#F2A65A' }, passRate: 0.8,
    lessons: [{
      id: 'sc_w1', week: 1, title: '고양이를 움직여요', summary: '이벤트 블록과 동작 블록으로 캐릭터를 움직여 봐요',
      steps: [
        { id: 'sc1_slide', kind: 'slide', stage: 'warmup', title: '오늘은 고양이 조종사!', cards: [
          { head: '깃발을 누르면 시작해요', body: '“초록 깃발을 클릭했을 때” 블록이 모든 이야기의 시작 버튼이에요.' },
          { head: '움직이기 블록', body: '“10만큼 움직이기”는 고양이가 앞으로 10걸음 걷는 거예요. 숫자를 바꾸면 걸음 수가 바뀌어요.' },
        ] },
        { id: 'sc1_make', kind: 'scratch', stage: 'make', title: '방향키로 고양이 움직이기', story: '고양이가 방에 갇혔어요! 방향키로 고양이를 움직여서 문까지 데려다 주세요.', goal: '→ 키를 누르면 오른쪽으로, ← 키를 누르면 왼쪽으로 움직이게 만들기',
          checklist: ['초록 깃발을 누르면 고양이가 처음 자리로 가요', '→ 키로 오른쪽으로 움직여요', '← 키로 왼쪽으로 움직여요', '파일 이름을 “내이름_1주차”로 저장했어요'] },
        { id: 'sc1_wrap', kind: 'wrap', stage: 'wrap', title: '오늘 배운 것', points: ['이벤트 블록은 시작 버튼', '움직이기 블록의 숫자 = 걸음 수', '키보드 블록으로 조종할 수 있어요'] },
      ],
    }],
  }, {
    id: 'course_robot_intro', branchId, title: '로봇 조립 기초', subject: 'robot', level: '초등 전 학년',
    description: '설명서를 보며 로봇을 조립하고, 완성한 로봇을 사진으로 남기는 과정',
    badge: { name: 'ROBOT BUILDER', color: '#8FD3C8' }, passRate: 0.8,
    lessons: [{
      id: 'rb_w1', week: 1, title: '바퀴 달린 자동차 만들기', summary: '모터와 바퀴를 연결해 굴러가는 자동차를 만들어요',
      steps: [
        { id: 'rb1_build', kind: 'robot', stage: 'make', title: '자동차 조립', goal: '모터 2개와 바퀴 2개로 앞으로 굴러가는 자동차 완성하기', photo: true, parts: [
          { title: '본체 판 준비', body: '긴 판 1개와 짧은 판 2개를 설명서 3쪽처럼 끼워요.' },
          { title: '모터 달기', body: '모터 2개를 본체 아래 양쪽에 같은 방향으로 붙여요. 전선이 안쪽을 보게 해요.' },
          { title: '바퀴 끼우기', body: '바퀴를 모터 축에 “딸깍” 소리가 날 때까지 밀어 넣어요.' },
          { title: '보드 연결', body: '모터 전선을 보드의 M1, M2에 꽂아요. 색깔을 설명서와 맞춰요.' },
        ] },
        { id: 'rb1_wrap', kind: 'wrap', stage: 'wrap', title: '오늘 배운 것', points: ['모터는 바퀴를 돌리는 힘', '양쪽 모터 방향이 같아야 똑바로 가요'] },
      ],
    }],
  }]
}

// ── 펫 16종 (멋진 8 + 예쁜 8). 그림은 Canva 제작 전까지 색과 이름으로 표현
export interface PetSpecies { id: string; name: string; line: 'cool' | 'cute'; legend: string; colors: [string, string, string] }
export const PETS: PetSpecies[] = [
  { id: 'wolf', name: '늑대', line: 'cool', legend: '서리 늑대왕', colors: ['#E6F0FF', '#8FB4E8', '#3B5C9A'] },
  { id: 'eagle', name: '독수리', line: 'cool', legend: '폭풍 독수리', colors: ['#FFF4D6', '#E0B45C', '#7A5520'] },
  { id: 'tiger', name: '호랑이', line: 'cool', legend: '백호', colors: ['#FFFFFF', '#C9DAF2', '#5A6E9A'] },
  { id: 'lion', name: '사자', line: 'cool', legend: '태양 사자', colors: ['#FFF0C9', '#F2B544', '#B8641C'] },
  { id: 'dragon', name: '드래곤', line: 'cool', legend: '별빛 고룡', colors: ['#E5DEFF', '#8C7BEA', '#33256E'] },
  { id: 'panther', name: '흑표범', line: 'cool', legend: '그림자 표범', colors: ['#C9CFE6', '#4E5678', '#14172A'] },
  { id: 'phoenix', name: '피닉스', line: 'cool', legend: '불사조', colors: ['#FFE4C2', '#FF8A4C', '#B8322E'] },
  { id: 'shark', name: '상어', line: 'cool', legend: '심해 군주', colors: ['#D9F6FF', '#4FB6D9', '#155A7A'] },
  { id: 'rabbit', name: '토끼', line: 'cute', legend: '달토끼', colors: ['#FFFFFF', '#EBDDF7', '#A88CC7'] },
  { id: 'cat', name: '고양이', line: 'cute', legend: '별빛 고양이', colors: ['#FFF3E8', '#F5B78E', '#B5684A'] },
  { id: 'puppy', name: '강아지', line: 'cute', legend: '구름 강아지', colors: ['#FFFBF2', '#F2DDB8', '#C49A63'] },
  { id: 'fox', name: '여우', line: 'cute', legend: '구미호', colors: ['#FFE9D1', '#FF9E7A', '#C8556B'] },
  { id: 'panda', name: '판다', line: 'cute', legend: '벚꽃 판다', colors: ['#FFFFFF', '#F7C6D6', '#4A4458'] },
  { id: 'penguin', name: '펭귄', line: 'cute', legend: '오로라 펭귄', colors: ['#E3FFF6', '#7FD9C4', '#24546E'] },
  { id: 'deer', name: '사슴', line: 'cute', legend: '꽃사슴 정령', colors: ['#FFF4E3', '#E8B98A', '#8F5E3B'] },
  { id: 'unicorn', name: '유니콘', line: 'cute', legend: '무지개 유니콘', colors: ['#FFF6FF', '#F2B8E8', '#8C7BEA'] },
]

export const STAGES = [
  { from: 1, name: '알' }, { from: 5, name: '아기' }, { from: 10, name: '성장' }, { from: 15, name: '각성' }, { from: 20, name: '전설' },
]

/** 레벨 n → n+1 에 필요한 XP = 40 + 10n */
export function levelOf(xp: number) {
  let lv = 1, need = 50, base = 0
  while (xp >= base + need) { base += need; lv += 1; need = 40 + 10 * lv }
  return { level: lv, into: xp - base, need, pct: Math.min(1, (xp - base) / need) }
}
export const stageOf = (level: number) => [...STAGES].reverse().find(s => level >= s.from)!

/** 활동별 보상 (기획서 보상 시스템 표) */
export const REWARD = {
  quiz: { xp: 5, coin: 1 },
  predict: { xp: 0, coin: 1 },        // XP는 베팅한 만큼
  run: { xp: 5, coin: 1 },
  slide: { xp: 3, coin: 0 },
  parsons: { xp: 10, coin: 2 },
  bug: { xp: 10, coin: 2 },
  modify: { xp: 10, coin: 2 },
  mission: { xp: 20, coin: 5 },
  noHint: { xp: 5, coin: 2 },
  bonus: { xp: 5, coin: 2 },         // ⭐ 보너스 문제: 펫이 한 과정에 너무 진화하지 않게 XP는 작게, 코인은 하루 상한과 따로
  wrap: { xp: 10, coin: 5 },
  scratch: { xp: 20, coin: 5 },
  robot: { xp: 20, coin: 5 },
  cert: { xp: 100, coin: 50 },
}
export const DAILY_COIN_CAP = 50

export interface ShopItem { id: string; name: string; kind: 'pet' | 'editor'; price: number; minLevel: number; desc: string }
export const SHOP: ShopItem[] = [
  { id: 'hat_beret', name: '베레모', kind: 'pet', price: 20, minLevel: 1, desc: '펫에게 씌우는 작은 모자' },
  { id: 'ribbon', name: '리본', kind: 'pet', price: 25, minLevel: 1, desc: '반짝이는 실크 리본' },
  { id: 'glasses', name: '동그란 안경', kind: 'pet', price: 40, minLevel: 5, desc: '똑똑해 보이는 안경' },
  { id: 'scarf', name: '머플러', kind: 'pet', price: 60, minLevel: 5, desc: '포근한 겨울 머플러' },
  { id: 'crown', name: '작은 왕관', kind: 'pet', price: 150, minLevel: 15, desc: '레어 아이템' },
  { id: 'fx_stars', name: '별빛 통과 효과', kind: 'editor', price: 50, minLevel: 10, desc: '미션 통과 때 별이 쏟아져요' },
]

export const newLearner = (id: string): Learner => ({ id, xp: 0, coins: 0, badges: [], certs: [], claimed: [], owned: [], equipped: [], theme: 'midnight' })
