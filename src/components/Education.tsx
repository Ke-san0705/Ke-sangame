import { changeGoal, complete, daysUntil, goals, localDay, secondsPerQuestion, summary, type Study } from '../lib/study'
import { useToday } from '../lib/useToday'
import { assess, lessons, readCourse, saveCourse, stages, type Attempt } from '../lib/education'
import { Lesson } from './Lesson'
import { recordEducation } from '../lib/educationStats'
import { useEffect, useRef, useState } from 'react'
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

const positions = [50, 72, 64, 36, 28, 50]
const route = positions.map((x, i) => i === 0 ? 'M50 0'
  : `C${positions[i - 1]} ${i - 0.5} ${x} ${i - 0.5} ${x} ${i}`).join(' ')

export function EducationHome({ onRanking, diagnose }: { diagnose?: boolean; onRanking: () => void }) {
  const [course, setCourse] = useState(readCourse)
  const date = localDay(useToday())
  const { study } = course
  const stats = summary(study, date)
  const days = daysUntil(date, study.exam)
  const pace = Math.ceil((lessons.length - course.steps[study.focus]) / Math.max(days, 1))
  function update(study: Study) {
    const next = { ...course, study }
    saveCourse(next)
    setCourse(next)
  }
  const [selected, setSelected] = useState(course.stage)
  const hasProgress = course.steps.some(Boolean)
  const [view, setView] = useState<'intro' | 'home' | 'test' | 'map' | 'lesson' | 'retry' | 'result'>(
    diagnose ? 'test' : study.exam || course.diagnosis.length || hasProgress ? 'home' : 'intro')
  const [result, setResult] = useState<{ answers: Attempt[]; step: number; xp: number; bonus: boolean }>({ answers: [], step: 0, xp: 0, bonus: false })
  const step = view === 'retry' ? result.step : course.steps[selected] % lessons.length
  const playing = view === 'test' || view === 'lesson' || view === 'retry'
  const completed = study.days.reduce((total, day) => total + day.count, 0)
  const showHints = !hasProgress && completed === 0
  useEffect(() => {
    void recordEducation({ lessons: completed, streak: stats.streak })
  }, [completed, stats.streak])

  // 再診断や記録画面からの直接開始も含め、診断に入るたび一度だけ。
  const diagnosing = useRef(false)
  useEffect(() => {
    if (view === 'test' && !diagnosing.current) void recordEducation()
    diagnosing.current = view === 'test'
  }, [view])

  const home = () => setView('home')
  const menu = useMenuNavigation({
    initial: '.education-start', defaultEnter: true, onRanking, onBack: home, enabled: !playing,
  })
  const { map, recommended } = assess(course.diagnosis)
  function automated(i: number) {
    return study.mastered.includes(i) || (course.diagnosis.length > 0 && map[i] === '自動化済み')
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
      const reward = complete(study, selected, answers, localDay(new Date()))
      next.study = reward.study
      setResult({ answers, step, xp: reward.xp, bonus: reward.bonus })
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
        {showHints && <p className="education-hint">速さと正確さを見ます</p>}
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
        <strong>+{result.xp} XP {result.bonus && '· 自動化済み'}</strong>
        <p>目安 正答率90%以上 · 平均{secondsPerQuestion[selected]}秒以内</p>
        <button className="education-start" onClick={() => setView('retry')}>再挑戦</button>
        <button onClick={() => { setSelected(course.stage); home() }}>ホームに戻る</button>
      </section> : <>
        <dl>
          <div><dt>連続日数</dt><dd>{stats.streak}日</dd></div>
          <div><dt>XP</dt><dd>{stats.xp}</dd></div>
          <div><dt>今日の目標</dt><dd>{Math.floor(stats.ms / 60000)} / {study.goal}分</dd></div>
        </dl>
        <div className="study-goal">
          <progress aria-label="今日の学習時間" value={Math.min(stats.ms, study.goal * 60000)} max={study.goal * 60000} />
          <strong>{stats.remaining ? `あと約${stats.remaining}回` : '達成！'}</strong>
        </div>
        {stats.streak > 0 && !stats.achieved && <span>今日中に達成して連続{stats.streak + 1}日へ</span>}
        <div className="study-options">
          {goals.map(goal => <button key={goal} aria-pressed={study.goal === goal}
            onClick={() => update(changeGoal(study, goal, date))}>{goal}分</button>)}
          <details>
            <summary>定期テスト</summary>
            <label>テスト日 <input type="date" min={date} value={study.exam}
              onChange={e => update({ ...study, exam: e.target.value })} /></label>
            <label>範囲 <select value={study.focus}
              onChange={e => update({ ...study, focus: Number(e.target.value) })}>
              {stages.map((name, i) => <option key={name} value={i}>{name}</option>)}
            </select></label>
            {study.exam && <button onClick={() => update({ ...study, exam: '' })}>登録解除</button>}
          </details>
        </div>
        {days >= 0 && <div className="study-exam">
          {days ? `テストまで ${days}日` : 'テスト当日'} · {pace ? `1日${pace}レッスン` : '1日1回復習'}
          <button onClick={() => { setSelected(study.focus); setView('lesson') }}>対策 · {stages[study.focus]}</button>
        </div>}
        <div className="study-actions">
          {course.diagnosis.length > 0 && <button onClick={() => setView('map')}>穴の地図</button>}
          <button onClick={() => setView('test')}>{course.diagnosis.length ? '再診断' : '診断テスト'}</button>
        </div>
        {showHints && <p className="education-hint">数字を押して、下のボタンで開始</p>}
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
      <span className="education-notice">利用日・診断開始を匿名集計。端末ID・累計レッスン完了数・連続日数のみ送信し、日付はサーバーで記録します。</span>
    </main>
  )
}
