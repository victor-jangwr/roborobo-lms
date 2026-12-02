import { useId, useMemo, useRef } from 'react'
import { PetArt } from './PetArt'
import { highlight } from './python'
import { PETS, STAGES, stageOf } from './content'

/** 문법 색칠 코드 에디터 (가벼운 textarea 방식, 탭=4칸, Ctrl+Enter 실행) */
export function CodeEditor({ value, onChange, onRun, size = 16, readOnly, onPaste, minLines = 8 }: {
  value: string; onChange?: (v: string) => void; onRun?: () => void; size?: number; readOnly?: boolean; onPaste?: () => void; minLines?: number
}) {
  const ta = useRef<HTMLTextAreaElement>(null)
  const pre = useRef<HTMLPreElement>(null)
  const html = useMemo(() => highlight(value) + '\n', [value])
  const lines = Math.max(minLines, value.split('\n').length)
  const key = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); onRun?.(); return }
    if (e.key === 'Tab' && onChange) {
      e.preventDefault()
      const t = e.currentTarget, a = t.selectionStart, b = t.selectionEnd
      onChange(value.slice(0, a) + '    ' + value.slice(b))
      requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = a + 4 })
    }
    if (e.key === 'Enter' && onChange && !e.shiftKey) {
      const t = e.currentTarget, a = t.selectionStart
      const lineStart = value.lastIndexOf('\n', a - 1) + 1
      const cur = value.slice(lineStart, a)
      const indent = (/^\s*/.exec(cur)?.[0] ?? '') + (/:\s*$/.test(cur) ? '    ' : '')
      if (indent) { e.preventDefault(); onChange(value.slice(0, a) + '\n' + indent + value.slice(t.selectionEnd)); requestAnimationFrame(() => { t.selectionStart = t.selectionEnd = a + 1 + indent.length }) }
    }
  }
  return (
    <div className="flex ec-scroll overflow-auto h-full" style={{ fontSize: size }}>
      <div aria-hidden className="ec-mono select-none text-right shrink-0" style={{ width: 52, padding: '16px 14px 16px 0', lineHeight: 1.85, color: 'var(--ec-faint)' }}>
        {Array.from({ length: lines }, (_, i) => <div key={i}>{i + 1}</div>)}
      </div>
      <div className="ec-code flex-1 min-w-0">
        <pre ref={pre} aria-hidden dangerouslySetInnerHTML={{ __html: html }} />
        <textarea ref={ta} value={value} readOnly={readOnly} spellCheck={false} autoCapitalize="off" autoCorrect="off" aria-label="코드 입력"
          onChange={e => onChange?.(e.target.value)} onKeyDown={key} onPaste={() => onPaste?.()} />
      </div>
    </div>
  )
}

/** 펫: 그림(Canva) 제작 전까지 종별 색 그라데이션 + 단계 표시 */
export function PetAvatar({ species, level, size = 56, equipped = [] }: { species?: string; level: number; size?: number; equipped?: string[] }) {
  const p = PETS.find(x => x.id === species)
  const st = stageOf(level)
  const uid = useId().replace(/:/g, '')
  if (!p) return <div className="rounded-full" style={{ width: size, height: size, background: 'color-mix(in srgb, var(--ec-ink) 10%, transparent)' }} />
  const idx = Math.max(0, STAGES.findIndex(x => x.name === st.name))
  const egg = idx === 0
  const k = egg ? 1 : [0, 0.78, 0.9, 1, 1][idx]
  // 장식 위치: 머리 중심(50%, 46%)을 기준으로 성장 단계 크기에 맞춤
  const y = (v: number) => `${94 - (94 - v) * k}%`, w = (v: number) => `${v * k}%`
  const at = (top: number, width: number, h: number): React.CSSProperties => ({ position: 'absolute', top: y(top), left: '50%', width: w(width), height: size * h * k, transform: 'translate(-50%, -50%)' })
  return (
    <div className={egg ? 'ec-wobble' : 'ec-float'} role="img" aria-label={`${p.name} ${st.name}`} style={{ width: size, height: size, position: 'relative' }}>
      <PetArt p={p} stage={idx} size={size} uid={uid} />
      {!egg && <>
        {equipped.includes('crown') && idx < 4 && <span style={{ ...at(16, 30, 0.14), background: 'linear-gradient(135deg,#FFE08A,#E0A93A)', clipPath: 'polygon(0 100%,0 30%,25% 60%,50% 0,75% 60%,100% 30%,100% 100%)' }} />}
        {equipped.includes('hat_beret') && !equipped.includes('crown') && <span style={{ ...at(21, 40, 0.13), borderRadius: '50% 50% 35% 35%', background: 'radial-gradient(circle at 40% 30%,#D2566A,#8E2333)' }} />}
        {equipped.includes('glasses') && <span style={{ ...at(48, 36, 0.13), border: `${Math.max(1.5, size / 40)}px solid #1C2033`, borderRadius: 99, background: 'rgba(160,200,255,.18)' }} />}
        {equipped.includes('scarf') && <span style={{ ...at(68, 40, 0.08), borderRadius: 8, background: 'linear-gradient(90deg,#3E7CB1,#5FA0D6)' }} />}
        {equipped.includes('ribbon') && <span style={{ ...at(69, 18, 0.1), background: '#F06A9A', clipPath: 'polygon(0 0,50% 40%,100% 0,100% 100%,50% 60%,0 100%)' }} />}
      </>}
    </div>
  )
}

export function Bar({ pct, h = 6, grad = true }: { pct: number; h?: number; grad?: boolean }) {
  return (
    <div style={{ height: h, borderRadius: 99, background: 'color-mix(in srgb, var(--ec-ink) 10%, transparent)' }}>
      <div className={grad ? 'ec-grad' : ''} style={{ width: `${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%`, height: '100%', borderRadius: 99, transition: 'width .5s cubic-bezier(.22,1,.36,1)', background: grad ? undefined : 'var(--ec-good)' }} />
    </div>
  )
}

/** 코드 조각 보기 (색칠만, 읽기 전용) */
export function CodeView({ code, size = 15 }: { code: string; size?: number }) {
  return <pre className="ec-mono ec-panel-2 ec-scroll" style={{ margin: 0, padding: '14px 18px', fontSize: size, lineHeight: 1.8, overflowX: 'auto', whiteSpace: 'pre' }} dangerouslySetInnerHTML={{ __html: highlight(code) }} />
}
