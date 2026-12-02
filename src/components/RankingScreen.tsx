import { useEffect, useState } from 'react'
import { durations, levels, operations, type GameMode } from '../lib/gameMode'
import { domains, type DojoDomain } from '../lib/dojoQuestions'
import { getScoreAttackDay } from '../lib/scoreAttack'
import { getRankings, getScoreAttackRankings, rankingConfigured, type RankingEntry } from '../lib/ranking'
import './RankingScreen.css'

type RankingState = { status: 'loading' } | { status: 'error' } | { status: 'loaded'; entries: RankingEntry[] }

type RankingListProps = { mode: GameMode; domain?: never; day?: never }
  | { mode?: never; domain: DojoDomain; day: string }

function RankingList({ mode, day, domain }: RankingListProps) {
  const [state, setState] = useState<RankingState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const request = mode
      ? getRankings(mode, controller.signal)
      : getScoreAttackRankings({ day, domain }, controller.signal)
    request.then(
      (entries) => {
        if (!controller.signal.aborted) setState({ status: 'loaded', entries })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
  }, [mode, day, domain, attempt])

  if (state.status === 'loading') return <p role="status">読み込み中…</p>
  if (state.status === 'error') {
    return (
      <>
        <p role="alert">ランキングを取得できませんでした。</p>
        <button type="button" onClick={() => {
          setState({ status: 'loading' })
          setAttempt(attempt + 1)
        }}>再読み込み</button>
      </>
    )
  }
  if (!state.entries.length) return <p role="status">この条件の登録はまだありません。</p>

  return (
    <table>
      <caption>上位50件</caption>
      <thead>
        <tr>
          <th scope="col">順位</th>
          <th scope="col">ニックネーム</th>
          <th scope="col">スコア</th>
          <th scope="col">条件</th>
        </tr>
      </thead>
      <tbody>
        {state.entries.map((entry, index) => (
          <tr key={entry.id}>
            <td>{index + 1}</td>
            <th scope="row">{entry.nickname}</th>
            <td>{entry.score.toLocaleString('ja-JP')} pt</td>
            <td>{mode
              ? `${operations[mode.operation].label} Lv.${mode.level} ${mode.duration === 'accuracy' ? '正確' : `${mode.duration}秒`}`
              : domains[domain]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DailyRanking({ domain, online }: { domain: DojoDomain; online: boolean }) {
  const [day, setDay] = useState(() => getScoreAttackDay())

  useEffect(() => {
    const nextMidnight = Date.parse(`${day}T00:00:00+09:00`) + 24 * 60 * 60 * 1000
    const timer = window.setTimeout(() => setDay(getScoreAttackDay()), Math.max(0, nextMidnight - Date.now()))
    return () => window.clearTimeout(timer)
  }, [day])

  return (
    <>
      <p><time dateTime={day}>{day}（JST）</time></p>
      {online && <RankingList key={`${day}:${domain}`} day={day} domain={domain} />}
    </>
  )
}

type Props = { initialMode: GameMode; initialScoreAttackDomain?: DojoDomain; online: boolean; onBack: () => void }

export function RankingScreen({ initialMode, initialScoreAttackDomain, online, onBack }: Props) {
  const [mode, setMode] = useState(initialMode)
  const [scoreAttack, setScoreAttack] = useState(initialScoreAttackDomain !== undefined)
  const [domain, setDomain] = useState<DojoDomain>(initialScoreAttackDomain ?? 'arithmetic')
  const configured = rankingConfigured()

  return (
    <main className="secondary-screen ranking-screen">
      <h1>ランキング</h1>
      {configured && (
        <div className="ranking-filters" role="group" aria-label="ランキングの条件">
          <select className="ranking-category" aria-label="ランキングの区分" value={scoreAttack ? 'scoreAttack' : 'standard'}
            onChange={(event) => setScoreAttack(event.target.value === 'scoreAttack')}>
            <option value="standard">通常ランキング</option>
            <option value="scoreAttack">スコアアタック</option>
          </select>
          {scoreAttack ? (
            <select aria-label="ジャンル" value={domain}
              onChange={(event) => setDomain(event.target.value as DojoDomain)}>
              {Object.entries(domains).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          ) : (
            <>
              <select aria-label="演算" value={mode.operation} onChange={(event) =>
                setMode({ ...mode, operation: event.target.value as GameMode['operation'] })}>
                {Object.entries(operations).map(([value, operation]) => (
                  <option key={value} value={value}>{operation.label}</option>
                ))}
              </select>
              <select aria-label="レベル" value={mode.level} onChange={(event) =>
                setMode({ ...mode, level: Number(event.target.value) as GameMode['level'] })}>
                {Object.keys(levels).map((level) => <option key={level} value={level}>Lv.{level}</option>)}
              </select>
              <select aria-label="制限時間" value={mode.duration} onChange={(event) =>
                setMode({ ...mode, duration: event.target.value === 'accuracy' ? 'accuracy' : Number(event.target.value) as GameMode['duration'] })}>
                {durations.map((duration) => <option key={duration} value={duration}>{duration}秒</option>)}
                <option value="accuracy">正確</option>
              </select>
            </>
          )}
        </div>
      )}
      {!configured && <p role="status">ランキングは利用できません。</p>}
      {configured && !online && <p role="status">オフラインです。</p>}
      {configured && scoreAttack && <DailyRanking domain={domain} online={online} />}
      {configured && !scoreAttack && online && <RankingList key={`${mode.operation}:${mode.level}:${mode.duration}`} mode={mode} />}
      <button type="button" className="ranking-back" onClick={onBack}>モード選択に戻る</button>
    </main>
  )
}
