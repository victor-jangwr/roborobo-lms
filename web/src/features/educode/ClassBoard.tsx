// 수업 진행 · 반 보드 — 반이 많아져도 "오늘 어느 반, 몇 주차"가 한눈에 보이게
import { Search, Radio, ChevronRight, Users } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useStore } from '../../lib/store'
import { slotText } from '../../lib/derive'
import type { Klass } from '../../lib/types'
import { Card, Input, Pill, Select } from '../../components/ui'
import { getProgress } from './actions'
import { fmtDay, lessonOpen, openPlan, orderedLessons } from './schedule'
import type { ClassCourse, Course, Lesson } from './types'

type S = ReturnType<typeof useStore.getState>
const W = ['일', '월', '화', '수', '목', '금', '토']
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]
const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }

export interface CCInfo {
  cc: ClassCourse; klass?: Klass; course?: Course
  teacher?: { name: string; color: string }; termName?: string
  lessons: Lesson[]; plan: Map<string, string>
  opened: Set<string>; current?: Lesson; next?: { lesson: Lesson; date: string }
  studentIds: string[]; ended: boolean; notStarted: boolean
  days: number[]; firstTime: string; label: string; ident: string; dupName: boolean
}

export function ccInfo(s: S, cc: ClassCourse, dupNames?: Set<string>): CCInfo {
  const today = s.clock.date
  const klass = s.classes.find(k => k.id === cc.classId)
  const course = s.courses.find(c => c.id === cc.courseId)
  const t = s.teachers.find(x => x.id === klass?.teacherId)
  const lessons = course ? orderedLessons(course) : []
  const plan = course && cc.openMode === 'auto' ? openPlan(cc, klass, course) : new Map<string, string>()
  const opened = new Set(course ? lessons.filter(l => lessonOpen(cc, klass, course, l.id, today)).map(l => l.id) : [])
  const live = cc.live && lessons.find(l => l.id === cc.live!.lessonId)
  let current: Lesson | undefined = live || undefined
  if (!current && cc.openMode === 'auto') current = [...lessons].reverse().find(l => (plan.get(l.id) ?? '9') <= today)
  if (!current && cc.openedLessons.length) current = [...lessons].reverse().find(l => cc.openedLessons.includes(l.id))
  const nl = cc.openMode === 'auto' ? lessons.find(l => (plan.get(l.id) ?? '') > today) : undefined
  const studentIds = s.enrollments.filter(e => e.classId === cc.classId && (!e.end || e.end >= today)).map(e => e.studentId)
  const days = [...new Set((klass?.slots ?? []).map(x => x.weekday))]
  const firstTime = [...(klass?.slots ?? [])].sort((a, b) => toMin(a.start) - toMin(b.start))[0]?.start ?? '99:99'
  const termName = s.terms.find(x => x.id === klass?.termId)?.name
  const label = klass?.name ?? '(삭제된 반)'
  const ident = [klass && klass.slots.length ? slotText(klass) : '', klass?.room, t ? `${t.name} 선생님` : ''].filter(Boolean).join(' · ')
  return {
    cc, klass, course, teacher: t, termName, lessons, plan, opened, current: current ?? undefined,
    next: nl ? { lesson: nl, date: plan.get(nl.id)! } : undefined,
    studentIds, ended: cc.end < today, notStarted: cc.start > today, days, firstTime, label, ident,
    dupName: !!dupNames?.has(label),
  }
}

/** 이름이 같은 반이 2개 이상이면 구분 정보(요일·시간·강사)를 앞세워 보여줘요 */
export function dupNameSet(s: S, ccs: ClassCourse[]) {
  const n = new Map<string, number>()
  new Set(ccs.map(c => c.classId)).forEach(id => { const k = s.classes.find(x => x.id === id); if (k) n.set(k.name, (n.get(k.name) ?? 0) + 1) })
  return new Set([...n].filter(([, v]) => v > 1).map(([k]) => k))
}

export function ccOptionLabel(i: CCInfo) {
  return `${i.label} · ${i.klass && i.klass.slots.length ? slotText(i.klass) : ''}${i.teacher ? ` · ${i.teacher.name}` : ''} — ${i.course?.title ?? ''}`
}

type Filter = 'all' | 'today' | 'live'

export default function ClassBoard({ ccs, onOpen, showTeacher }: { ccs: ClassCourse[]; onOpen: (ccId: string) => void; showTeacher: boolean }) {
  const s = useStore()
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [tid, setTid] = useState('')
  const [showEnded, setShowEnded] = useState(false)
  const [term, setTerm] = useState(s.activeTermId ?? '')
  const todayWd = new Date(s.clock.date + 'T00:00').getDay()
  const nowMin = toMin(s.clock.time)
  const termIds = [...new Set(ccs.map(c => s.classes.find(k => k.id === c.classId)?.termId).filter(Boolean))] as string[]
  const inTerm = useMemo(() => ccs.filter(c => !term || s.classes.find(k => k.id === c.classId)?.termId === term), [s, ccs, term])
  const dups = useMemo(() => dupNameSet(s, inTerm), [s, inTerm])
  const all = useMemo(() => inTerm.map(c => ccInfo(s, c, dups)), [s, inTerm, dups])

  const qq = q.trim().toLowerCase()
  const match = (i: CCInfo) => (!qq || `${i.label} ${i.ident} ${i.course?.title ?? ''} ${i.termName ?? ''}`.toLowerCase().includes(qq)) && (!tid || i.klass?.teacherId === tid)
  const running = all.filter(i => !i.ended && match(i))
  const ended = all.filter(i => i.ended && match(i))
  const live = running.filter(i => i.cc.live)
  const byTime = (a: CCInfo, b: CCInfo, wd: number) => slotStart(a, wd) - slotStart(b, wd) || a.label.localeCompare(b.label, 'ko')
  const slotStart = (i: CCInfo, wd: number) => toMin(i.klass?.slots.find(x => x.weekday === wd)?.start ?? i.firstTime)
  const todays = running.filter(i => i.days.includes(todayWd)).sort((a, b) => byTime(a, b, todayWd))
  const pattern = (i: CCInfo) => [...i.days].sort((a, b) => DAY_ORDER.indexOf(a) - DAY_ORDER.indexOf(b))
  const teachersInUse = [...new Map(all.filter(i => i.teacher && i.klass).map(i => [i.klass!.teacherId, i.teacher!.name])).entries()]

  const sections: { key: string; title: string; sub?: string; items: CCInfo[]; wd?: number; accent?: boolean }[] = []
  if (filter === 'live') sections.push({ key: 'live', title: '라이브 수업 중', items: live })
  else if (filter === 'today') sections.push({ key: 'today', title: `오늘 · ${W[todayWd]}요일`, sub: '시간순', items: todays, wd: todayWd, accent: true })
  else {
    // 반 하나는 한 번만: 라이브 → 오늘 수업 → 나머지는 '월·수', '화·목'처럼 요일 묶음별
    if (live.length) sections.push({ key: 'live', title: '라이브 수업 중', items: live })
    sections.push({ key: 'today', title: `오늘 · ${W[todayWd]}요일`, sub: '시간순', items: todays.filter(i => !i.cc.live), wd: todayWd, accent: true })
    const rest = running.filter(i => !i.cc.live && i.days.length && !i.days.includes(todayWd))
    const groups = new Map<string, CCInfo[]>()
    rest.forEach(i => { const k = pattern(i).join(','); groups.set(k, [...(groups.get(k) ?? []), i]) })
    const rel = (d: number) => (DAY_ORDER.indexOf(d) - DAY_ORDER.indexOf(todayWd) + 7) % 7
    ;[...groups].sort((a, b) => rel(+a[0].split(',')[0]) - rel(+b[0].split(',')[0]) || a[0].length - b[0].length).forEach(([k, items]) => {
      const ds = k.split(',').map(Number)
      sections.push({ key: `p${k}`, title: ds.length === 1 ? `${W[ds[0]]}요일` : `${ds.map(d => W[d]).join('·')}반`, sub: '시간순', items: items.sort((a, b) => byTime(a, b, ds[0])), wd: ds[0] })
    })
    const noDay = running.filter(i => !i.cc.live && !i.days.length)
    if (noDay.length) sections.push({ key: 'nod', title: '요일 미정', items: noDay })
  }
  if (showEnded && ended.length) sections.push({ key: 'end', title: '기간이 끝난 배정', items: ended })

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div className="relative w-[280px]"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" /><Input value={q} onChange={e => setQ(e.target.value)} placeholder="반·코스·강의실·선생님 검색" className="pl-9" /></div>
        <div className="flex gap-1 rounded-lg bg-sunken p-1">
          {([['all', `전체 ${running.length}`], ['today', `오늘 ${todays.length}`], ['live', `라이브 ${live.length}`]] as [Filter, string][]).map(([v, l]) =>
            <button key={v} onClick={() => setFilter(v)} className={`px-3 h-8 rounded-md text-[13px] font-medium ${filter === v ? 'bg-surface shadow-sm text-ink' : 'text-muted'}`}>{l}</button>)}
        </div>
        {termIds.length > 1 && <div className="w-[190px]"><Select value={term} onChange={e => setTerm(e.target.value)}><option value="">모든 학기</option>{termIds.map(id => <option key={id} value={id}>{s.terms.find(x => x.id === id)?.name}{id === s.activeTermId ? ' (현재)' : ''}</option>)}</Select></div>}
        {showTeacher && teachersInUse.length > 1 && <div className="w-[160px]"><Select value={tid} onChange={e => setTid(e.target.value)}><option value="">모든 선생님</option>{teachersInUse.map(([id, n]) => <option key={id} value={id}>{n} 선생님</option>)}</Select></div>}
        {ended.length > 0 && <label className="flex items-center gap-1.5 text-[13px] text-muted ml-auto cursor-pointer"><input type="checkbox" checked={showEnded} onChange={e => setShowEnded(e.target.checked)} />끝난 배정 {ended.length}개 보기</label>}
      </div>

      {sections.map(sec => (
        <section key={sec.key} className="mb-7">
          <div className="flex items-baseline gap-2 mb-2.5">
            <h3 className={`text-[15px] font-bold ${sec.accent ? 'text-accent' : ''}`}>{sec.key === 'live' && <Radio size={14} className="inline -mt-0.5 mr-1 text-bad" />}{sec.title}</h3>
            <span className="text-[13px] text-faint">{sec.items.length}개 반{sec.sub ? ` · ${sec.sub}` : ''}</span>
          </div>
          {sec.items.length === 0
            ? <div className="text-[13px] text-faint px-4 py-5 rounded-xl border border-dashed border-line">{sec.key === 'today' ? '오늘은 EduCode 수업이 있는 반이 없어요.' : '해당하는 반이 없어요.'}</div>
            : <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
              {sec.items.map(i => <ClassCard key={i.cc.id} i={i} wd={sec.wd} isToday={sec.key === 'today'} nowMin={nowMin} onOpen={() => onOpen(i.cc.id)} />)}
            </div>}
        </section>
      ))}
    </div>
  )
}

function ClassCard({ i, wd, isToday, nowMin, onOpen }: { i: CCInfo; wd?: number; isToday: boolean; nowMin: number; onOpen: () => void }) {
  const s = useStore()
  const slot = wd != null ? i.klass?.slots.find(x => x.weekday === wd) : undefined
  const cur = i.current
  const done = cur ? i.studentIds.filter(id => getProgress(s, id, cur.id)?.doneAt).length : 0
  const total = i.lessons.length
  const curIdx = cur ? i.lessons.indexOf(cur) : -1
  const color = i.klass?.color ?? i.teacher?.color ?? 'rgb(var(--accent))'
  const timeState = isToday && slot ? (nowMin >= toMin(slot.start) && nowMin < toMin(slot.end) ? 'now' : nowMin < toMin(slot.start) && toMin(slot.start) - nowMin <= 60 ? 'soon' : nowMin >= toMin(slot.end) ? 'past' : '') : ''
  return (
    <button onClick={onOpen} className="text-left group">
      <Card className={`p-0 overflow-hidden h-full transition-shadow group-hover:shadow-md ${timeState === 'past' ? 'opacity-70' : ''}`}>
        <div className="flex h-full">
          <div className="w-1.5 shrink-0" style={{ background: color }} />
          <div className="flex-1 min-w-0 p-4">
            <div className="flex items-start gap-2">
              {slot && <div className="shrink-0 text-center rounded-lg bg-sunken px-2 py-1"><div className="num text-[15px] font-bold leading-tight">{slot.start}</div><div className="text-[11px] text-faint">~{slot.end}</div></div>}
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <b className="text-[16px] truncate">{i.label}</b>
                  {i.cc.live ? <Pill tone="bad" dot>라이브</Pill> : timeState === 'now' ? <Pill tone="accent" dot>수업 시간</Pill> : timeState === 'soon' ? <Pill tone="warn">곧 시작</Pill> : null}
                  {i.dupName && <Pill>같은 이름 반</Pill>}
                </div>
                <div className={`text-[12.5px] mt-0.5 truncate ${i.dupName ? 'text-ink font-medium' : 'text-muted'}`}>{i.ident || '시간표 미정'}</div>
              </div>
              <ChevronRight size={18} className="text-faint shrink-0 mt-1 group-hover:text-ink" />
            </div>
            <div className="mt-3 text-[13px] text-muted truncate">📘 {i.course?.title ?? '(삭제된 코스)'}{i.termName ? <span className="text-faint"> · {i.termName}</span> : null}</div>
            <div className="mt-1 text-[14px] truncate">
              {i.ended ? <span className="text-faint">기간 끝남 ({i.cc.end})</span>
                : i.notStarted ? <span className="text-faint">{fmtDay(i.cc.start)} 시작 예정</span>
                : cur ? <><b>{cur.week}주차</b> · {cur.title}</> : <span className="text-faint">아직 연 주차가 없어요</span>}
            </div>
            <WeekDots i={i} curIdx={curIdx} />
            <div className="mt-2 flex items-center justify-between text-[12px] text-faint">
              <span className="flex items-center gap-1"><Users size={12} /> {i.studentIds.length}명{cur ? ` · 이번 주차 완주 ${done}/${i.studentIds.length}` : ''}</span>
              <span>{i.next ? `다음 ${i.next.lesson.week}주차 ${fmtDay(i.next.date)}` : `${Math.max(curIdx + 1, 0)}/${total}주차`}</span>
            </div>
          </div>
        </div>
      </Card>
    </button>
  )
}

/** 12주차를 작은 칸으로: 지난 주차·이번 주차·남은 주차 */
function WeekDots({ i, curIdx }: { i: CCInfo; curIdx: number }) {
  return (
    <div className="mt-2.5 flex gap-[3px]">
      {i.lessons.map((l, n) => (
        <span key={l.id} title={`${l.week}주차 · ${l.title}`} className="h-1.5 flex-1 rounded-full"
          style={{ background: n === curIdx ? 'rgb(var(--accent))' : i.opened.has(l.id) ? 'rgb(var(--accent) / 0.35)' : 'rgb(var(--line))' }} />
      ))}
    </div>
  )
}
