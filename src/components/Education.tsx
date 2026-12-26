import { useState } from 'react'
import { useMenuNavigation } from '../lib/useMenuNavigation'
import './Education.css'

const tabs = {
  top: 'ホーム', calculation: '道場', setsuna: '刹那', scoreAttack: 'スコア', learning: '記録',
}
export type EducationTab = keyof typeof tabs

const icons = {
  top: <>
    <path d="M9 6h13a5 5 0 0 1 0 10H10a5 5 0 0 0 0 10h13" />
    <circle cx="6" cy="6" r="3" /><circle cx="26" cy="26" r="3" />
    <circle cx="16" cy="16" r="3" fill="var(--color-background)" />
  </>,
  calculation: [12, 7, 2].map(r => <circle key={r} cx="16" cy="16" r={r} />),
  setsuna: <g strokeWidth="1.65">
    <path d="M22 8l-3-3m3 6a3.6 3.6 0 1 1 6 2l-2 2-4-4Z" />
    <path d="M21 11Q10 9 7 16l4 2 6-4m3-2 4 5-5 2M2 18h24m-10-2v4" />
    <path d="M8 19l5 5H4l-2 3h15l-2-5 7-1 2 6h5l-3-2-1-5" />
    <circle cx="19" cy="18" r="2" fill="var(--color-dojo)" stroke="none" />
  </g>,
  scoreAttack: <path d="M19 3 6 18h9l-2 11 13-16h-9Z" />,
  learning: <path d="M4 27v-8h5v8Zm9 0V12h5v15Zm9 0V5h5v22Z" />,
}

export function EducationNav({ active, select }: {
  active: EducationTab
  select: (tab: EducationTab) => void
}) {
  return (
    <nav className="education-nav" aria-label="メイン">
      {(Object.keys(tabs) as EducationTab[]).map(tab => (
        <button key={tab} aria-current={active === tab ? 'page' : undefined} onClick={() => select(tab)}>
          <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">{icons[tab]}</svg>
          {tabs[tab]}
        </button>
      ))}
    </nav>
  )
}

const stages = [
  '繰り上がり・繰り下がり', '九九の逆算', '2桁×1桁', '分数・小数の変換', '割合の入口', '混合',
]
// 教育モード3で端末内の進捗に接続するまでの仮値
const stats = [['連続日数', '3日'], ['XP', '120'], ['今日の目標', '10 / 20']]
const automatedCount = 1
const positions = [50, 72, 64, 36, 28, 50]
const route = positions.map((x, i) => i === 0 ? 'M50 0'
  : `C${positions[i - 1]} ${i - 0.5} ${x} ${i - 0.5} ${x} ${i}`).join(' ')

export function EducationHome({ onRanking }: { onRanking: () => void }) {
  const [selected, setSelected] = useState(automatedCount)
  const [started, setStarted] = useState(false)
  const menu = useMenuNavigation({
    initial: '.education-start', defaultEnter: true, onRanking, onBack: () => setStarted(false),
  })
  return (
    <main className="education-home" ref={menu} aria-label="教育パス">
      {started ? (
        <section>
          <h1>{stages[selected]}</h1>
          <p>準備中</p>
        </section>
      ) : <>
        <dl>{stats.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}</dl>
        <div className="education-path">
          <svg aria-hidden="true" viewBox="0 0 100 5" preserveAspectRatio="none">
            <path d={route} fill="none" stroke="var(--color-border)" strokeWidth="5" vectorEffect="non-scaling-stroke" />
          </svg>
          {stages.map((name, i) => (
            <button key={name} style={{ left: positions[i] + '%', top: i * 20 + '%' }}
              aria-label={`${i + 1} ${name}${i < automatedCount ? ' 自動化済み' : ''}`}
              aria-pressed={selected === i} className={i < automatedCount ? 'automated' : undefined}
              onClick={() => setSelected(i)}>{i + 1}</button>
          ))}
        </div>
      </>}
      <footer aria-live="polite">
        {!started && selected < automatedCount && <small>自動化済み</small>}
        <button className="education-start" onClick={() => setStarted(!started)}>
          {started ? 'ホームに戻る' : stages[selected]}
        </button>
      </footer>
    </main>
  )
}
