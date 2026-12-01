// 수업 글 꾸미기: **강조** → 굵은 색 글씨, `코드` → 코드 글씨, • 또는 - 로 시작하는 줄 → 목록.
// 빈 줄은 문단 사이 간격. 그 밖의 줄바꿈은 그대로 줄을 바꿔요. 학생 화면과 편집 미리보기에서 같이 써요.
import { Fragment, type ReactNode } from 'react'

/** 한 줄 안의 **강조**와 `코드` */
export function Inline({ text }: { text: string }) {
  const out: ReactNode[] = []
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g
  let last = 0, m: RegExpExecArray | null, k = 0
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(<Fragment key={k++}>{text.slice(last, m.index)}</Fragment>)
    if (m[1] !== undefined) out.push(<strong key={k++} className="ec-text-accent font-bold">{m[1]}</strong>)
    else out.push(<code key={k++} className="px-1.5 py-0.5 rounded-md text-[0.92em]" style={{ fontFamily: 'var(--ec-mono, ui-monospace, monospace)', background: 'color-mix(in srgb, var(--ec-ink) 7%, transparent)', color: 'var(--ec-ink)' }}>{m[2]}</code>)
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(<Fragment key={k++}>{text.slice(last)}</Fragment>)
  return <>{out}</>
}

/** 여러 줄 글: 문단 · 목록 · 강조 */
export function Rich({ text, className = '' }: { text: string; className?: string }) {
  const blocks = (text ?? '').replace(/\r/g, '').split(/\n\s*\n/).map(b => b.split('\n').filter(l => l.trim()))
  return (
    <div className={`grid gap-3 ${className}`}>
      {blocks.filter(b => b.length).map((lines, bi) => {
        const items = lines.filter(l => /^\s*[•\-·]\s+/.test(l))
        if (items.length === lines.length) return (
          <ul key={bi} className="grid gap-2">
            {lines.map((l, i) => <li key={i} className="flex gap-2.5 items-baseline"><span className="ec-grad shrink-0 rounded-full" style={{ width: 7, height: 7, transform: 'translateY(-2px)' }} /><span><Inline text={l.replace(/^\s*[•\-·]\s+/, '')} /></span></li>)}
          </ul>
        )
        return <p key={bi}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}<Inline text={l} /></Fragment>)}</p>
      })}
    </div>
  )
}

/** 읽어 주기·검색용: 꾸밈 기호를 뺀 글 */
export const plain = (t: string) => (t ?? '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/^\s*[•\-·]\s+/gm, '')
