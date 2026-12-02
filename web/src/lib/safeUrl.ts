// 수업 자료·파일에서 온 주소는 그대로 믿지 않아요.
// javascript: 같은 주소가 PPT 칸이나 그림 칸에 들어가면 화면에서 몰래 코드가 실행될 수 있어서(XSS), 안전한 주소만 통과시켜요.

/** PPT·조립 설명 등 화면 안에 띄우는 주소: https 만 */
export function safeFrameUrl(u?: string): string | undefined {
  if (!u) return undefined
  try { const x = new URL(u.trim()); return x.protocol === 'https:' ? x.href : undefined } catch { return undefined }
}

/** 그림 주소: https 또는 그림 데이터(data:image/png·jpeg·webp·gif)만 */
export function safeImageUrl(u?: string): string | undefined {
  if (!u) return undefined
  const s = u.trim()
  if (/^data:image\/(png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=\s]+$/.test(s)) return s
  try { const x = new URL(s); return x.protocol === 'https:' ? x.href : undefined } catch { return undefined }
}

/** 밖으로 나가는 링크(영수증 등): https 만 */
export const safeLinkUrl = safeFrameUrl

/** 다른 사이트를 띄우는 iframe 에 주는 권한 (주소창 이동·다운로드 강제 등은 막음) */
export const FRAME_SANDBOX = 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms allow-modals'
