// EduCode(수업) 데이터 구조 — LMS와 같은 lms_records 에 kind 별로 저장됩니다.
import type { ID } from '../../lib/types'

export type Subject = 'python' | 'c' | 'scratch' | 'robot'

export interface TestCase { input: string; output: string; hidden?: boolean }

/** bonus: 잘하는 학생용 추가 문제 — 정리(wrap) 뒤에 두고, 차시 완료·수료·협동 게이지에는 넣지 않아요 */
interface StepBase { id: ID; title: string; stage: 'warmup' | 'concept' | 'predict' | 'run' | 'investigate' | 'modify' | 'make' | 'wrap'; bonus?: boolean }

/** 오늘의 이야기: 구글 슬라이드 임베드 주소가 있으면 그것을, 없으면 카드 슬라이드를 보여줌 */
/** 설명 카드: image 는 그림 주소(https://…) 또는 파일째 넣은 그림(data:image/…) */
export interface SlideCard { head: string; body: string; code?: string; image?: string; imageAlt?: string }
export interface SlideStep extends StepBase { kind: 'slide'; embedUrl?: string; cards: SlideCard[] }
export interface QuizStep extends StepBase { kind: 'quiz'; question: string; code?: string; options: string[]; answer: number; explain: string }
export interface PredictStep extends StepBase { kind: 'predict'; code: string; stdin?: string; question: string; options: string[]; answer: number; explain: string }
export interface RunStep extends StepBase { kind: 'run'; code: string; stdin: string; prompt: string; tryThis: string }
export interface ParsonsStep extends StepBase { kind: 'parsons'; goal: string; lines: string[]; distractors?: string[]; explain: string }
/** 버그 헌터·바꿔보기·미션: 코드를 작성하고 테스트로 채점 */
export interface CodeStep extends StepBase {
  kind: 'bug' | 'modify' | 'mission'
  story: string; goal: string
  starter: string
  examples: { input: string; output: string }[]
  conditions: string[]
  tests: TestCase[]
  hints: [string, string, string]
  bugs?: number
  /** 터틀 그리기 문제: 목표 그림 (그림 주소) */
  target?: string
}
export interface WrapStep extends StepBase { kind: 'wrap'; points: string[] }
/** 스크래치: 화면 안 편집기에서 만들고 .sb3로 저장·제출 */
export interface ScratchStep extends StepBase { kind: 'scratch'; story: string; goal: string; starterUrl?: string; checklist: string[] }
/** 로봇 조립: 단계별 체크 + 완성 사진 제출 */
export interface RobotStep extends StepBase { kind: 'robot'; goal: string; embedUrl?: string; parts: { title: string; body: string }[]; photo: boolean }

export type Step = SlideStep | QuizStep | PredictStep | RunStep | ParsonsStep | CodeStep | WrapStep | ScratchStep | RobotStep

export interface Lesson { id: ID; week: number; title: string; summary: string; steps: Step[] }

export interface Course {
  id: ID; branchId: ID; title: string; subject: Subject; level: string; description: string
  badge: { name: string; color: string }
  lessons: Lesson[]
  /** 수료 조건: 미션 통과율 (0~1) */
  passRate: number
}

/** 반에 코스를 배정: 기간이 지나면 학생 화면에서 자동으로 사라짐 */
export interface ClassCourse {
  id: ID; classId: ID; courseId: ID
  start: string; end: string               // YYYY-MM-DD
  openMode: 'auto' | 'taught' | 'all'      // 수업 요일마다 자동 / 선생님이 열 때만 / 전체 공개
  skips?: string[]                         // 휴강한 수업 날짜 (그 주는 건너뛰고 다음 주차가 밀림)
  openedLessons: ID[]                      // 강사가 수업을 시작한 차시
  live?: { lessonId: ID; openStep: number; at: string }   // 라이브 수업: 열린 스텝 번호(0부터)
}

export interface StepRecord { done: boolean; correct?: boolean; attempts: number; hints: number; code?: string; at?: string; bet?: number; pasted?: boolean; checks?: number[]; file?: { name: string; size: number }; photo?: string; approved?: boolean }

export interface LessonProgress {
  id: ID                                   // `${studentId}__${lessonId}`
  studentId: ID; courseId: ID; lessonId: ID; classId: ID
  steps: Record<ID, StepRecord>
  current: number
  selfEval?: 'easy' | 'ok' | 'hard'
  startedAt: string; updatedAt: string; doneAt?: string
}

export type ThemeName = 'midnight' | 'ivory'

export interface Learner {
  id: ID                                   // = studentId
  xp: number; coins: number
  pet?: { species: string; name: string; adoptedAt: string }
  badges: { courseId: ID; at: string }[]
  certs: { courseId: ID; at: string; no: string }[]
  claimed: string[]                        // 보상을 이미 받은 활동 키 (중복 지급 방지)
  owned: string[]                          // 산 꾸미기 아이템
  equipped: string[]
  theme: ThemeName
  coinDay?: { date: string; amount: number }
}

/** 선생님용 정답 코드: 활동(스텝) id 별. 학생 기기로는 보내지 않아요 */
export interface StepKey { id: ID; code: string }
