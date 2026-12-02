// 펫 일러스트 (벡터): 16종 × 5단계(알·아기·성장·각성·전설)를 같은 그림체로 그림
// 나중에 Canva·미드저니 이미지가 생기면 src/learn/art/pets/{종}-{단계}.webp 로 넣으면 자동으로 그 이미지를 씁니다.
import type { PetSpecies } from './content'

const IMGS = import.meta.glob('./art/pets/*.webp', { eager: true, import: 'default' }) as Record<string, string>
const STAGE_KEY = ['egg', 'baby', 'grow', 'awake', 'legend']

export function PetArt({ p, stage, size, uid }: { p: PetSpecies; stage: number; size: number; uid: string }) {
  const img = IMGS[`./art/pets/${p.id}-${STAGE_KEY[stage]}.webp`]
  if (img) return <img src={img} alt="" width={size} height={size} style={{ width: size, height: size, objectFit: 'contain' }} draggable={false} />
  const [c1, c2, c3] = p.colors
  const g = (n: string) => `${uid}-${n}`
  const cute = p.line === 'cute'
  if (stage === 0) return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <defs>
        <radialGradient id={g('egg')} cx="38%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" /><stop offset=".35" stopColor={c1} /><stop offset="1" stopColor={c2} /></radialGradient>
      </defs>
      <ellipse cx="50" cy="91" rx="22" ry="4" fill="#000" opacity=".18" />
      <path d="M50 10 C72 10 82 42 82 60 C82 79 68 90 50 90 C32 90 18 79 18 60 C18 42 28 10 50 10Z" fill={`url(#${g('egg')})`} stroke={c3} strokeOpacity=".35" strokeWidth="1.2" />
      <EggMark id={p.id} c={c3} />
      <path d="M26 56 l7 -5 6 6 7 -6 6 6 7 -6 6 6 7 -5" fill="none" stroke={c3} strokeOpacity=".45" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <ellipse cx="38" cy="30" rx="7" ry="11" fill="#fff" opacity=".55" transform="rotate(-20 38 30)" />
    </svg>
  )
  const scale = [0, 0.78, 0.9, 1, 1][stage]
  const glow = stage >= 3
  const legend = stage === 4
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden style={{ overflow: 'visible' }}>
      <defs>
        <radialGradient id={g('fur')} cx="40%" cy="32%" r="78%"><stop offset="0" stopColor={c1} /><stop offset=".55" stopColor={c2} /><stop offset="1" stopColor={c3} /></radialGradient>
        <radialGradient id={g('aura')} cx="50%" cy="50%" r="50%"><stop offset=".45" stopColor={c2} stopOpacity=".55" /><stop offset="1" stopColor={c2} stopOpacity="0" /></radialGradient>
        <linearGradient id={g('gold')} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#FFF1B8" /><stop offset=".5" stopColor="#F2C14E" /><stop offset="1" stopColor="#B9821F" /></linearGradient>
      </defs>
      {glow && <circle cx="50" cy="54" r="48" fill={`url(#${g('aura')})`} />}
      {legend && <circle cx="50" cy="54" r="42" fill="none" stroke={`url(#${g('gold')})`} strokeWidth="1.4" strokeDasharray="2 5" />}
      <ellipse cx="50" cy="94" rx={24 * scale} ry="4" fill="#000" opacity=".18" />
      <g transform={`translate(50 94) scale(${scale}) translate(-50 -94)`}>
        {stage >= 3 && <Wings id={p.id} c2={c2} c3={c3} gold={legend ? `url(#${g('gold')})` : undefined} />}
        <Tail id={p.id} fill={`url(#${g('fur')})`} c3={c3} big={stage >= 2} />
        {/* 몸 */}
        <ellipse cx="50" cy="78" rx="19" ry="15" fill={`url(#${g('fur')})`} />
        <ellipse cx="50" cy="81" rx="11" ry="9" fill={c1} opacity=".85" />
        {/* 머리 */}
        <Ears id={p.id} fill={`url(#${g('fur')})`} c1={c1} c3={c3} stage={stage} />
        <circle cx="50" cy="46" r="26" fill={`url(#${g('fur')})`} />
        <Marks id={p.id} c1={c1} c3={c3} stage={stage} />
        {/* 얼굴 */}
        <Eyes cute={cute} fierce={!cute && stage >= 3} />
        {cute && <><ellipse cx="34" cy="56" rx="4.5" ry="2.6" fill="#FF8FA8" opacity=".45" /><ellipse cx="66" cy="56" rx="4.5" ry="2.6" fill="#FF8FA8" opacity=".45" /></>}
        <Mouth id={p.id} c3={c3} />
        <Head id={p.id} c2={c2} c3={c3} gold={`url(#${g('gold')})`} stage={stage} />
        {legend && <path d="M38 17 l4 -9 4 6 4 -8 4 8 4 -6 4 9 Z" fill={`url(#${g('gold')})`} stroke="#9A6A14" strokeWidth=".6" />}
      </g>
      {glow && <Sparkles c={legend ? '#FFE08A' : c1} n={legend ? 6 : 3} />}
    </svg>
  )
}

function Eyes({ cute, fierce }: { cute: boolean; fierce: boolean }) {
  const ry = cute ? 5.6 : 4.6
  return <>
    {[40, 60].map(x => <g key={x}>
      <ellipse cx={x} cy="48" rx={cute ? 4.6 : 4} ry={ry} fill="#1B1E2E" />
      <circle cx={x + 1.6} cy={48 - ry * 0.45} r={cute ? 1.9 : 1.5} fill="#fff" />
      <circle cx={x - 1.3} cy={48 + ry * 0.35} r=".8" fill="#fff" opacity=".8" />
      {fierce && <path d={x < 50 ? `M${x - 5} ${41} L${x + 4} ${43.5}` : `M${x + 5} ${41} L${x - 4} ${43.5}`} stroke="#1B1E2E" strokeWidth="1.8" strokeLinecap="round" />}
    </g>)}
  </>
}

function Mouth({ id, c3 }: { id: string; c3: string }) {
  if (id === 'eagle' || id === 'phoenix' || id === 'penguin') return <path d="M45 54 Q50 52 55 54 L50 61 Z" fill="#F2B544" stroke="#B8741C" strokeWidth=".8" />
  if (id === 'shark') return <path d="M41 58 Q50 63 59 58 M43 58.5 l1.5 2 1.5 -2 1.5 2 1.5 -2 1.5 2 1.5 -2 1.5 2 1.5 -2" fill="none" stroke="#1B1E2E" strokeWidth="1.2" strokeLinejoin="round" />
  const snout = ['wolf', 'fox', 'puppy', 'deer', 'lion', 'tiger', 'panther'].includes(id)
  return <>
    {snout && <ellipse cx="50" cy="57" rx="8" ry="5.5" fill="#fff" opacity=".55" />}
    <path d="M47.5 54.5 Q50 53 52.5 54.5 Q50 57 47.5 54.5Z" fill={id === 'panda' ? '#1B1E2E' : c3} />
    <path d="M50 56.3 v1.6 M46.5 58.5 Q48.3 60 50 58 Q51.7 60 53.5 58.5" fill="none" stroke="#1B1E2E" strokeWidth="1.1" strokeLinecap="round" />
    {(id === 'cat' || id === 'tiger' || id === 'lion' || id === 'panther') && <path d="M38 56 h-9 M38 59 l-8 2 M62 56 h9 M62 59 l8 2" stroke="#1B1E2E" strokeOpacity=".5" strokeWidth=".8" strokeLinecap="round" />}
  </>
}

function Ears({ id, fill, c1, c3, stage }: { id: string; fill: string; c1: string; c3: string; stage: number }) {
  const tri = (pts: string, inner: string) => <><path d={pts} fill={fill} stroke={c3} strokeOpacity=".25" /><path d={inner} fill={c1} opacity=".8" /></>
  switch (id) {
    case 'wolf': case 'fox': case 'panther': case 'cat': {
      const h = id === 'fox' ? 30 : id === 'wolf' ? 26 : 20
      return <>{tri(`M28 38 L${30 - (id === 'fox' ? 4 : 0)} ${38 - h} L46 26 Z`, `M32 34 L${32 - (id === 'fox' ? 2 : 0)} ${40 - h * 0.85} L42 28 Z`)}{tri(`M72 38 L${70 + (id === 'fox' ? 4 : 0)} ${38 - h} L54 26 Z`, `M68 34 L${68 + (id === 'fox' ? 2 : 0)} ${40 - h * 0.85} L58 28 Z`)}</>
    }
    case 'tiger': case 'lion': return <>{[30, 70].map(x => <g key={x}><circle cx={x} cy="25" r="8" fill={fill} /><circle cx={x} cy="25" r="4" fill={c1} opacity=".8" /></g>)}{id === 'lion' && <Mane c3={c3} stage={stage} />}</>
    case 'panda': return <>{[29, 71].map(x => <circle key={x} cx={x} cy="25" r="8.5" fill="#2A2733" />)}</>
    case 'rabbit': return <>{[[38, -12], [62, 12]].map(([x, r]) => <g key={x} transform={`rotate(${r} ${x} 30)`}><ellipse cx={x} cy="10" rx="7" ry="20" fill={fill} /><ellipse cx={x} cy="11" rx="3.5" ry="15" fill="#FFC7D9" opacity=".8" /></g>)}</>
    case 'puppy': return <>{[[26, 20], [74, -20]].map(([x, r]) => <ellipse key={x} cx={x} cy="44" rx="8" ry="16" fill={c3} opacity=".85" transform={`rotate(${r} ${x} 30)`} />)}</>
    case 'deer': return <>{[[27, 25], [73, -25]].map(([x, r]) => <ellipse key={x} cx={x} cy="34" rx="5" ry="10" fill={fill} transform={`rotate(${r - (x < 50 ? 50 : -50)} ${x} 34)`} />)}</>
    case 'dragon': return <>{[[36, -1], [64, 1]].map(([x, d]) => <path key={x} d={`M${x - 5} 26 Q${x + d * 4} ${10 - stage * 2} ${x + d * 10} ${4 - stage * 3} Q${x + d * 2} 16 ${x + 5} 24 Z`} fill="#F2E3B8" stroke={c3} strokeWidth=".8" />)}</>
    case 'eagle': case 'phoenix': return null
    case 'shark': return <path d="M44 22 Q52 4 62 2 Q58 14 58 24 Z" fill={c3} opacity=".9" />
    case 'penguin': return null
    case 'unicorn': return null
    default: return null
  }
}

function Mane({ c3, stage }: { c3: string; stage: number }) {
  const n = 12, R = 28 + stage * 1.5
  return <g opacity=".95">{Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return <circle key={i} cx={50 + Math.cos(a) * R} cy={46 + Math.sin(a) * R * 0.95} r={9} fill={c3} /> })}</g>
}

function Marks({ id, c1, c3, stage }: { id: string; c1: string; c3: string; stage: number }) {
  switch (id) {
    case 'tiger': return <g stroke={c3} strokeWidth="2.4" strokeLinecap="round" fill="none"><path d="M50 21 v7 M44 22 l2 6 M56 22 l-2 6" /><path d="M25 42 l7 2 M25 48 l7 0 M75 42 l-7 2 M75 48 l-7 0" /></g>
    case 'panda': return <>{[40, 60].map(x => <ellipse key={x} cx={x} cy="48" rx="7.5" ry="9" fill="#2A2733" transform={`rotate(${x < 50 ? 20 : -20} ${x} 48)`} />)}</>
    case 'penguin': return <path d="M50 28 C64 28 70 40 70 52 C70 64 60 70 50 70 C40 70 30 64 30 52 C30 40 36 28 50 28Z" fill={c1} />
    case 'wolf': case 'fox': return <path d="M32 54 Q50 76 68 54 Q60 64 50 64 Q40 64 32 54Z" fill={c1} opacity=".9" />
    case 'deer': return <>{[[36, 34], [64, 34], [42, 26], [58, 27]].slice(0, 2 + Math.min(2, stage)).map(([x, y], i) => <circle key={i} cx={x} cy={y} r="2" fill="#fff" opacity=".8" />)}</>
    case 'dragon': return <path d="M42 66 h16 M44 70 h12" stroke={c1} strokeWidth="1.6" strokeLinecap="round" opacity=".7" />
    case 'shark': return <path d="M30 56 Q50 74 70 56 Q60 70 50 70 Q40 70 30 56Z" fill="#fff" opacity=".85" />
    default: return null
  }
}

function Head({ id, c2, c3, gold, stage }: { id: string; c2: string; c3: string; gold: string; stage: number }) {
  if (id === 'unicorn') return <>
    <path d="M47 22 L52 -2 L56 22 Z" fill={stage >= 3 ? gold : '#FFF3C2'} stroke="#C9A24A" strokeWidth=".7" />
    <path d="M48 16 l7 -2 M49 10 l5 -1.5" stroke="#C9A24A" strokeWidth=".7" />
    <path d="M30 26 Q38 14 50 20 Q44 26 40 34 Q34 28 30 26Z" fill="#F7A8D8" /><path d="M36 22 Q46 14 56 20 Q48 24 44 30Z" fill="#A8C8FF" />
  </>
  if (id === 'deer') {
    const k = 1 + stage * 0.25
    return <g stroke="#9A6A3F" strokeWidth="2.4" strokeLinecap="round" fill="none">
      <path d={`M38 24 L${34 - 4 * k} ${18 - 8 * k} M${36 - 2 * k} ${21 - 4 * k} l-6 -2`} /><path d={`M62 24 L${66 + 4 * k} ${18 - 8 * k} M${64 + 2 * k} ${21 - 4 * k} l6 -2`} />
      {stage >= 3 && <><circle cx="30" cy="8" r="2.4" fill="#FFB3C7" stroke="none" /><circle cx="70" cy="8" r="2.4" fill="#FFB3C7" stroke="none" /></>}
    </g>
  }
  if (id === 'eagle' || id === 'phoenix') {
    const fl = id === 'phoenix'
    return <g>{[[-14, 0], [0, -4], [14, 0]].slice(0, stage >= 2 ? 3 : 2).map(([dx, dy], i) => <path key={i} d={`M${50 + dx - 4} 24 Q${50 + dx} ${4 + dy - stage * 2} ${50 + dx + 4} 24 Z`} fill={fl ? (i === 1 ? '#FFD45C' : c2) : c3} />)}</g>
  }
  if (id === 'penguin') return stage >= 3 ? <path d="M30 36 Q50 20 70 36" stroke="#7FD9C4" strokeWidth="3" fill="none" opacity=".8" /> : null
  if (id === 'panther' && stage >= 3) return <path d="M46 32 l4 -5 4 5 -4 3Z" fill={c2} opacity=".9" />
  if (id === 'wolf' && stage >= 3) return <path d="M50 22 l-3 7 3 -2 3 2Z" fill="#E6F0FF" />
  void c3
  return null
}

function Tail({ id, fill, c3, big }: { id: string; fill: string; c3: string; big: boolean }) {
  switch (id) {
    case 'fox': return <path d={`M66 82 Q${big ? 96 : 88} 76 ${big ? 90 : 84} 54 Q84 70 68 74 Z`} fill={fill} stroke={c3} strokeOpacity=".3" />
    case 'cat': case 'tiger': case 'panther': case 'lion': return <path d="M66 84 Q84 86 82 68" stroke={c3} strokeWidth="5" fill="none" strokeLinecap="round" />
    case 'wolf': case 'puppy': return <path d="M66 82 Q84 80 84 64 Q78 74 68 76Z" fill={fill} />
    case 'dragon': return <path d="M64 86 Q86 90 88 74 L94 70 L88 68 Q84 82 66 80Z" fill={fill} />
    case 'shark': return <path d="M66 82 L86 70 L82 82 L88 92 Z" fill={c3} opacity=".9" />
    case 'phoenix': return <g>{[0, 1, 2].map(i => <path key={i} d={`M64 84 Q${82 + i * 4} ${92 - i * 6} ${88 + i * 3} ${76 - i * 10}`} stroke={['#FFD45C', '#FF8A4C', '#B8322E'][i]} strokeWidth="3" fill="none" strokeLinecap="round" />)}</g>
    case 'unicorn': return <path d="M66 84 Q86 88 84 70 Q80 80 70 78" stroke="#F7A8D8" strokeWidth="5" fill="none" strokeLinecap="round" />
    case 'rabbit': return <circle cx="68" cy="86" r="5" fill="#fff" />
    default: return null
  }
}

function Wings({ id, c2, c3, gold }: { id: string; c2: string; c3: string; gold?: string }) {
  const feather = ['eagle', 'phoenix', 'unicorn', 'deer', 'rabbit', 'cat', 'puppy', 'penguin', 'panda', 'fox'].includes(id)
  const stroke = gold ?? c3
  if (id === 'shark') return <g opacity=".85">{[-1, 1].map(d => <path key={d} d={`M${50 + d * 16} 74 L${50 + d * 34} 66 L${50 + d * 26} 82 Z`} fill={c3} />)}</g>
  if (!feather) return <g opacity=".9">{[-1, 1].map(d => <path key={d} d={`M${50 + d * 12} 64 L${50 + d * 44} 36 L${50 + d * 40} 54 L${50 + d * 46} 58 L${50 + d * 34} 68 L${50 + d * 38} 74 Z`} fill={c2} stroke={stroke} strokeWidth="1.2" strokeLinejoin="round" />)}</g>
  return <g opacity=".92">{[-1, 1].map(d => <g key={d}>{[0, 1, 2].map(i => <ellipse key={i} cx={50 + d * (30 + i * 4)} cy={56 + i * 6} rx="16" ry="6" fill={i === 0 ? '#fff' : c2} stroke={stroke} strokeWidth=".8" transform={`rotate(${d * (-28 + i * 14)} ${50 + d * (30 + i * 4)} ${56 + i * 6})`} />)}</g>)}</g>
}

function Sparkles({ c, n }: { c: string; n: number }) {
  const pts = [[12, 20], [88, 26], [84, 82], [14, 76], [50, 2], [94, 52]].slice(0, n)
  return <g className="ec-twinkle">{pts.map(([x, y], i) => <path key={i} d={`M${x} ${y - 5} L${x + 1.3} ${y - 1.3} L${x + 5} ${y} L${x + 1.3} ${y + 1.3} L${x} ${y + 5} L${x - 1.3} ${y + 1.3} L${x - 5} ${y} L${x - 1.3} ${y - 1.3}Z`} fill={c} style={{ animationDelay: `${i * 0.4}s` }} />)}</g>
}

function EggMark({ id, c }: { id: string; c: string }) {
  // 알 표면 무늬로 어떤 펫인지 살짝 힌트
  const m: Record<string, React.ReactNode> = {
    tiger: <path d="M30 40 l8 3 M28 66 l9 -2 M70 40 l-8 3 M72 66 l-9 -2" stroke={c} strokeWidth="3" strokeLinecap="round" opacity=".5" />,
    panda: <><circle cx="38" cy="70" r="6" fill={c} opacity=".45" /><circle cx="64" cy="36" r="5" fill={c} opacity=".45" /></>,
    dragon: <path d="M40 30 l5 -4 5 4 5 -4 5 4" stroke={c} strokeWidth="1.6" fill="none" opacity=".55" />,
    phoenix: <path d="M50 66 q-6 -8 0 -16 q6 8 0 16Z" fill="#FF8A4C" opacity=".6" />,
    unicorn: <path d="M34 70 Q50 62 66 70" stroke="#A8C8FF" strokeWidth="3" fill="none" opacity=".7" />,
  }
  return <>{m[id] ?? <><circle cx="36" cy="70" r="4" fill={c} opacity=".3" /><circle cx="64" cy="40" r="3.5" fill={c} opacity=".3" /><circle cx="62" cy="72" r="2.5" fill={c} opacity=".3" /></>}</>
}
