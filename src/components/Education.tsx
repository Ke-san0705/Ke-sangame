import { changeGoal, complete, daysUntil, goals, localDay, secondsPerQuestion, summary, type Study } from '../lib/study'
import { useToday } from '../lib/useToday'
import { assess, diagnosticTopics, finishedLessons, lessons, readCourse, saveCourse, stages, type Attempt } from '../lib/education'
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
  const [result, setResult] = useState<{ answers: Attempt[]; xp: number; bonus: boolean }>({ answers: [], xp: 0, bonus: false })
  const [step, setStep] = useState(0)
  const [topic, setTopic] = useState<number>()
  const [popup, setPopup] = useState<{ id: number; above: boolean }>()
  const done = finishedLessons(course)
  const firstOpen = (i: number) => lessons.findIndex((_, j) => !done.includes(i * lessons.length + j))
  const current = firstOpen(course.stage) >= 0 ? course.stage : stages.findIndex((_, i) => firstOpen(i) >= 0)
  function start(i: number, j: number, practice?: number) {
    setSelected(i)
    setStep(j)
    setTopic(practice)
    setPopup(undefined)
    setView('lesson')
  }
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

  const home = () => { setPopup(undefined); setView('home') }
  const menu = useMenuNavigation({
    initial: view !== 'home' ? '.education-start'
      : popup ? `#lesson-start-${popup.id}`
      : current < 0 ? '.lesson-node' : '.lesson-node[aria-current]',
    defaultEnter: true, onRanking, onBack: home, enabled: !playing,
  })
  const { map, recommended } = assess(course.diagnosis)
  function finish(answers: Attempt[]) {
    const next = { ...course, steps: [...course.steps] }
    if (view === 'test') {
      next.diagnosis = answers
      setView('map')
    } else {
      const id = selected * lessons.length + step
      if (topic === undefined && !done.includes(id)) {
        next.finished = [...done, id]
        next.steps[selected]++
        next.stage = next.steps[selected] === lessons.length ? Math.min(selected + 1, stages.length - 1) : selected
      }
      const reward = complete(study, selected, answers, localDay(new Date()))
      next.study = reward.study
      setResult({ answers, xp: reward.xp, bonus: reward.bonus })
      setView('result')
    }
    setCourse(next)
    saveCourse(next)
  }

  if (playing) return <Lesson topic={view === 'test' ? undefined : topic} stage={view === 'test' ? null : selected}
    step={view === 'test' ? 0 : step} close={home} finish={finish} />

  return (
    <main className="education-home" ref={menu} aria-label="教育パス"
      onClick={event => {
        if (popup && event.target instanceof Element && !event.target.closest('.node-row')) setPopup(undefined)
      }}>
      {view === 'intro' ? <section>
        <h1>診断テスト</h1>
        <p>12問・各15秒以内</p>
        {showHints && <p className="education-hint">速さと正確さを見ます</p>}
        <button className="education-start" onClick={() => setView('test')}>診断を始める</button>
        <button onClick={home}>あとで</button>
      </section> : view === 'map' ? <section>
        <h1>穴の地図</h1>
        {diagnosticTopics.map((name, i) => <button key={name} className="lesson-row"
          onClick={() => start(i, 0, i)}>
          {name}<span>{map[i]}</span>
        </button>)}
        <p>おすすめ</p>
        <button className="education-start" onClick={() => start(recommended, 0, recommended)}>
          {diagnosticTopics[recommended]}
        </button>
        <button onClick={home}>ホームに戻る</button>
      </section> : view === 'result' ? <section>
        <h1>{result.answers.filter(a => a.correct).length} / 20 正解</h1>
        <p>{(result.answers.reduce((sum, a) => sum + a.ms, 0) / 1000).toFixed(1)} 秒</p>
        <strong>+{result.xp} XP {result.bonus && '· 自動化済み'}</strong>
        <p>目安 正答率90%以上 · 平均{secondsPerQuestion[selected]}秒以内</p>
        <button className="education-start" onClick={() => setView('retry')}>再挑戦</button>
        <button onClick={home}>ホームに戻る</button>
      </section> : <>
        <div className="study-stats">
          <span aria-label={`連続${stats.streak}日`}><svg viewBox="0 0 32 32" aria-hidden="true">
            <path d="M16 29C3 29 3 15 11 10q0 5 3 5 4-5 1-12 11 6 11 16a10 10 0 0 1-10 10Z" />
          </svg>{stats.streak}</span>
          <span aria-label={`${stats.xp} XP`}><svg viewBox="0 0 32 32" aria-hidden="true">{icons.scoreAttack}</svg>{stats.xp}</span>
          <span aria-label={`今日の目標 ${study.goal}分`}><svg viewBox="0 0 32 32" aria-hidden="true">
            <circle cx="16" cy="16" r="12" /><path d="M16 8v9l6 3" />
          </svg>{Math.floor(stats.ms / 60000)}/{study.goal}</span>
        </div>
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
          <button onClick={() => start(study.focus, Math.max(0, firstOpen(study.focus)))}>対策 · {stages[study.focus]}</button>
        </div>}
        <div className="study-actions">
          {course.diagnosis.length > 0 && <button onClick={() => setView('map')}>穴の地図</button>}
          <button onClick={() => setView('test')}>{course.diagnosis.length ? '再診断' : '診断テスト'}</button>
        </div>
        {showHints && <p className="education-hint">星を押してレッスンを選択</p>}
        {stages.map((name, i) => (
          <div className="education-path" key={name}>
            <h2 className={current === i ? 'active' : undefined}>
              {name}<small>{course.steps[i] === lessons.length ? '完了' : i > current ? 'UP NEXT' : `${course.steps[i]}/3`}</small>
            </h2>
            {lessons.map((lesson, j) => {
              const id = i * lessons.length + j
              const active = current === i && firstOpen(i) === j
              const checked = done.includes(id)
              const open = popup?.id === id
              return <div className="node-row" key={lesson} style={{ left: [0, 17, -5, 0, -17, 5][id % 6] + '%' }}>
                <button className={checked ? 'lesson-node done' : 'lesson-node'}
                  aria-label={`${name} ${lesson}${checked ? ' 完了' : ''}`}
                  aria-current={active ? 'step' : undefined} aria-expanded={open}
                  onClick={event => {
                    const bottom = event.currentTarget.getBoundingClientRect().bottom
                    const edge = document.querySelector('.education-nav')?.getBoundingClientRect().top || window.innerHeight
                    setPopup(open ? undefined : { id, above: edge - bottom < 156 })
                  }}>
                  <svg viewBox="0 0 32 32" aria-hidden="true">
                    {checked ? <path d="m5 16 7 7L27 8" stroke="currentColor" strokeWidth="4" fill="none" />
                      : <path d="m16 2 4.4 9 10 1.4-7.2 7 1.7 10L16 25l-9 4.4 1.8-10-7.2-7 10-1.4Z" />}
                  </svg>
                  {active && !popup && <b>START</b>}
                </button>
                {open && <div className={popup.above ? 'lesson-pop above' : 'lesson-pop'}>
                  <strong>{name}</strong><div>{lesson}</div>
                  <button id={`lesson-start-${id}`} className="education-start" onClick={() => start(i, j)}>開始 +10 XP</button>
                </div>}
              </div>
            })}
          </div>
        ))}
      </>}
      <span className="education-notice">利用日・診断開始を匿名集計。端末ID・累計レッスン完了数・連続日数のみ送信し、日付はサーバーで記録します。</span>
    </main>
  )
}
