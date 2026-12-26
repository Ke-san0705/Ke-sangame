import { assess, lessons, readCourse, saveCourse, stages, type Attempt } from '../lib/education'
import { Lesson } from './Lesson'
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

// 教育モード3で端末内の進捗に接続するまでの仮値
const stats = [['連続日数', '3日'], ['XP', '120'], ['今日の目標', '10 / 20']]

const positions = [50, 72, 64, 36, 28, 50]
const route = positions.map((x, i) => i === 0 ? 'M50 0'
  : `C${positions[i - 1]} ${i - 0.5} ${x} ${i - 0.5} ${x} ${i}`).join(' ')

export function EducationHome({ onRanking }: { onRanking: () => void }) {
  const [course, setCourse] = useState(readCourse)
  const [selected, setSelected] = useState(course.stage)
  const [view, setView] = useState<'intro' | 'home' | 'test' | 'map' | 'lesson' | 'retry' | 'result'>(
    course.diagnosis.length || course.steps.some(Boolean) ? 'home' : 'intro')
  const [result, setResult] = useState<{ answers: Attempt[]; step: number }>({ answers: [], step: 0 })
  const step = view === 'retry' ? result.step : course.steps[selected] % lessons.length
  const playing = view === 'test' || view === 'lesson' || view === 'retry'
  const home = () => setView('home')
  const menu = useMenuNavigation({
    initial: '.education-start', defaultEnter: true, onRanking, onBack: home, enabled: !playing,
  })
  const { map, recommended } = assess(course.diagnosis)
  function automated(i: number) {
    return course.diagnosis.length > 0 && map[i] === '自動化済み'
  }

  function finish(answers: Attempt[]) {
    const next = { ...course, steps: [...course.steps] }
    if (view === 'test') {
      next.diagnosis = answers
      next.stage = assess(answers).recommended
      setSelected(next.stage)
      setView('map')
    } else {
      next.steps[selected] = Math.max(course.steps[selected], step + 1)
      next.stage = step === 2 ? Math.min(selected + 1, stages.length - 1) : selected
      setResult({ answers, step })
      setView('result')
    }
    setCourse(next)
    saveCourse(next)
  }

  if (playing) return <Lesson stage={view === 'test' ? null : selected}
    step={view === 'test' ? 0 : step} close={home} finish={finish} />

  return (
    <main className="education-home" ref={menu} aria-label="教育パス">
      {view === 'intro' ? <section>
        <h1>診断テスト</h1>
        <p>12問・各15秒以内</p>
        <button className="education-start" onClick={() => setView('test')}>診断を始める</button>
        <button onClick={home}>あとで</button>
      </section> : view === 'map' ? <section>
        <h1>穴の地図</h1>
        {stages.map((name, i) => <button key={name} className="lesson-row"
          onClick={() => { setSelected(i); setView('lesson') }}>
          {name}<span>{map[i]}</span>
        </button>)}
        <p>おすすめ</p>
        <button className="education-start" onClick={() => { setSelected(recommended); setView('lesson') }}>
          {stages[recommended]}
        </button>
        <button onClick={home}>ホームに戻る</button>
      </section> : view === 'result' ? <section>
        <h1>{result.answers.filter(a => a.correct).length} / 20 正解</h1>
        <p>{(result.answers.reduce((sum, a) => sum + a.ms, 0) / 1000).toFixed(1)} 秒</p>
        <button className="education-start" onClick={() => setView('retry')}>再挑戦</button>
        <button onClick={() => { setSelected(course.stage); home() }}>ホームに戻る</button>
      </section> : <>
        <dl>{stats.map(([label, value]) => (
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        ))}</dl>
        <div>
          {course.diagnosis.length > 0 && <button onClick={() => setView('map')}>穴の地図</button>}
          <button onClick={() => setView('test')}>{course.diagnosis.length ? '再診断' : '診断テスト'}</button>
        </div>
        <div className="education-path">
          <svg aria-hidden="true" viewBox="0 0 100 5" preserveAspectRatio="none">
            <path d={route} fill="none" stroke="var(--color-border)" strokeWidth="5" vectorEffect="non-scaling-stroke" />
          </svg>
          {stages.map((name, i) => (
            <button key={name} style={{ left: positions[i] + '%', top: i * 20 + '%' }}
              aria-label={`${i + 1} ${name}${automated(i) ? ' 自動化済み' : ''}`}
              aria-pressed={selected === i} className={automated(i) ? 'automated' : undefined}
              onClick={() => setSelected(i)}>{i + 1}</button>
          ))}
        </div>
        <footer aria-live="polite">
          <small>{automated(selected) && '自動化済み · '}{lessons[step]}</small>
          <button className="education-start" onClick={() => setView('lesson')}>{stages[selected]}</button>
        </footer>
      </>}
    </main>
  )
}
