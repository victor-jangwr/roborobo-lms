// 콘텐츠 보안 정책(CSP): 허락한 곳의 스크립트·연결만 쓰게 해서, 혹시 화면에 이상한 코드가 끼어들어도
// 모르는 사이트로 데이터를 보내거나 외부 스크립트를 불러오지 못하게 막아요.
// GitHub Pages 는 응답 헤더를 못 바꿔서 <meta> 로 넣어요. 결제 화면은 토스 결제창이 여러 주소를 쓰므로 넣지 않아요.
export function applyCsp() {
  const sb = (() => { try { return new URL(import.meta.env.VITE_SUPABASE_URL as string).host } catch { return '' } })()
  const supa = ['https://*.supabase.co', 'wss://*.supabase.co', ...(sb && !sb.endsWith('.supabase.co') ? [`https://${sb}`, `wss://${sb}`] : [])].join(' ')
  const policy = [
    "default-src 'self'",
    "script-src 'self' 'unsafe-eval' https://cdn.jsdelivr.net",          // 파이썬 실행기(Skulpt)는 eval 이 필요해요
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    `connect-src 'self' ${supa} https://cdn.jsdelivr.net`,
    'frame-src https:',                                                    // PPT(구글·Canva), 스크래치 편집기
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join('; ')
  const m = document.createElement('meta')
  m.httpEquiv = 'Content-Security-Policy'
  m.content = policy
  document.head.prepend(m)
}
