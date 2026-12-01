// 카드 단말기(VAN) 매출 파일 읽기 + LMS 카드 수납과 맞춰 보기
// VAN사 가맹점 포털(KIS·NICE·KICC·KSNET·토스플레이스 등)에서 내려받은 엑셀/CSV는 회사마다 열 이름이 달라서,
// 머리글을 보고 날짜·금액·승인번호·카드사·승인/취소 열을 자동으로 찾고, 못 찾으면 선생님이 고르게 해요.
import * as XLSX from 'xlsx'
import type { Payment } from './types'

export interface VanRow { i: number; date: string; time?: string; amount: number; approval?: string; issuer?: string; cancel: boolean; raw: Record<string, unknown> }
export interface ColMap { date?: string; time?: string; amount?: string; approval?: string; issuer?: string; status?: string }

const PICK: Record<keyof ColMap, RegExp> = {
  date: /거래\s*일자|승인\s*일자|거래\s*일시|승인\s*일시|매출\s*일자|결제\s*일자|일자|날짜|date/i,
  time: /거래\s*시간|승인\s*시간|시간|time/i,
  amount: /승인\s*금액|거래\s*금액|결제\s*금액|매출\s*금액|합계\s*금액|금액|amount/i,
  approval: /승인\s*번호|approval/i,
  issuer: /발급사|카드사|발행사|매입사|카드\s*종류|카드명|issuer/i,
  status: /거래\s*구분|승인\s*구분|구분|상태|취소\s*여부|status/i,
}

/** 파일 → 행 목록 (한글 CSV는 EUC-KR 도 자동 처리) */
export async function readSheet(file: File): Promise<{ headers: string[]; rows: Record<string, unknown>[] }> {
  const buf = await file.arrayBuffer()
  let wb: XLSX.WorkBook
  if (/\.(csv|txt)$/i.test(file.name)) {
    let text = new TextDecoder('utf-8').decode(buf)
    if (text.includes('�')) text = new TextDecoder('euc-kr').decode(buf)
    wb = XLSX.read(text, { type: 'string', raw: false })
  } else wb = XLSX.read(buf, { type: 'array', cellDates: true })
  const ws = wb.Sheets[wb.SheetNames[0]]
  const grid = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: '' })
  // 머리글 줄 찾기: 금액·일자 단어가 함께 있는 첫 줄 (위에 제목·기간 줄이 있는 파일이 많음)
  let h = grid.findIndex(r => { const t = r.map(String).join('|'); return PICK.amount.test(t) && PICK.date.test(t) })
  if (h < 0) h = 0
  const headers = (grid[h] ?? []).map((x, i) => String(x || `열${i + 1}`).trim())
  const rows = grid.slice(h + 1).filter(r => r.some(c => String(c).trim() !== '')).map(r => Object.fromEntries(headers.map((k, i) => [k, r[i]])))
  return { headers, rows }
}

export function guessCols(headers: string[]): ColMap {
  const used = new Set<string>(), m: ColMap = {}
  for (const k of ['approval', 'amount', 'date', 'time', 'issuer', 'status'] as (keyof ColMap)[]) {
    const h = headers.find(x => !used.has(x) && PICK[k].test(x))
    if (h) { m[k] = h; used.add(h) }
  }
  return m
}

const pad = (n: number) => String(n).padStart(2, '0')
function toDate(v: unknown): string {
  if (v instanceof Date) return `${v.getFullYear()}-${pad(v.getMonth() + 1)}-${pad(v.getDate())}`
  if (typeof v === 'number' && v > 30000 && v < 80000) { const d = XLSX.SSF.parse_date_code(v); return `${d.y}-${pad(d.m)}-${pad(d.d)}` }
  const s = String(v ?? '').trim()
  let m = s.match(/(20\d{2})[-./년\s]*(\d{1,2})[-./월\s]*(\d{1,2})/)
  if (m) return `${m[1]}-${pad(+m[2])}-${pad(+m[3])}`
  m = s.match(/^(\d{2})(\d{2})(\d{2})/)   // 261201
  if (m) return `20${m[1]}-${m[2]}-${m[3]}`
  return ''
}
const toNum = (v: unknown) => { const n = Number(String(v ?? '').replace(/[^\d.-]/g, '')); return Number.isFinite(n) ? Math.round(n) : 0 }
const cleanIssuer = (s: string) => s.replace(/\s+/g, '').replace(/(주식회사|\(주\))/g, '')

export function toRows(rows: Record<string, unknown>[], m: ColMap): VanRow[] {
  const out: VanRow[] = []
  rows.forEach((r, i) => {
    const date = m.date ? toDate(r[m.date]) : ''
    const amt = m.amount ? toNum(r[m.amount]) : 0
    if (!date || !amt) return   // 합계 줄·빈 줄
    const st = m.status ? String(r[m.status] ?? '') : ''
    const cancel = /취소|반품|cancel/i.test(st) || amt < 0
    out.push({ i, date, time: m.time ? String(r[m.time] ?? '') : undefined, amount: Math.abs(amt), approval: m.approval ? String(r[m.approval] ?? '').replace(/\s/g, '') || undefined : undefined, issuer: m.issuer ? cleanIssuer(String(r[m.issuer] ?? '')) || undefined : undefined, cancel, raw: r })
  })
  // 취소 건은 같은 승인번호(없으면 같은 금액)의 승인 건과 짝지어 둘 다 빼기
  const live = out.filter(r => !r.cancel)
  for (const c of out.filter(r => r.cancel)) {
    const k = live.findIndex(r => (c.approval && r.approval === c.approval) || (!c.approval && r.amount === c.amount && r.date <= c.date))
    if (k >= 0) live.splice(k, 1)
  }
  return live
}

const dayDiff = (a: string, b: string) => Math.abs((Date.parse(a) - Date.parse(b)) / 86400000)

export interface MatchResult { matched: { van: VanRow; pay: Payment; how: 'approval' | 'amount'; ambiguous: boolean }[]; vanOnly: VanRow[]; lmsOnly: Payment[]; from: string; to: string }
/** 단말기 매출 ↔ LMS 카드 수납(온라인 결제 제외) 맞추기: 승인번호 → 같은 금액·±1일 */
export function matchSales(van: VanRow[], payments: Payment[]): MatchResult {
  const from = van.reduce((a, r) => (r.date < a ? r.date : a), '9999'), to = van.reduce((a, r) => (r.date > a ? r.date : a), '0000')
  const pool = payments.filter(p => p.method === 'card' && !p.pg && p.paidAt >= addD(from, -1) && p.paidAt <= addD(to, 1))
  const left = new Set(pool.map(p => p.id))
  const matched: MatchResult['matched'] = [], vanOnly: VanRow[] = []
  for (const r of van) {
    const byApproval = r.approval ? pool.find(x => left.has(x.id) && x.card?.approval === r.approval) : undefined
    if (byApproval) { left.delete(byApproval.id); matched.push({ van: r, pay: byApproval, how: 'approval', ambiguous: false }); continue }
    // 승인번호가 서로 다르게 적힌 건 절대 짝짓지 않음. 같은 금액 후보가 여럿이면 '확인 필요'
    const cands = pool.filter(x => left.has(x.id) && x.amount === r.amount && dayDiff(x.paidAt, r.date) <= 1 && !(r.approval && x.card?.approval && x.card.approval !== r.approval))
      .sort((a, b) => dayDiff(a.paidAt, r.date) - dayDiff(b.paidAt, r.date))
    const sameAmountRows = van.filter(v => v.amount === r.amount && dayDiff(v.date, r.date) <= 1).length
    if (cands[0]) { left.delete(cands[0].id); matched.push({ van: r, pay: cands[0], how: 'amount', ambiguous: cands.length > 1 || sameAmountRows > 1 }) } else vanOnly.push(r)
  }
  const lmsOnly = pool.filter(p => left.has(p.id) && p.paidAt >= from && p.paidAt <= to)
  return { matched, vanOnly, lmsOnly, from, to }
}
function addD(d: string, n: number) { const x = new Date(Date.parse(d) + n * 86400000); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}` }
