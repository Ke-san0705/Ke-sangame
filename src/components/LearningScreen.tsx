import { useState } from 'react'
import { mastery, readLearning, resolveMistake, subjects } from '../lib/learning'
import { isCorrectAnswer } from '../lib/question-generator'
import { GeometryFigure } from './GeometryFigure'
import { QuestionExpression } from './QuestionExpression'

export function LearningScreen({ onBack }: { onBack: () => void }) {
  const [records] = useState(readLearning)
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
  return (
    <main className="learning">
      <header><h1>記録</h1><button onClick={onBack}>トップに戻る</button></header>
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
