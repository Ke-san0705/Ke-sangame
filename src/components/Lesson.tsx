import { GeometryFigure } from './GeometryFigure'
import { QuestionExpression } from './QuestionExpression'
import { secondsPerQuestion } from '../lib/study'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { matchesAnswerDigitCount, readAutoConfirm } from '../lib/autoConfirm'
import { questions, type Attempt } from '../lib/education'
import { LearningRun, resolveMistake } from '../lib/learning'
import { isCorrectAnswer } from '../lib/question-generator'

const keys = ['1','2','3','消す','4','5','6','7','8','9','−','0','.','確定']

export function Lesson({ stage, step, topic, close, finish }: {
  stage: number | null
  topic?: number
  step: number
  close: () => void
  finish: (answers: Attempt[]) => void
}) {
  const [tasks] = useState(() => questions(stage, step, topic))
  const [auto] = useState(readAutoConfirm)
  const [answers, setAnswers] = useState<Attempt[]>([])
  const [input, setInput] = useState('')
  const start = useRef(0)
  const deadline = useRef(0)
  const index = answers.length
  const task = tasks[index]

  function submit(value: string) {
    const now = Date.now()
    const timed = stage === null
    const ms = Math.max(0, now - start.current)
    const correct = (!timed || (now < deadline.current && ms < 15000)) && isCorrectAnswer(task, value)
    const next = [...answers, { correct, ms: timed ? Math.min(ms, 15000) : ms }]
    if (timed && now >= deadline.current) {
      while (next.length < tasks.length) next.push({ correct: false, ms: 0 })
    }
    if (next.length === tasks.length) {
      const run = new LearningRun()
      next.forEach((a, i) => {
        run.record(tasks[i], 'mix', a.correct ? a.ms : null)
        if (a.correct && tasks[i].review) resolveMistake(tasks[i])
      })
      run.save('mix', step + 1, next.reduce((sum, a) => sum + a.ms, 0))
      finish(next)
      return
    }
    setAnswers(next)
    setInput('')
  }

  function press(key: string) {
    if (key === 'Escape') return close()
    if (key === '消す' || key === 'Backspace') return setInput(input.slice(0, -1))
    if (key === '確定' || key === 'Enter') {
      if (/\d/.test(input)) submit(input)
      return
    }
    if (key === '−' || key === '-') return setInput(input.startsWith('-') ? input.slice(1) : '-' + input)
    if (!/^[0-9.]$/.test(key) || (key === '.' && input.includes('.')) || input.length >= 10) return
    const next = key === '.' && !/\d/.test(input) ? input + '0.' : input + key
    if (auto && key !== '.' && matchesAnswerDigitCount(next, task.answer, true)) submit(next)
    else setInput(next)
  }

  const timeout = useEffectEvent(() => submit(''))
  useEffect(() => {
    start.current = Date.now()
    if (stage !== null) return
    if (!index) deadline.current = start.current + 180000
    const timer = window.setTimeout(() => timeout(), Math.min(15000, deadline.current - start.current))
    return () => window.clearTimeout(timer)
  }, [index, stage])

  const handle = useEffectEvent((event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing ||
      !/^(?:[0-9.-]|Enter|Escape|Backspace)$/.test(event.key)) return
    event.preventDefault()
    if (!event.repeat || event.key === 'Backspace') press(event.key)
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handle(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  return <main className="lesson">
    <header>
      <button aria-label="ホームに戻る" onClick={close}>×</button>
      <progress className={answers.at(-1)?.correct === false ? 'miss' : undefined} value={index} max={tasks.length} aria-label="進み具合" />
      {index + 1}/{tasks.length}
    </header>
    <div aria-live="polite">
      {task.figure && <GeometryFigure figure={task.figure} />}
      <div className={stage !== null && stage > 0 ? 'lesson-expression' : undefined}>
        <QuestionExpression expression={task.expression} />
      </div>
      <output key={index} aria-label="答え">
        {(stage === null || step === 1) && <span className="lesson-clock"
          style={{ animationDuration: (stage === null ? 15000 : secondsPerQuestion[stage] * 1000) + 'ms' }} />}{input || ' '}</output>
    </div>
    <div className="lesson-pad">
      {keys.map(key => <button key={key} onClick={() => press(key)}>{key}</button>)}
    </div>
  </main>
}
