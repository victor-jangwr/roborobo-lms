// 단말기 매출 대조: VAN 가맹점 포털에서 받은 매출 파일을 올리면 LMS 카드 수납과 자동으로 맞춰 보고,
// 빠진 결제는 학생을 골라 바로 수납으로 기록해요.
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button, Card, CardHead, Field, Pill, Select } from '../components/ui'
import { paidOf } from '../lib/derive'
import { CATEGORY_LABEL, invoiceCategory } from '../lib/seed'
import { invoiceTotal, useStore } from '../lib/store'
import { cls, fmtMonth, won } from '../lib/util'
import { guessCols, matchSales, readSheet, toRows, type ColMap, type VanRow } from '../lib/vanSales'

const LABEL: Record<keyof ColMap, string> = { date: '거래 날짜', time: '시간', amount: '금액', approval: '승인번호', issuer: '카드사', status: '승인/취소 구분' }

export default function Reconcile() {
  const db = useStore(s => s)
  const toast = useStore(s => s.toast), add = useStore(s => s.addPayment)
  const fileRef = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: Record<string, unknown>[] } | null>(null)
  const [cols, setCols] = useState<ColMap>({})
  const [err, setErr] = useState('')

  const van = useMemo(() => (file ? toRows(file.rows, cols) : []), [file, cols])
  const res = useMemo(() => (van.length ? matchSales(van, db.payments) : null), [van, db.payments])
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0)

  const open = async (f: File) => {
    setErr('')
    try { const r = await readSheet(f); setFile({ name: f.name, ...r }); setCols(guessCols(r.headers)) }
    catch (e) { setErr(`파일을 읽지 못했어요: ${(e as Error).message}`) }
  }
  const confirmMatched = () => {
    if (!res) return
    const ids = new Map(res.matched.filter(m => !m.ambiguous).map(m => [m.pay.id, m.van]))
    useStore.setState(s => ({ payments: s.payments.map(p => { const v = ids.get(p.id); return v ? { ...p, card: { ...p.card, matched: true, ...(v.approval && !p.card?.approval ? { approval: v.approval } : {}), ...(v.issuer && !p.card?.issuer ? { issuer: v.issuer } : {}) } } : p }) }))
    toast({ title: `${ids.size}건에 '단말기 확인됨' 표시를 했어요`, body: res.matched.length > ids.size ? `확인 필요한 ${res.matched.length - ids.size}건은 그대로 뒀어요` : undefined, tone: 'good' })
  }

  return (
    <div className="grid gap-4">
      <Card className="p-5">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0"><FileSpreadsheet size={22} /></div>
          <div className="flex-1 text-[13.5px] leading-relaxed">
            <p className="text-[15px] font-semibold">카드 단말기 매출과 LMS 수납 맞춰 보기</p>
            <p className="text-muted mt-0.5">단말기 회사(VAN) 가맹점 사이트에서 <b>카드 매출 내역</b>을 엑셀·CSV로 내려받아 올려 주세요. 승인번호 → 같은 금액·날짜 순서로 자동으로 맞추고, <b>LMS에 안 적힌 결제</b>를 찾아 바로 기록할 수 있어요.</p>
            <p className="text-[12px] text-faint mt-1">예: KIS·나이스·KICC·KSNET·토스플레이스 가맹점 포털 → 매출 조회 → 엑셀 다운로드. 파일은 이 화면에서만 읽고 저장하지 않아요.</p>
          </div>
          <Button variant="primary" icon={<Upload size={15} />} onClick={() => fileRef.current?.click()}>매출 파일 올리기</Button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void open(f) }} />
        </div>
        {err && <p className="text-[13px] text-bad mt-3">{err}</p>}
        {file && (
          <div className="mt-4 pt-4 border-t border-line">
            <div className="text-[13px] mb-2"><b>{file.name}</b> <span className="text-muted">· {file.rows.length}줄 · 열을 잘못 찾았으면 고쳐 주세요</span></div>
            <div className="grid grid-cols-6 gap-2">
              {(Object.keys(LABEL) as (keyof ColMap)[]).map(k => (
                <Field key={k} label={`${LABEL[k]}${k === 'date' || k === 'amount' ? ' *' : ''}`} error={(k === 'date' || k === 'amount') && !cols[k] ? '필수' : undefined}>
                  <Select className="h-9 text-[13px]" value={cols[k] ?? ''} onChange={e => setCols({ ...cols, [k]: e.target.value || undefined })}>
                    <option value="">{k === 'date' || k === 'amount' ? '골라 주세요' : '없음'}</option>
                    {file.headers.map(h => <option key={h} value={h}>{h}</option>)}
                  </Select>
                </Field>
              ))}
            </div>
          </div>
        )}
      </Card>

      {file && !res && <Card className="p-6 text-center text-[14px] text-muted">날짜와 금액 열을 고르면 결과가 나와요.</Card>}

      {res && <>
        <div className="grid grid-cols-4 gap-3">
          <Kpi label={`단말기 매출 (${res.from.slice(5)} ~ ${res.to.slice(5)})`} value={won(sum(van.map(v => v.amount)))} sub={`${van.length}건 · 취소 건 제외`} />
          <Kpi label="LMS와 맞음" value={`${res.matched.length}건`} sub={`${won(sum(res.matched.map(m => m.van.amount)))}${res.matched.some(m => m.ambiguous) ? ` · 확인 필요 ${res.matched.filter(m => m.ambiguous).length}` : ''}`} tone="good" />
          <Kpi label="LMS에 안 적힌 결제" value={`${res.vanOnly.length}건`} sub={won(sum(res.vanOnly.map(v => v.amount)))} tone={res.vanOnly.length ? 'bad' : 'good'} />
          <Kpi label="단말기에 없는 LMS 카드 수납" value={`${res.lmsOnly.length}건`} sub={won(sum(res.lmsOnly.map(p => p.amount)))} tone={res.lmsOnly.length ? 'warn' : 'good'} />
        </div>

        <Card>
          <CardHead title="LMS에 안 적힌 결제" sub="학생을 고르면 그 날짜·금액·승인번호로 수납이 기록돼요. 같은 금액이 남은 청구서를 먼저 보여 줘요." />
          {res.vanOnly.length === 0 ? <p className="px-5 pb-5 text-[14px] text-good flex items-center gap-1.5"><CheckCircle2 size={16} />빠진 결제가 없어요</p> : (
            <div className="divide-y divide-line/70">
              {res.vanOnly.map(v => <Missing key={v.i} v={v} onRecord={(invId) => {
                add(invId, v.amount, 'card', `${v.issuer ? `${v.issuer} ` : ''}단말기 (매출 대조)`, v.date, { card: { ...(v.issuer ? { issuer: v.issuer } : {}), ...(v.approval ? { approval: v.approval } : {}), matched: true } })
                const inv = db.invoices.find(i => i.id === invId), st = db.students.find(s => s.id === inv?.studentId)
                toast({ title: `${st?.name ?? ''} ${won(v.amount)} 수납으로 기록했어요`, tone: 'good' })
              }} />)}
            </div>
          )}
        </Card>

        {res.lmsOnly.length > 0 && <Card>
          <CardHead title="단말기 매출에 없는 LMS 카드 수납" sub="날짜·금액을 잘못 적었거나, 다른 단말기로 받았거나, 결제가 취소됐을 수 있어요. 수납 화면에서 확인해 주세요." />
          <div className="divide-y divide-line/70">
            {res.lmsOnly.map(p => { const inv = db.invoices.find(i => i.id === p.invoiceId), st = db.students.find(s => s.id === inv?.studentId); return (
              <div key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-[14px]"><AlertTriangle size={15} className="text-warn" /><span className="num text-muted w-24">{p.paidAt}</span><span className="font-medium w-24">{st?.name}</span><span className="flex-1 text-muted truncate">{inv && `${fmtMonth(inv.month)} ${CATEGORY_LABEL[invoiceCategory(db, inv)]}`} {p.note}</span><span className="num font-semibold">{won(p.amount)}</span></div>
            ) })}
          </div>
        </Card>}

        {res.matched.length > 0 && <Card>
          <CardHead title={`맞춘 결제 ${res.matched.length}건`} sub={res.matched.some(m => m.ambiguous) ? '같은 날 같은 금액이 여러 건이면 누구 결제인지 확실하지 않아요. 수납할 때 승인번호를 적어 두면 정확하게 맞춰져요.' : '수납할 때 승인번호를 적어 두면 더 정확하게 맞춰져요.'} right={<Button size="sm" onClick={confirmMatched}>확실한 건 '단말기 확인됨' 표시</Button>} />
          <div className="divide-y divide-line/70 max-h-[320px] overflow-auto">
            {res.matched.map(({ van: v, pay: p, how, ambiguous }) => { const inv = db.invoices.find(i => i.id === p.invoiceId), st = db.students.find(s => s.id === inv?.studentId); return (
              <div key={p.id} className="flex items-center gap-3 px-5 py-2 text-[13.5px]">{how === 'approval' ? <CheckCircle2 size={15} className="text-good" /> : <AlertTriangle size={15} className={ambiguous ? 'text-warn' : 'text-faint'} />}<span className="num text-muted w-24">{v.date}</span><span className="font-medium w-24">{st?.name}</span><span className="flex-1 text-muted">{v.issuer}{v.approval && ` · 승인 ${v.approval}`}</span>{how === 'approval' ? <Pill tone="good">승인번호 일치</Pill> : <Pill tone={ambiguous ? 'warn' : 'neutral'}>{ambiguous ? '같은 금액 여러 건 · 확인 필요' : '금액·날짜로 추정'}</Pill>}{p.card?.matched && <Pill tone="good">표시됨</Pill>}<span className="num font-semibold">{won(v.amount)}</span></div>
            ) })}
          </div>
        </Card>}
      </>}
    </div>
  )
}

function Kpi({ label, value, sub, tone }: { label: string; value: string; sub: string; tone?: 'good' | 'bad' | 'warn' }) {
  return <Card className="p-4"><p className="text-[12px] text-muted">{label}</p><p className={cls('text-[22px] font-bold num mt-0.5', tone === 'good' && 'text-good', tone === 'bad' && 'text-bad', tone === 'warn' && 'text-warn')}>{value}</p><p className="text-[12px] text-faint num">{sub}</p></Card>
}

function Missing({ v, onRecord }: { v: VanRow; onRecord: (invoiceId: string) => void }) {
  const db = useStore(s => s)
  const open = db.invoices.map(i => ({ i, remain: invoiceTotal(i) - paidOf(db, i), st: db.students.find(s => s.id === i.studentId) })).filter(x => x.remain > 0 && x.st)
  const exact = open.filter(x => x.remain === v.amount)
  const rest = open.filter(x => x.remain !== v.amount).sort((a, b) => (a.st!.name < b.st!.name ? -1 : 1))
  const [pick, setPick] = useState(exact.length === 1 ? exact[0].i.id : '')
  return (
    <div className="flex items-center gap-3 px-5 py-3 text-[14px]">
      <span className="num text-muted w-24">{v.date}</span>
      <span className="w-28 text-muted truncate">{v.issuer ?? '카드'}{v.approval && <span className="block text-[11px] text-faint">승인 {v.approval}</span>}</span>
      <span className="num font-bold w-24">{won(v.amount)}</span>
      <Select className="flex-1 h-9 text-[13px]" value={pick} onChange={e => setPick(e.target.value)}>
        <option value="">어느 학생 결제인가요? {exact.length ? `(같은 금액 미납 ${exact.length}명)` : ''}</option>
        {exact.length > 0 && <optgroup label="같은 금액이 남은 청구서">{exact.map(x => <option key={x.i.id} value={x.i.id}>{x.st!.name} · {fmtMonth(x.i.month)} {CATEGORY_LABEL[invoiceCategory(db, x.i)]} · 남은 {won(x.remain)}</option>)}</optgroup>}
        <optgroup label="다른 미납 청구서">{rest.map(x => <option key={x.i.id} value={x.i.id}>{x.st!.name} · {fmtMonth(x.i.month)} {CATEGORY_LABEL[invoiceCategory(db, x.i)]} · 남은 {won(x.remain)}</option>)}</optgroup>
      </Select>
      <Button size="sm" variant="primary" disabled={!pick} onClick={() => onRecord(pick)}>수납 기록</Button>
    </div>
  )
}
