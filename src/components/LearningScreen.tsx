import { courseLabel, curriculum, dailyGoal, dailyProgress, nextLesson } from '../lib/curriculum'
import { useToday } from '../lib/useToday'
import { readCourse } from '../lib/education'
import { localDay, summary } from '../lib/study'
import { useState } from 'react'
import { mastery, readLearning, resolveMistake, subjects } from '../lib/learning'
import { isCorrectAnswer } from '../lib/question-generator'
import { GeometryFigure } from './GeometryFigure'
import { QuestionExpression } from './QuestionExpression'

export function LearningScreen({ onBack, diagnose }: { onBack: () => void; diagnose?: () => void }) {
  const [records] = useState(readLearning)
  const today = useToday()
  const [{ study }] = useState(readCourse)
  const stats = summary(study, localDay(today))
  const [remaining, setRemaining] = useState(records.mistakes)
  const [review, setReview] = useState(false)
  const [answer, setAnswer] = useState('')
  const [message, setMessage] = useState('')
  const question = remaining[0]

  if (review && question) {
    return (
      <main className="learning">
        <h1>間違い復習</h1>
        <p>残り {remaining.length}問</p>
        {question.figure && <GeometryFigure figure={question.figure} />}
        <h2><QuestionExpression expression={question.expression} /></h2>
        <form onSubmit={event => {
          event.preventDefault()
          if (!isCorrectAnswer(question, answer)) {
            setMessage('もう一度')
            setAnswer('')
            return
          }
          const saved = resolveMistake(question)
          setMessage(saved ? remaining.length === 1 ? '復習完了' : '正解' : '正解（保存できませんでした）')
          setAnswer('')
          setRemaining(remaining.slice(1))
        }}>
          <input key={remaining.length} autoFocus required aria-label="答え" autoComplete="off"
            value={answer} onChange={event => setAnswer(event.target.value)} />
          <button className="ranking-button">決定</button>
        </form>
        <p role="status">{message}</p>
        <button onClick={() => {
          setReview(false)
          setAnswer('')
          setMessage('')
        }}>記録に戻る</button>
      </main>
    )
  }

  const rows = mastery(records.plays)
  const lesson = nextLesson(records.plays)
  const { correct, streak } = dailyProgress(records.plays, today)
  return (
    <main className="learning">
      <header><h1>記録</h1><button onClick={onBack}>トップに戻る</button></header>
      {diagnose && <>
        <h2>学習記録</h2>
        <article>
          <strong>連続{stats.streak}日 · {stats.xp} XP</strong>
          <p>今日 {Math.floor(stats.ms / 60000)} / {study.goal}分 {stats.remaining === 0 && '達成！'}</p>
          <button onClick={diagnose}>再診断</button>
        </article>
        {study.days.slice(0, 7).map(day => <article key={day.date}>
          <time>{day.date}</time> {day.achieved && '✓'}
          <div>{day.count}レッスン · {Math.floor(day.ms / 60000)}分{Math.floor(day.ms / 1000) % 60}秒 · +{day.xp} XP</div>
        </article>)}
      </>}
      {!diagnose && <article>
        <strong>今日の目標</strong> · 連続{streak}日
        <p>正解 {correct} / {dailyGoal}問 {correct >= dailyGoal && <strong>達成！</strong>}</p>
        <progress aria-label="今日の正解数" value={Math.min(correct, dailyGoal)} max={dailyGoal} />
      </article>}
      <h2>次はこれ</h2>
      <p>道場 · {lesson.subject} Lv.{lesson.level}（{lesson.grade}）</p>
      <details>
        <summary>学年の目安</summary>
        {curriculum.map(({ grade, courses }) => (
          <article key={grade}>
            <strong>{grade}</strong>
            <div>{courses.map(courseLabel).join('、')}</div>
          </article>
        ))}
      </details>
      <button className="ranking-button" disabled={!remaining.length}
        onClick={() => setReview(true)}>間違い復習（{remaining.length}問）</button>
      <p role="status">{message}</p>
      <h2>習熟度</h2>
      <p>演算ごとに直近10プレイ</p>
      {rows.length === 0 ? <p>まだ解答がありません</p> : (
        <table>
          <thead><tr><th>演算</th><th>正答率</th><th>正解までの平均</th></tr></thead>
          <tbody>{rows.map(row => (
            <tr key={row.operation}>
              <th>{subjects[row.operation]}</th>
              <td>{Math.round(100 * row.correct / (row.correct + row.misses))}%</td>
              <td>{row.correct ? (row.correctMs / row.correct / 1000).toFixed(2) + '秒' : '—'}</td>
            </tr>
          ))}</tbody>
        </table>
      )}
      <h2>履歴</h2>
      <p>この端末のみ</p>
      {records.plays.slice(0, 10).map((play, index) => (
        <article key={index}>
          <strong>{subjects[play.operation]} Lv.{play.level}</strong>
          <time>{new Date(play.at).toLocaleString('ja-JP')}</time>
          <div>正解 {play.correct} · ミス {play.misses} · {(play.elapsedMs / 1000).toFixed(1)}秒</div>
        </article>
      ))}
    </main>
  )
}
