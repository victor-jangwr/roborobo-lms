import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { applyCsp } from './lib/csp'

// 어떤 화면인지에 따라 필요한 코드만 내려받아요 (학생·학부모는 관리자 화면 코드를 받지 않음)
//  ?pay=…  학부모 결제 화면 (로그인 없음)   ?learn  학생 EduCode 화면   그 외  학원 관리 화면
const q = location.search
const isPay = new URLSearchParams(q).has('pay')
const isLearn = /[?&]learn\b/.test(q)
if (!isPay) applyCsp()

const Screen = lazy(() => isPay ? import('./features/billing/PayPage') : isLearn ? import('./features/educode/StudentApp') : import('./App'))
const Loading = () => <div style={{ height: '100vh', display: 'grid', placeItems: 'center', color: '#8a94a6', fontSize: 14 }}>불러오는 중…</div>

createRoot(document.getElementById('root')!).render(<StrictMode><Suspense fallback={<Loading />}><Screen /></Suspense></StrictMode>)
