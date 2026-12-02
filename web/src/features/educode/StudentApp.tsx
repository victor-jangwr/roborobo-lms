import { AnimatePresence, motion } from 'framer-motion'
import { Award, Check, ChevronRight, Lock, LogOut, Moon, Play, ShoppingBag, Sparkles, Sun, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { fmtDay } from './schedule'
import { cloudLoad, cloudLogin, cloudLogout, startCloudLearn } from './cloudLearn'
import { useStore } from '../../lib/store'
import { isCloud } from '../../lib/cloud'
import './learn.css'
import { adoptPet, buy, coopGauge, getProgress, learnerOf, myCourses, setTheme, studentLogin, toggleEquip, useLearnSession, type MyCourse } from './actions'
import { PETS, SHOP, levelOf, stageOf } from './content'
import Player from './Player'
import type { Lesson } from './types'

/** 보너스 문제를 뺀 기본 스텝 수 */
const coreLen = (l: { steps: { bonus?: boolean }[] }) => Math.max(1, l.steps.filter(st => !st.bonus).length)
import { Bar, PetAvatar } from './widgets'

const ease = [0.22, 1, 0.36, 1] as const

export const isLearnLink = () => /[?&]learn\b/.test(location.search)

export default function StudentApp() {
  const sid = useLearnSession(s => s.studentId)
  const setSid = useLearnSession(s => s.set)
  const s = useStore()
  const student = s.students.find(x => x.id === sid)
  const learner = sid ? learnerOf(s, sid) : null
  const theme = learner?.theme ?? 'midnight'
  const [open, setOpen] = useState<{ mc: MyCourse; lesson: Lesson } | null>(null)
  const [cert, setCert] = useState<string | null>(null)
  const [ready, setReady] = useState(!isCloud || !sid)
  useEffect(() => { if (isCloud && sid) void cloudLoad().then(ok => { if (!ok) setSid(null); setReady(true) }) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sid && ready) return startCloudLearn(sid) }, [sid, ready])

  let body
  if (!ready) body = <div className="min-h-screen flex items-center justify-center text-[15px]" style={{ color: 'var(--ec-muted)' }}>내 수업을 불러오는 중…</div>
  else if (!sid || !student) body = <Login onIn={(id) => { setReady(true); setSid(id) }} />
  else if (!learner?.pet) body = <AdoptPet studentId={sid} name={student.name} />
  else if (open) body = <Player studentId={sid} mc={open.mc} lesson={open.lesson} onExit={() => setOpen(null)} onCert={setCert} />
  else body = <Home studentId={sid} onOpen={(mc, lesson) => setOpen({ mc, lesson })} onLogout={() => { cloudLogout(); setSid(null); setOpen(null) }} onCert={setCert} />

  return (
    <div className={`ec ${theme === 'ivory' ? 'ivory' : ''}`}>
      {body}
      <AnimatePresence>{cert && sid && <Certificate no={cert} studentId={sid} onClose={() => setCert(null)} />}</AnimatePresence>
    </div>
  )
}

function Login({ onIn }: { onIn: (id: string) => void }) {
  const [name, setName] = useState('')
  const [pin, setPin] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const academy = useStore(s => s.settings.academyName)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    const r = isCloud ? await cloudLogin(name, pin) : studentLogin(name, pin)
    setBusy(false)
    if (r.ok) onIn(r.id); else { setErr(r.msg); setPin('') }
  }
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <motion.form onSubmit={submit} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="ec-panel w-full max-w-[440px] p-10">
        <div className="w-12 h-12 rounded-2xl ec-grad mb-6" style={{ boxShadow: '0 10px 30px color-mix(in srgb, var(--ec-b) 40%, transparent)' }} />
        <div className="text-[13px] font-semibold tracking-[0.12em]" style={{ color: 'var(--ec-muted)' }}>EDUCODE</div>
        <h1 className="text-[30px] font-bold mt-1 mb-2">오늘도 코딩하러 왔군요</h1>
        <p className="text-[15px] mb-8" style={{ color: 'var(--ec-sub)' }}>출석할 때 쓰는 이름과 PIN 4자리로 들어와요.</p>
        <label className="block mb-4"><span className="text-[13px] font-semibold" style={{ color: 'var(--ec-muted)' }}>이름</span>
          <input className="ec-input mt-2" value={name} onChange={e => setName(e.target.value)} autoComplete="off" placeholder="예: 김민준" /></label>
        <label className="block mb-2"><span className="text-[13px] font-semibold" style={{ color: 'var(--ec-muted)' }}>PIN 4자리</span>
          <input className="ec-input ec-mono mt-2 tracking-[0.5em]" value={pin} onChange={e => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" type="password" placeholder="••••" /></label>
        {err && <div className="text-[14px] mt-3" style={{ color: 'var(--ec-bad)' }}>{err}</div>}
        <button className="ec-btn ec-btn-primary w-full mt-6 h-[52px]" disabled={!name || pin.length < 4 || busy}>{busy ? '확인 중…' : '들어가기'} <ChevronRight size={18} /></button>
        <p className="text-[12px] mt-6 text-center" style={{ color: 'var(--ec-faint)' }}>{academy} · {isCloud ? '서버 연결됨' : '미리보기 모드 (이 기기에 저장)'}</p>
      </motion.form>
    </div>
  )
}

function AdoptPet({ studentId, name }: { studentId: string; name: string }) {
  const [pick, setPick] = useState<string | null>(null)
  const [pname, setPname] = useState('')
  const sel = PETS.find(p => p.id === pick)
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="ec-panel w-full max-w-[1000px] p-10">
        <div className="text-[13px] font-semibold ec-text-accent">{name} 학생, 환영해요</div>
        <h1 className="text-[30px] font-bold mt-1">함께 성장할 코딩 펫의 알을 골라요</h1>
        <p className="text-[15px] mt-2 mb-8" style={{ color: 'var(--ec-sub)' }}>미션을 해결하며 경험치를 모으면 알이 깨어나고, 레벨이 오를수록 멋지게 또는 예쁘게 진화해요.</p>
        {(['cool', 'cute'] as const).map(line => (
          <div key={line} className="mb-6">
            <div className="text-[13px] font-semibold mb-3" style={{ color: 'var(--ec-muted)' }}>{line === 'cool' ? '멋진 라인' : '예쁜 라인'}</div>
            <div className="grid grid-cols-8 gap-3">
              {PETS.filter(p => p.line === line).map(p => (
                <button key={p.id} onClick={() => setPick(p.id)} className="flex flex-col items-center gap-2 p-3 rounded-2xl transition-all" style={{ border: `1.5px solid ${pick === p.id ? 'var(--ec-a)' : 'var(--ec-line)'}`, background: pick === p.id ? 'var(--ec-goal)' : 'transparent' }}>
                  <PetAvatar species={p.id} level={5} size={52} />
                  <span className="text-[14px] font-semibold">{p.name}</span>
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="flex items-end gap-4 mt-4">
          <label className="flex-1"><span className="text-[13px] font-semibold" style={{ color: 'var(--ec-muted)' }}>펫 이름 {sel && <span style={{ color: 'var(--ec-faint)' }}>· 전설이 되면 「{sel.legend}」</span>}</span>
            <input className="ec-input mt-2" value={pname} onChange={e => setPname(e.target.value.slice(0, 10))} placeholder={sel ? `예: 꼬마 ${sel.name}` : '먼저 알을 골라요'} /></label>
          <button className="ec-btn ec-btn-primary h-[52px] px-8" disabled={!pick} onClick={() => adoptPet(studentId, pick!, pname.trim() || sel!.name)}>이 알로 시작하기 <Sparkles size={16} /></button>
        </div>
      </motion.div>
    </div>
  )
}

function Home({ studentId, onOpen, onLogout, onCert }: { studentId: string; onOpen: (mc: MyCourse, l: Lesson) => void; onLogout: () => void; onCert: (no: string) => void }) {
  const s = useStore()
  const st = s.students.find(x => x.id === studentId)!
  const learner = learnerOf(s, studentId)
  const lv = levelOf(learner.xp)
  const stage = stageOf(lv.level)
  const pet = PETS.find(p => p.id === learner.pet?.species)
  const courses = myCourses(s, studentId)
  const [shop, setShop] = useState(false)
  // 이어하기: 열린 차시 중 끝나지 않은 첫 차시
  const cont = courses.flatMap(mc => mc.course.lessons.filter(l => mc.open(l.id) && !getProgress(s, studentId, l.id)?.doneAt).map(l => ({ mc, l })))[0]
  const contProg = cont && getProgress(s, studentId, cont.l.id)
  return (
    <div className="min-h-screen">
      <header className="h-[68px] flex items-center gap-4 px-8 border-b" style={{ borderColor: 'var(--ec-line)', background: 'color-mix(in srgb, var(--ec-bg) 50%, transparent)', backdropFilter: 'blur(14px)' }}>
        <div className="w-9 h-9 rounded-xl ec-grad" />
        <div className="text-[13px] font-semibold tracking-[0.12em]" style={{ color: 'var(--ec-muted)' }}>EDUCODE</div>
        <div className="flex-1" />
        <span className="ec-chip" style={{ background: 'color-mix(in srgb, var(--ec-a) 14%, transparent)', color: 'var(--ec-accent-text)' }}>● {learner.coins.toLocaleString()} 코인</span>
        <button className="ec-btn ec-btn-ghost h-10" onClick={() => setShop(true)}><ShoppingBag size={16} /> 상점</button>
        <button className="ec-btn ec-btn-ghost h-10" onClick={() => setTheme(studentId, learner.theme === 'ivory' ? 'midnight' : 'ivory')}>{learner.theme === 'ivory' ? <><Moon size={16} /> 미드나잇</> : <><Sun size={16} /> 아이보리</>}</button>
        <button className="ec-btn ec-btn-ghost h-10" onClick={onLogout}><LogOut size={16} /> 나가기</button>
      </header>
      <main className="max-w-[1240px] mx-auto px-8 py-8 grid gap-6" style={{ gridTemplateColumns: 'minmax(0,1fr) 340px' }}>
        <div className="flex flex-col gap-6 min-w-0">
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease }} className="ec-panel p-8 relative overflow-hidden">
            <div className="text-[14px]" style={{ color: 'var(--ec-sub)' }}>{st.name} 학생, 반가워요</div>
            {cont ? <>
              <h1 className="text-[32px] font-bold mt-1 leading-tight">{cont.l.week}주차 · {cont.l.title}</h1>
              <p className="text-[16px] mt-2" style={{ color: 'var(--ec-sub)' }}>{cont.l.summary}</p>
              <div className="flex items-center gap-4 mt-6">
                <button className="ec-btn ec-btn-primary h-[52px] px-8 text-[16px]" onClick={() => onOpen(cont.mc, cont.l)}><Play size={18} /> {contProg ? '이어하기' : '수업 시작하기'}</button>
                <div className="w-[220px]"><div className="text-[12px] mb-1.5" style={{ color: 'var(--ec-muted)' }}>진행 {Math.min(contProg?.current ?? 0, coreLen(cont.l))} / {coreLen(cont.l)} 스텝</div><Bar pct={Math.min(1, (contProg?.current ?? 0) / coreLen(cont.l))} /></div>
                {cont.mc.cc.live?.lessonId === cont.l.id && <span className="ec-chip" style={{ background: 'color-mix(in srgb, var(--ec-b) 18%, transparent)', color: 'var(--ec-b)' }}>● 지금 라이브 수업 중</span>}
              </div>
            </> : <>
              <h1 className="text-[28px] font-bold mt-1">{courses.length ? '열린 수업을 모두 마쳤어요! 다음 수업을 기다려요' : '아직 배정된 수업이 없어요'}</h1>
              {!courses.length && <p className="text-[14px] mt-2" style={{ color: 'var(--ec-muted)' }}>{(() => {
                const mine = s.enrollments.filter(e => e.studentId === studentId && (!e.end || e.end >= s.clock.date)).map(e => s.classes.find(k => k.id === e.classId)?.name).filter(Boolean)
                return mine.length ? `내 반: ${mine.join(', ')} · 선생님이 이 반에 코스를 배정하면 여기에 나와요` : '아직 반에 등록되지 않았어요. 선생님께 말씀해 주세요'
              })()}</p>}
            </>}
          </motion.section>

          {courses.map((mc, ci) => {
            const g = coopGauge(s, mc.cc)
            return (
              <motion.section key={mc.cc.id} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease, delay: 0.06 * (ci + 1) }} className="ec-panel p-7">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[12px] font-semibold tracking-[0.08em] ec-text-accent">{mc.course.badge.name}</div>
                    <h2 className="text-[22px] font-bold mt-1">{mc.course.title} <span className="text-[14px] font-normal" style={{ color: 'var(--ec-muted)' }}>· {mc.className}</span></h2>
                  </div>
                  {mc.daysLeft <= 7 && <span className="ec-chip" style={{ background: 'color-mix(in srgb, var(--ec-bad) 12%, transparent)', color: 'var(--ec-bad)' }}>D-{mc.daysLeft} 수업 종료</span>}
                </div>
                <div className="mt-4 mb-5 p-4 rounded-2xl flex items-center gap-4" style={{ background: 'color-mix(in srgb, var(--ec-ink) 4%, transparent)' }}>
                  <span className="text-[13px] whitespace-nowrap">반 협동 게이지</span>
                  <div className="flex-1"><Bar pct={g.pct} h={8} /></div>
                  <span className="text-[13px] ec-mono">{Math.round(g.pct * 100)}%</span>
                </div>
                <div className="flex flex-col gap-2">
                  {mc.course.lessons.map(l => {
                    const p = getProgress(s, studentId, l.id), isOpen = mc.open(l.id)
                    return (
                      <button key={l.id} disabled={!isOpen} onClick={() => onOpen(mc, l)} className="flex items-center gap-4 p-4 rounded-2xl text-left transition-all disabled:opacity-60" style={{ border: '1px solid var(--ec-line)' }}>
                        <span className={p?.doneAt ? 'ec-grad' : ''} style={{ width: 40, height: 40, borderRadius: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', background: p?.doneAt ? undefined : 'color-mix(in srgb, var(--ec-ink) 6%, transparent)', color: p?.doneAt ? 'var(--ec-on-accent)' : 'var(--ec-sub)', fontWeight: 700 }}>{p?.doneAt ? <Check size={18} /> : isOpen ? l.week : <Lock size={16} />}</span>
                        <span className="flex-1 min-w-0"><span className="block text-[16px] font-semibold">{l.week}주차 · {l.title}</span><span className="block text-[13px] mt-0.5" style={{ color: 'var(--ec-muted)' }}>{isOpen ? l.summary : mc.openOn(l.id) ? `${fmtDay(mc.openOn(l.id)!)}에 열려요` : '선생님과 수업한 뒤에 열려요'}</span></span>
                        {isOpen && <span className="text-[13px]" style={{ color: 'var(--ec-muted)' }}>{p?.doneAt ? '완주' : p ? `${Math.min(p.current, coreLen(l))}/${coreLen(l)}` : '시작 전'}</span>}
                        {isOpen && <ChevronRight size={18} style={{ color: 'var(--ec-faint)' }} />}
                      </button>
                    )
                  })}
                </div>
              </motion.section>
            )
          })}
        </div>

        <aside className="flex flex-col gap-6">
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease, delay: 0.1 }} className="ec-panel p-7 flex flex-col items-center text-center">
            <div className="text-[12px] font-semibold tracking-[0.08em]" style={{ color: 'var(--ec-muted)' }}>MY PET</div>
            <div className="my-5"><PetAvatar species={learner.pet?.species} level={lv.level} size={120} equipped={learner.equipped} /></div>
            <div className="text-[20px] font-bold">{learner.pet?.name}</div>
            <div className="text-[13px] mt-1" style={{ color: 'var(--ec-muted)' }}>{pet?.name} · {stage.name} 단계 {stage.name === '알' && '· Lv 5에 부화해요'}</div>
            <div className="w-full mt-5">
              <div className="flex justify-between text-[13px] mb-1.5"><b className="text-[22px] num">Lv {lv.level}</b><span style={{ color: 'var(--ec-muted)' }}>{lv.into} / {lv.need} XP</span></div>
              <Bar pct={lv.pct} h={8} />
            </div>
          </motion.section>
          <section className="ec-panel p-7">
            <div className="text-[12px] font-semibold tracking-[0.08em] mb-4" style={{ color: 'var(--ec-muted)' }}>배지 · 수료증</div>
            {learner.certs.length ? learner.certs.map(c => {
              const co = s.courses.find(x => x.id === c.courseId)
              return <button key={c.no} onClick={() => onCert(c.no)} className="w-full flex items-center gap-3 p-3 rounded-2xl text-left" style={{ background: 'var(--ec-goal)', border: '1px solid var(--ec-line-2)' }}>
                <span className="ec-grad w-11 h-11 rounded-full flex items-center justify-center" style={{ color: 'var(--ec-on-accent)' }}><Award size={20} /></span>
                <span><span className="block text-[14px] font-semibold">{co?.badge.name}</span><span className="block text-[12px]" style={{ color: 'var(--ec-muted)' }}>{c.at} 수료 · 수료증 보기</span></span>
              </button>
            }) : <p className="text-[14px]" style={{ color: 'var(--ec-muted)' }}>과정을 모두 마치면 배지와 내 이름이 적힌 수료증을 받아요.</p>}
          </section>
        </aside>
      </main>
      <AnimatePresence>{shop && <Shop studentId={studentId} onClose={() => setShop(false)} />}</AnimatePresence>
    </div>
  )
}

function Shop({ studentId, onClose }: { studentId: string; onClose: () => void }) {
  const s = useStore()
  const l = learnerOf(s, studentId)
  const lv = levelOf(l.xp).level
  const [msg, setMsg] = useState('')
  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-6" style={{ background: 'rgba(5,8,18,.55)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div className="ec-panel ec-modal w-full max-w-[760px] p-8" initial={{ y: 16, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: 10 }} transition={{ duration: 0.3, ease }} onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <div><h2 className="text-[24px] font-bold">상점</h2><p className="text-[14px] mt-1" style={{ color: 'var(--ec-muted)' }}>코인으로 펫과 에디터를 꾸며요. 레벨이 오르면 새 아이템이 열려요.</p></div>
          <div className="flex items-center gap-3"><span className="ec-chip ec-text-accent" style={{ background: 'var(--ec-goal)' }}>● {l.coins} 코인</span><button aria-label="닫기" onClick={onClose} className="w-9 h-9 rounded-full ec-btn-ghost flex items-center justify-center"><X size={16} /></button></div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {SHOP.map(it => {
            const owned = l.owned.includes(it.id), locked = lv < it.minLevel, on = l.equipped.includes(it.id)
            return (
              <div key={it.id} className="p-4 rounded-2xl flex flex-col gap-2" style={{ border: '1px solid var(--ec-line)', opacity: locked ? 0.55 : 1 }}>
                <div className="flex items-center justify-between"><b className="text-[15px]">{it.name}</b>{locked && <Lock size={14} />}</div>
                <div className="text-[13px] flex-1" style={{ color: 'var(--ec-muted)' }}>{it.desc}</div>
                {owned ? <button className={on ? 'ec-btn ec-btn-primary h-9 text-[13px]' : 'ec-btn ec-btn-ghost h-9 text-[13px]'} onClick={() => toggleEquip(studentId, it.id)}>{on ? '착용 중' : '착용하기'}</button>
                  : <button className="ec-btn ec-btn-ghost h-9 text-[13px]" disabled={locked} onClick={() => setMsg(buy(studentId, it.id) ?? `${it.name}을(를) 샀어요!`)}>{locked ? `Lv ${it.minLevel}부터` : `${it.price} 코인`}</button>}
              </div>
            )
          })}
        </div>
        {msg && <div className="mt-4 text-[14px] ec-text-accent">{msg}</div>}
        <p className="text-[12px] mt-5" style={{ color: 'var(--ec-faint)' }}>힌트·정답·잠긴 주차는 코인으로 살 수 없어요.</p>
      </motion.div>
    </motion.div>
  )
}

function Certificate({ no, studentId, onClose }: { no: string; studentId: string; onClose: () => void }) {
  const s = useStore()
  const st = s.students.find(x => x.id === studentId)
  const l = learnerOf(s, studentId)
  const c = l.certs.find(x => x.no === no)
  const course = s.courses.find(x => x.id === c?.courseId)
  const teacher = (() => { const cc = s.classCourses.find(x => x.courseId === c?.courseId && s.enrollments.some(e => e.studentId === studentId && e.classId === x.classId)); const k = s.classes.find(x => x.id === cc?.classId); return s.teachers.find(t => t.id === k?.teacherId)?.name })()
  if (!c || !course || !st) return null
  return (
    <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-6" style={{ background: 'rgba(5,8,18,.6)' }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div initial={{ scale: 0.94, y: 20 }} animate={{ scale: 1, y: 0 }} transition={{ duration: 0.5, ease }} className="flex flex-col items-center gap-4">
        <div className="ec-cert relative bg-[#FBF7EF] text-[#2A2416] w-[820px] max-w-[92vw] aspect-[1.414] p-14 flex flex-col items-center justify-center text-center shadow-2xl" style={{ backgroundImage: `url(${new URL('./art/ivory.webp', import.meta.url).href})`, backgroundSize: 'cover', borderRadius: 8 }}>
          <div className="absolute inset-5 border-2 rounded" style={{ borderColor: '#B98A3E' }} />
          <div className="absolute inset-7 border rounded" style={{ borderColor: '#D9C08A' }} />
          <div className="relative text-[13px] tracking-[0.4em] font-semibold" style={{ color: '#8A5E22' }}>CERTIFICATE OF COMPLETION</div>
          <div className="relative text-[44px] font-bold mt-3 tracking-[0.2em]">수 료 증</div>
          <div className="relative w-24 h-24 rounded-full mt-6 flex items-center justify-center" style={{ background: 'linear-gradient(135deg,#E8C27A,#B98A3E)', boxShadow: '0 8px 24px rgba(140,100,30,.35)' }}><Award size={40} color="#fff" /></div>
          <div className="relative text-[12px] tracking-[0.2em] mt-2 font-semibold" style={{ color: '#8A5E22' }}>{course.badge.name}</div>
          <div className="relative text-[36px] font-bold mt-6">{st.name}</div>
          <p className="relative text-[16px] leading-[1.9] mt-4 max-w-[560px]" style={{ color: '#4A4030' }}>위 학생은 「{course.title}」 과정({course.lessons.length}차시)을 성실히 학습하고<br />모든 미션을 해결하였기에 이 증서를 드립니다.</p>
          <div className="relative flex items-end justify-between w-full max-w-[560px] mt-10 text-[13px]" style={{ color: '#5A4E38' }}>
            <span>수료일 {c.at}</span><span>담당 강사 {teacher ?? '—'}</span><span className="ec-mono">No. {no}</span>
          </div>
          <div className="relative text-[15px] font-semibold mt-6">{s.settings.academyName}</div>
        </div>
        <div className="flex gap-3">
          <button className="ec-btn ec-btn-primary" onClick={() => window.print()}>인쇄 · PDF로 저장</button>
          <button className="ec-btn ec-btn-ghost" style={{ color: '#fff', borderColor: 'rgba(255,255,255,.4)' }} onClick={onClose}>닫기</button>
        </div>
      </motion.div>
    </motion.div>
  )
}
