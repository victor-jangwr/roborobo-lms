// 강사용 EduCode 화면: 수업 진행(라이브 현황판) · 리포트 · 코스 배정
import { ExternalLink, Play, SkipForward, Square, FastForward, Copy, Trash2, Eye, MonitorPlay, ArrowLeft } from 'lucide-react'
import ClassBoard, { ccInfo, ccOptionLabel, dupNameSet, type CCInfo } from '../learn/ClassBoard'
import { PreviewPlayer, clearPreview } from '../learn/CourseEditor'
import { Fragment, useEffect, useMemo, useState } from 'react'
import { discardBackupCourses, onPendingCourses, pendingCourses, restoreBackupCourses } from '../lib/sync'
import type { Route } from '../components/Shell'
import { Button, Card, CardHead, Field, Input, Modal, PageHead, Pill, Select, Tabs } from '../components/ui'
import { useStore } from '../lib/store'
import { assignCourse, coopGauge, endLive, getProgress, openAllSteps, openNextStep, removeAssignment, startLesson } from '../learn/actions'
import { highlight } from '../learn/python'
import { addDays } from '../lib/util'
import '../learn/learn.css'
import { fmtDay, lessonOpen, sessionDates } from '../learn/schedule'
import type { ClassCourse } from '../learn/types'
import CourseEditor from '../learn/CourseEditor'

const isCode = (k: string) => k === 'mission' || k === 'modify' || k === 'bug'
const minsSince = (at: string | undefined, now: string) => at ? Math.round((Date.parse(now.replace(' ', 'T')) - Date.parse(at.replace(' ', 'T'))) / 60000) : 999

export default function Learn(_: { go: (r: Route) => void }) {
  const s = useStore()
  const session = s.session!
  const myClassIds = session.role === 'teacher' ? s.classes.filter(k => k.teacherId === session.teacherId).map(k => k.id) : s.classes.map(k => k.id)
  const ccs = s.classCourses.filter(c => myClassIds.includes(c.classId))
  // 반이 많아도 헷갈리지 않게: 처음엔 '반 보드'(요일·시간순), 반을 고르면 그 반의 12주차 화면
  const [ccId, setCcId] = useState<string>(() => { try { const v = sessionStorage.getItem('learn-cc') ?? ''; return ccs.some(c => c.id === v) ? v : '' } catch { return '' } })
  const cc = ccs.find(c => c.id === ccId)
  const course = s.courses.find(c => c.id === cc?.courseId)
  const [tab, setTab] = useState<'live' | 'report' | 'assign' | 'edit'>(ccs.length ? 'live' : 'assign')
  const dups = useMemo(() => dupNameSet(s, ccs), [s, ccs])
  const info = cc ? ccInfo(s, cc, dups) : undefined
  const [lessonId, setLessonId] = useState<string>(() => info?.current?.id ?? course?.lessons[0]?.id ?? '')
  const openCC = (id: string) => {
    setCcId(id); try { sessionStorage.setItem('learn-cc', id) } catch { /* 저장 안 돼도 괜찮음 */ }
    const c = ccs.find(x => x.id === id); setLessonId(c ? ccInfo(s, c).current?.id ?? s.courses.find(x => x.id === c.courseId)?.lessons[0]?.id ?? '' : '')
  }
  const options = useMemo(() => ccs.map(c => ccInfo(s, c, dups)).filter(i => !i.ended || i.cc.id === ccId).sort((a, b) => a.label.localeCompare(b.label, 'ko') || a.firstTime.localeCompare(b.firstTime)), [s, ccs, dups, ccId])
  const lesson = course?.lessons.find(l => l.id === lessonId) ?? course?.lessons[0]
  const studs = cc ? s.enrollments.filter(e => e.classId === cc.classId && (!e.end || e.end >= s.clock.date)).map(e => s.students.find(x => x.id === e.studentId)).filter(Boolean) as typeof s.students : []
  const now = `${s.clock.date} ${s.clock.time}`
  const [peek, setPeek] = useState<{ name: string; code: string; step: string } | null>(null)
  const [show, setShow] = useState(false)

  return (
    <div>
      <PageHead title="수업 · EduCode" sub="반에 코스를 배정하고, 라이브로 수업을 진행하고, 자동 리포트를 확인해요."
        right={<div className="flex gap-2"><Button icon={<Copy size={15} />} onClick={() => { const u = `${location.origin}${location.pathname}?learn=${session.branchId}`; void navigator.clipboard.writeText(u).then(() => s.toast({ title: '학생 접속 링크를 복사했어요', body: '태블릿 즐겨찾기나 학부모님께 보내 주세요', tone: 'good' })) }}>학생 링크 복사</Button><Button variant="primary" icon={<ExternalLink size={15} />} onClick={() => window.open(`${location.pathname}?learn=${session.branchId}`, '_blank')}>학생 화면 열기</Button></div>} />
      <UnsavedCourses />
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <Tabs value={tab} onChange={setTab} items={[{ value: 'live', label: '수업 진행' }, { value: 'report', label: '리포트' }, { value: 'assign', label: '코스 배정' }, { value: 'edit', label: '코스 편집' }]} />
      </div>

      {tab !== 'assign' && tab !== 'edit' && ccs.length > 0 && !cc && <ClassBoard ccs={ccs} onOpen={openCC} showTeacher={session.role !== 'teacher'} />}

      {tab !== 'assign' && tab !== 'edit' && cc && info && (
        <Card className="p-0 overflow-hidden mb-4">
          <div className="flex">
            <div className="w-1.5 shrink-0" style={{ background: info.klass?.color ?? info.teacher?.color ?? 'rgb(var(--accent))' }} />
            <div className="flex-1 min-w-0 p-4 flex flex-wrap items-center gap-x-5 gap-y-3">
              <Button variant="ghost" icon={<ArrowLeft size={15} />} onClick={() => { setCcId(''); try { sessionStorage.removeItem('learn-cc') } catch { /* */ } }}>반 목록</Button>
              <div className="min-w-0">
                <div className="flex items-center gap-2"><b className="text-[18px]">{info.label}</b>{info.dupName && <Pill>같은 이름 반</Pill>}{cc.live && <Pill tone="bad" dot>라이브</Pill>}</div>
                <div className="text-[13px] text-muted">{info.ident || '시간표 미정'}{info.termName ? ` · ${info.termName}` : ''}</div>
              </div>
              <div className="text-[13px] text-muted min-w-0"><div className="text-ink font-medium truncate">📘 {course?.title}</div>{cc.start} ~ {cc.end} · {MODE[cc.openMode]} · {info.studentIds.length}명</div>
              <div className="ml-auto flex items-center gap-2">
                <span className="text-[12px] text-faint">다른 반</span>
                <Select value={cc.id} onChange={e => openCC(e.target.value)} className="max-w-[340px]">
                  {options.map(o => <option key={o.cc.id} value={o.cc.id}>{ccOptionLabel(o)}</option>)}
                </Select>
              </div>
            </div>
          </div>
          {course && <WeekStrip info={info} lessonId={lesson?.id} onPick={setLessonId} studs={studs.map(x => x.id)} />}
        </Card>
      )}

      {tab === 'assign' && <Assign />}
      {tab === 'edit' && <CourseEditor />}

      {tab !== 'assign' && tab !== 'edit' && cc && course && lesson && (
        <div>
          {tab === 'live' ? (
            <div className="flex flex-col gap-4 min-w-0">
              <Card>
                <CardHead title={`${lesson.week}주차 · ${lesson.title}`} sub={cc.live?.lessonId === lesson.id ? `라이브 수업 중 · 스텝 ${cc.live.openStep + 1}/${lesson.steps.length}까지 열림 (${lesson.steps[cc.live.openStep]?.title})` : '라이브를 시작하면 학생들은 선생님이 연 스텝까지만 진행해요. 시작하면 이 차시가 학생에게 열립니다.'}
                  right={cc.live?.lessonId === lesson.id ? <>
                    <Button variant="primary" icon={<SkipForward size={15} />} disabled={cc.live.openStep >= lesson.steps.length - 1} onClick={() => openNextStep(cc.id, lesson.steps.length)}>다음 스텝 열기</Button>
                    <Button icon={<FastForward size={15} />} onClick={() => openAllSteps(cc.id, lesson.steps.length)}>모두 열기</Button>
                    <Button icon={<MonitorPlay size={15} />} onClick={() => setShow(true)}>자료 보기</Button>
                    <Button variant="danger" icon={<Square size={14} />} onClick={() => endLive(cc.id)}>라이브 종료</Button>
                  </> : <><Button icon={<MonitorPlay size={15} />} onClick={() => setShow(true)}>자료 보기</Button><Button variant="primary" icon={<Play size={15} />} onClick={() => startLesson(cc.id, lesson.id)}>이 차시 라이브 시작</Button></>} />
                <div className="px-5 pb-4 flex gap-1.5 flex-wrap">
                  {lesson.steps.map((st, i) => {
                    const openUpTo = cc.live?.lessonId === lesson.id ? cc.live.openStep : lesson.steps.length - 1
                    const doneN = studs.filter(x => getProgress(s, x.id, lesson.id)?.steps[st.id]?.done).length
                    return <div key={st.id} className={`px-3 py-2 rounded-lg border text-[12px] ${i <= openUpTo ? 'border-accent/40 bg-accent-soft/50' : 'border-line text-faint'}`}><div className="font-semibold">{i + 1}. {st.title}</div><div className="text-muted mt-0.5">{doneN}/{studs.length}명 완료</div></div>
                  })}
                </div>
              </Card>
              <Card>
                <CardHead title="라이브 현황판" sub="3분 넘게 멈춘 학생은 '도움 필요'로 표시돼요. 줄을 누르면 학생 코드를 볼 수 있어요." right={<span className="text-[13px] text-muted">반 협동 게이지 {Math.round(coopGauge(s, cc).pct * 100)}%</span>} />
                <div className="overflow-x-auto">
                  <table className="w-full text-[14px]">
                    <thead><tr className="text-left text-muted text-[12px] border-y border-line"><th className="px-5 py-2 font-medium">학생</th><th className="py-2 font-medium">현재 스텝</th><th className="py-2 font-medium">진행</th><th className="py-2 font-medium">미션 통과</th><th className="py-2 font-medium">힌트</th><th className="py-2 font-medium">상태</th><th /></tr></thead>
                    <tbody>
                      {studs.map(st => {
                        const p = getProgress(s, st.id, lesson.id)
                        const cur = p ? lesson.steps[Math.min(p.current, lesson.steps.length - 1)] : undefined
                        const doneN = p ? lesson.steps.filter(x => p.steps[x.id]?.done).length : 0
                        const codeSteps = lesson.steps.filter(x => isCode(x.kind))
                        const passN = p ? codeSteps.filter(x => p.steps[x.id]?.correct).length : 0
                        const hints = p ? Object.values(p.steps).reduce((a, r) => a + (r.hints ?? 0), 0) : 0
                        const idle = minsSince(p?.updatedAt, now)
                        const pasted = p ? Object.values(p.steps).some(r => r.pasted) : false
                        const lastCode = p ? [...codeSteps].reverse().find(x => p.steps[x.id]?.code) : undefined
                        return (
                          <tr key={st.id} className="border-b border-line/60 hover:bg-sunken/50">
                            <td className="px-5 py-2.5 font-medium">{st.name}</td>
                            <td className="py-2.5">{p?.doneAt ? '완주' : cur ? `${Math.min(p!.current, lesson.steps.length - 1) + 1}. ${cur.title}` : <span className="text-faint">시작 전</span>}</td>
                            <td className="py-2.5 w-[160px]"><div className="h-1.5 rounded-full bg-sunken w-[120px]"><div className="h-full rounded-full bg-accent" style={{ width: `${doneN / lesson.steps.length * 100}%` }} /></div></td>
                            <td className="py-2.5">{passN}/{codeSteps.length}</td>
                            <td className="py-2.5">{hints}</td>
                            <td className="py-2.5">{p?.doneAt ? <Pill tone="good">완주</Pill> : !p ? <Pill>대기</Pill> : idle >= 3 && idle < 120 ? <Pill tone="warn" dot>도움 필요 · {idle}분</Pill> : <Pill tone="accent">진행 중</Pill>}{pasted && <Pill tone="late" className="ml-1">붙여넣기</Pill>}</td>
                            <td className="py-2.5 pr-4 text-right">{lastCode && <Button size="sm" variant="ghost" icon={<Eye size={14} />} onClick={() => setPeek({ name: st.name, code: p!.steps[lastCode.id].code!, step: lastCode.title })}>코드</Button>}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </Card>
            </div>
          ) : <Report ccId={cc.id} lessonId={lesson.id} />}
        </div>
      )}
      {tab !== 'assign' && tab !== 'edit' && ccs.length === 0 && <Card className="p-8 text-center text-muted">배정된 코스가 없어요. ‘코스 배정’에서 반에 코스를 배정해 주세요.</Card>}
      <Modal open={!!peek} onClose={() => setPeek(null)} title={`${peek?.name} 학생 코드`} sub={peek?.step} width={640}>
        {peek && <pre className="font-mono text-[14px] leading-relaxed p-4 rounded-lg bg-[#0D1224] text-[#E9ECF5] overflow-auto ec-tokens" dangerouslySetInnerHTML={{ __html: highlight(peek.code) }} />}
      </Modal>
      {show && course && lesson && <PreviewPlayer course={course} lesson={lesson} onClose={() => { setShow(false); clearPreview() }} />}
    </div>
  )
}

function Report({ ccId, lessonId }: { ccId: string; lessonId: string }) {
  const s = useStore()
  const cc = s.classCourses.find(c => c.id === ccId)!
  const course = s.courses.find(c => c.id === cc.courseId)!
  const lesson = course.lessons.find(l => l.id === lessonId)!
  const studs = s.enrollments.filter(e => e.classId === cc.classId && (!e.end || e.end >= s.clock.date)).map(e => s.students.find(x => x.id === e.studentId)).filter(Boolean) as typeof s.students
  const rows = studs.map(st => ({ st, p: getProgress(s, st.id, lesson.id) }))
  const started = rows.filter(r => r.p)
  const finished = rows.filter(r => r.p?.doneAt)
  const stepStats = lesson.steps.filter(x => x.kind !== 'slide' && x.kind !== 'wrap').map(st => {
    const recs = started.map(r => r.p!.steps[st.id]).filter(Boolean)
    const done = recs.filter(r => r.done).length
    const first = recs.filter(r => r.correct && (r.attempts ?? 1) <= 1).length
    const att = recs.reduce((a, r) => a + (r.attempts ?? 0), 0)
    return { st, done, first, avgAtt: recs.length ? att / recs.length : 0, hints: recs.reduce((a, r) => a + (r.hints ?? 0), 0) }
  })
  const hardest = [...stepStats].sort((a, b) => b.avgAtt - a.avgAtt).slice(0, 3).filter(x => x.avgAtt > 1)
  const help = rows.filter(r => r.p && !r.p.doneAt).map(r => r.st.name)
  const evals = finished.map(r => r.p!.selfEval)
  const [copied, setCopied] = useState('')
  const parentText = (sid: string) => {
    const st = studs.find(x => x.id === sid)!; const p = getProgress(s, sid, lesson.id)
    const codeSteps = lesson.steps.filter(x => isCode(x.kind))
    const pass = p ? codeSteps.filter(x => p.steps[x.id]?.correct).length : 0
    const hints = p ? Object.values(p.steps).reduce((a, r) => a + (r.hints ?? 0), 0) : 0
    return `[${s.settings.academyName}] ${st.name} 학생 ${course.title} ${lesson.week}주차 수업 리포트\n· 배운 내용: ${lesson.summary}\n· 진행: ${p?.doneAt ? '차시 완주' : p ? `${Math.min(p.current, lesson.steps.length)}/${lesson.steps.length} 스텝` : '아직 시작 전'}\n· 코딩 미션: ${pass}/${codeSteps.length}개 통과${hints === 0 && pass ? ' (힌트 없이 해결!)' : ''}\n· 스스로 평가: ${p?.selfEval === 'easy' ? '쉬웠어요' : p?.selfEval === 'ok' ? '적당했어요' : p?.selfEval === 'hard' ? '어려웠어요' : '-'}`
  }
  const copy = async (sid: string) => { try { await navigator.clipboard.writeText(parentText(sid)); setCopied(sid) } catch { setCopied('') } }
  return (
    <div className="flex flex-col gap-4 min-w-0">
      <div className="grid grid-cols-4 gap-3">
        {[['완주', `${finished.length}/${studs.length}명`], ['시작', `${started.length}명`], ['평균 시도', `${(stepStats.reduce((a, x) => a + x.avgAtt, 0) / Math.max(1, stepStats.length)).toFixed(1)}회`], ['어려웠어요', `${evals.filter(e => e === 'hard').length}명`]].map(([k, v]) =>
          <Card key={k} className="p-4"><div className="text-[12px] text-muted">{k}</div><div className="text-[22px] font-bold mt-1 num">{v}</div></Card>)}
      </div>
      <Card>
        <CardHead title="차시 리포트" sub="학생들이 수업을 진행하면 자동으로 채워져요." />
        <div className="px-5 pb-5 grid grid-cols-2 gap-6">
          <div>
            <div className="text-[13px] font-semibold mb-2">스텝별 성공률</div>
            {stepStats.map(x => (
              <div key={x.st.id} className="mb-2.5">
                <div className="flex justify-between text-[13px]"><span>{x.st.title}</span><span className="text-muted">{x.done}/{studs.length}명 · 평균 {x.avgAtt.toFixed(1)}회</span></div>
                <div className="h-1.5 rounded-full bg-sunken mt-1"><div className="h-full rounded-full bg-accent" style={{ width: `${studs.length ? x.done / studs.length * 100 : 0}%` }} /></div>
              </div>
            ))}
          </div>
          <div className="flex flex-col gap-4">
            <div><div className="text-[13px] font-semibold mb-2">많이 막힌 스텝</div>{hardest.length ? hardest.map(x => <div key={x.st.id} className="text-[14px] mb-1">· {x.st.title} <span className="text-muted">(평균 {x.avgAtt.toFixed(1)}회 시도, 힌트 {x.hints}번)</span></div>) : <div className="text-[14px] text-muted">아직 눈에 띄게 막힌 스텝이 없어요.</div>}</div>
            <div><div className="text-[13px] font-semibold mb-2">도움이 필요한 학생</div><div className="text-[14px]">{help.length ? help.join(', ') : <span className="text-muted">없어요</span>}</div></div>
            <div><div className="text-[13px] font-semibold mb-2">다음 수업 추천</div><div className="text-[14px] text-muted">{hardest[0] ? `「${hardest[0].st.title}」 내용을 수업 시작 5분 동안 복습해요.` : '예정대로 다음 차시를 진행해요.'}</div></div>
          </div>
        </div>
      </Card>
      <Card>
        <CardHead title="학생별 카드 · 학부모 리포트" sub="문자·카카오톡 연결 전까지는 문구를 복사해 보내요." />
        <div className="px-5 pb-5 grid grid-cols-2 gap-3">
          {rows.map(({ st, p }) => (
            <div key={st.id} className="p-4 rounded-lg border border-line">
              <div className="flex items-center justify-between"><b>{st.name}</b>{p?.doneAt ? <Pill tone="good">완주</Pill> : p ? <Pill tone="accent">진행 중</Pill> : <Pill>시작 전</Pill>}</div>
              <pre className="text-[12px] text-muted whitespace-pre-wrap mt-2 font-sans leading-relaxed">{parentText(st.id).split('\n').slice(2).join('\n')}</pre>
              <Button size="sm" className="mt-2" icon={<Copy size={13} />} onClick={() => copy(st.id)}>{copied === st.id ? '복사했어요' : '학부모 리포트 복사'}</Button>
            </div>
          ))}
        </div>
      </Card>
    </div>
  )
}

const MODE: Record<ClassCourse['openMode'], string> = { auto: '수업 요일마다 자동 오픈', taught: '선생님이 열 때만', all: '처음부터 전체 공개' }

function Assign() {
  const s = useStore()
  const today = s.clock.date
  const [v, setV] = useState({ classId: s.classes.find(k => k.termId === s.activeTermId)?.id ?? '', courseId: s.courses[0]?.id ?? '', start: today, end: '', openMode: 'auto' as ClassCourse['openMode'] })
  const [openId, setOpenId] = useState<string | null>(null)
  const klass = s.classes.find(k => k.id === v.classId), course = s.courses.find(c => c.id === v.courseId)
  const plan = course ? sessionDates(v.start, klass?.slots, course.lessons.length) : []
  const autoEnd = plan.length ? addDays(plan[plan.length - 1], 28) : addDays(v.start, 90)
  const end = v.end || autoEnd
  const days = (klass?.slots ?? []).map(x => '일월화수목금토일'[x.weekday]).join('·')
  const list = useMemo(() => s.classCourses.map(c => ({ c, k: s.classes.find(x => x.id === c.classId), co: s.courses.find(x => x.id === c.courseId) })), [s.classCourses, s.classes, s.courses])
  return (
    <div className="grid gap-4" style={{ gridTemplateColumns: '380px minmax(0,1fr)' }}>
      <Card className="p-5 self-start flex flex-col gap-3">
        <h3 className="text-[15px] font-semibold">반에 코스 배정</h3>
        <Field label="반"><Select value={v.classId} onChange={e => setV({ ...v, classId: e.target.value })}>{s.classes.filter(k => k.termId === s.activeTermId).map(k => <option key={k.id} value={k.id}>{k.name}</option>)}</Select></Field>
        <Field label="코스"><Select value={v.courseId} onChange={e => setV({ ...v, courseId: e.target.value })}>{s.courses.map(c => <option key={c.id} value={c.id}>{c.title} ({c.lessons.length}주차)</option>)}</Select></Field>
        <Field label="주차를 여는 방법"><Select value={v.openMode} onChange={e => setV({ ...v, openMode: e.target.value as ClassCourse['openMode'] })}>
          <option value="auto">수업 요일마다 한 주차씩 자동으로 (추천)</option><option value="taught">선생님이 수업에서 열 때만</option><option value="all">처음부터 전체 공개</option>
        </Select></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="1주차 시작일"><Input type="date" value={v.start} onChange={e => setV({ ...v, start: e.target.value })} /></Field>
          <Field label="종료일" hint="지나면 학생 화면에서 사라져요"><Input type="date" value={end} onChange={e => setV({ ...v, end: e.target.value })} /></Field>
        </div>
        {v.openMode === 'auto' && course && (
          <div className="rounded-lg bg-sunken p-3 text-[13px]">
            <div className="font-semibold mb-1.5">열리는 날 미리보기 <span className="font-normal text-muted">· {days ? `${days}요일 수업` : '수업 요일이 없어 시작일 요일 기준'}</span></div>
            <div className="grid grid-cols-2 gap-x-3 gap-y-0.5 max-h-[180px] overflow-auto">
              {[...course.lessons].sort((a, b) => a.week - b.week).map((l, i) => <div key={l.id} className="flex justify-between"><span className="text-muted">{l.week}주차</span><span>{plan[i] ? fmtDay(plan[i]) : '-'}</span></div>)}
            </div>
            <div className="text-[12px] text-faint mt-2">휴강하는 날은 배정 후 목록의 <b>일정</b>에서 빼면 뒤 주차가 한 주씩 밀려요.</div>
          </div>
        )}
        <Button variant="primary" disabled={!v.classId || !v.courseId || end < v.start} onClick={() => { assignCourse({ ...v, end }); s.toast({ title: '코스를 배정했어요', tone: 'good' }) }}>배정하기</Button>
      </Card>
      <Card>
        <CardHead title="배정된 코스" sub={`종료일이 지난 배정은 학생 화면에서 자동으로 사라지고, 기록은 남아요. 오늘 ${fmtDay(today)}`} />
        <table className="w-full text-[14px]">
          <thead><tr className="text-left text-muted text-[12px] border-y border-line"><th className="px-5 py-2 font-medium">반</th><th className="py-2 font-medium">코스</th><th className="py-2 font-medium">기간</th><th className="py-2 font-medium">여는 방법</th><th className="py-2 font-medium">상태</th><th /></tr></thead>
          <tbody>
            {list.map(({ c, k, co }) => {
              const pl = co ? [...co.lessons].sort((a, b) => a.week - b.week) : []
              const dates = sessionDates(c.start, k?.slots, pl.length, c.skips ?? [])
              const now = co ? pl.filter(l => lessonOpen(c, k, co, l.id, today)).length : 0
              return (<Fragment key={c.id}>
                <tr className="border-b border-line/60">
                  <td className="px-5 py-2.5 font-medium">{k?.name ?? '삭제된 반'}<span className="block text-[12px] font-normal text-muted">학생 {s.enrollments.filter(e => e.classId === c.classId && (!e.end || e.end >= today)).length}명</span></td>
                  <td>{co?.title}<span className="block text-[12px] text-muted">{now}/{pl.length}주차 열림</span></td>
                  <td className="text-muted">{c.start} ~ {c.end}</td>
                  <td><Select className="h-8 text-[13px]" value={c.openMode} onChange={e => assignCourse({ classId: c.classId, courseId: c.courseId, start: c.start, end: c.end, openMode: e.target.value as ClassCourse['openMode'], skips: c.skips })}>
                    <option value="auto">수업 요일마다 자동</option><option value="taught">선생님이 열 때만</option><option value="all">전체 공개</option></Select></td>
                  <td>{c.end < today ? <Pill>종료됨</Pill> : c.start > today ? <Pill tone="accent">예정</Pill> : <Pill tone="good">진행 중</Pill>}</td>
                  <td className="pr-4 text-right whitespace-nowrap">
                    {c.openMode === 'auto' && <Button size="sm" variant="ghost" onClick={() => setOpenId(openId === c.id ? null : c.id)}>일정</Button>}
                    <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => { if (confirm('배정을 해제할까요? 학생 기록은 남아요.')) removeAssignment(c.id) }}>해제</Button>
                  </td>
                </tr>
                {openId === c.id && co && (
                  <tr className="border-b border-line/60 bg-sunken/50"><td colSpan={6} className="px-5 py-3">
                    <div className="text-[12px] text-muted mb-2">휴강하는 날을 누르면 그 주는 건너뛰고 뒤 주차가 한 주씩 밀려요. 다시 누르면 되돌려요.</div>
                    <div className="flex flex-wrap gap-1.5">
                      {pl.map((l, i) => <span key={l.id} className={`px-2.5 py-1 rounded-lg text-[12.5px] border ${dates[i] && dates[i] <= today ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-line bg-surface'}`}><b>{l.week}주차</b> {dates[i] ? fmtDay(dates[i]) : '기간 밖'}
                        {dates[i] && dates[i] > today && <button className="ml-1.5 text-rose-600 hover:underline" onClick={() => assignCourse({ classId: c.classId, courseId: c.courseId, start: c.start, end: c.end, openMode: c.openMode, skips: [...(c.skips ?? []), dates[i]] })}>휴강</button>}</span>)}
                      {(c.skips ?? []).map(d => <span key={d} className="px-2.5 py-1 rounded-lg text-[12.5px] border border-dashed border-rose-300 text-rose-700">{fmtDay(d)} 휴강 <button className="ml-1 underline" onClick={() => assignCourse({ classId: c.classId, courseId: c.courseId, start: c.start, end: c.end, openMode: c.openMode, skips: (c.skips ?? []).filter(x => x !== d) })}>되돌리기</button></span>)}
                    </div>
                  </td></tr>
                )}
              </Fragment>)
            })}
          </tbody>
        </table>
      </Card>
    </div>
  )
}

/** 12주차 한 줄: 날짜·상태·완주 인원을 칸마다 보여주고, 눌러서 그 주차로 이동 */
function WeekStrip({ info, lessonId, onPick, studs }: { info: CCInfo; lessonId?: string; onPick: (id: string) => void; studs: string[] }) {
  const s = useStore()
  return (
    <div className="border-t border-line px-4 py-3 grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(info.lessons.length, 12)}, minmax(0, 1fr))` }}>
      {info.lessons.map(l => {
        const sel = l.id === lessonId, isLive = info.cc.live?.lessonId === l.id, open = info.opened.has(l.id), cur = info.current?.id === l.id
        const date = info.plan.get(l.id)
        const done = studs.filter(id => getProgress(s, id, l.id)?.doneAt).length
        return (
          <button key={l.id} onClick={() => onPick(l.id)} title={`${l.week}주차 · ${l.title}`}
            className={`relative text-left rounded-lg px-2 py-1.5 border transition-colors ${sel ? 'border-accent bg-accent-soft' : 'border-transparent hover:bg-sunken'} ${!open && !sel ? 'opacity-55' : ''}`}>
            <div className="flex items-center gap-1"><b className="text-[13px]">{l.week}주</b>{isLive ? <span className="w-1.5 h-1.5 rounded-full bg-bad" /> : cur ? <span className="text-[10px] font-bold text-accent">이번</span> : null}</div>
            <div className="text-[11px] text-faint truncate">{date ? fmtDay(date) : open ? '열림' : '잠김'}</div>
            <div className="mt-1 h-1 rounded-full bg-sunken overflow-hidden"><div className="h-full bg-accent" style={{ width: `${studs.length ? done / studs.length * 100 : 0}%`, opacity: open ? 1 : 0.4 }} /></div>
          </button>
        )
      })}
      {(() => { const l = info.lessons.find(x => x.id === lessonId); return l ? <div className="col-span-full text-[13px] text-muted pt-1">선택: <b className="text-ink">{l.week}주차 · {l.title}</b>{info.plan.get(l.id) ? ` · ${fmtDay(info.plan.get(l.id)!)} 오픈` : ''} · 완주 {studs.filter(id => getProgress(s, id, l.id)?.doneAt).length}/{studs.length}명</div> : null })()}
    </div>
  )
}

/** 서버 저장에 실패해 사라질 뻔한 코스를 이 기기 보관함에서 되살리기 */
function UnsavedCourses() {
  const s = useStore()
  const [list, setList] = useState(pendingCourses())
  useEffect(() => onPendingCourses(() => setList(pendingCourses())), [])
  if (!list.length) return null
  return (
    <Card className="p-4 mb-4 border-warn/50 bg-warn/5 flex flex-wrap items-center gap-3">
      <div className="flex-1 min-w-[260px]">
        <b className="text-[15px]">서버에 저장되지 못한 코스 {list.length}개가 이 컴퓨터에 남아 있어요</b>
        <div className="text-[13px] text-muted mt-0.5">「{list.map(c => c.title).join('」, 「')}」 — 되살리면 서버에 다시 저장해요.</div>
      </div>
      <Button onClick={() => { if (confirm('보관된 코스를 버릴까요? 되돌릴 수 없어요.')) discardBackupCourses() }}>버리기</Button>
      <Button variant="primary" onClick={() => { const n = restoreBackupCourses(); s.toast({ title: `코스 ${n}개를 되살렸어요`, body: '서버에 저장하는 중이에요', tone: 'good' }) }}>되살리기</Button>
    </Card>
  )
}
