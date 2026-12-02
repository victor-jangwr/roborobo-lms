// 서버 데이터베이스(Postgres jsonb)는 글자 안의 NULL 문자(\u0000)를 저장하지 못해요 ("unsupported Unicode escape sequence").
// 터틀 그림 채점은 선 목록을 "\0x1 y1 x2 y2" 처럼 NULL 문자로 구분하므로, 서버에 보낼 때만 거의 쓰이지 않는 글자(U+E000)로 바꾸고
// 서버에서 받을 때 다시 되돌려요. 짝 없는 반쪽 이모지 글자(서버가 거부)도 보낼 때 지워요.
const NUL = '\u0000', MARK = ''
const LONE_SRC = '[\\uD800-\\uDBFF](?![\\uDC00-\\uDFFF])|(?<![\\uD800-\\uDBFF])[\\uDC00-\\uDFFF]'
const LONE = new RegExp(LONE_SRC, 'g'), HAS_LONE = new RegExp(LONE_SRC)

function walk(v: unknown, f: (s: string) => string): unknown {
  if (typeof v === 'string') return f(v)
  if (Array.isArray(v)) { let ch = false; const out = v.map(x => { const y = walk(x, f); if (y !== x) ch = true; return y }); return ch ? out : v }
  if (v && typeof v === 'object') {
    let ch = false; const out: Record<string, unknown> = {}
    for (const [k, x] of Object.entries(v)) { const y = walk(x, f); if (y !== x) ch = true; out[k] = y }
    return ch ? out : v
  }
  return v
}
/** 서버로 보내기 전 */
export const toServer = <T>(v: T): T => walk(v, s => (s.includes(NUL) || HAS_LONE.test(s) ? s.replaceAll(NUL, MARK).replace(LONE, '') : s)) as T
/** 서버에서 받은 뒤 */
export const fromServer = <T>(v: T): T => walk(v, s => (s.includes(MARK) ? s.replaceAll(MARK, NUL) : s)) as T
