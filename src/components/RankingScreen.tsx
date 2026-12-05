import { useMenuNavigation } from '../lib/useMenuNavigation'
import { useEffect, useState } from 'react'
import { levelKeys, levels, presentations } from '../lib/gameMode'
import { domains, type DojoDomain } from '../lib/dojoQuestions'
import type { Level } from '../lib/question-generator'
import { defaultScoreAttackLevel, getScoreAttackDay } from '../lib/scoreAttack'
import { getPlayRankings, getScoreAttackRankings, rankingConfigured, type RankingEntry, type RankingMode, type PlayRankingMode } from '../lib/ranking'
import './RankingScreen.css'

type RankingState = { status: 'loading' } | { status: 'error' } | { status: 'loaded'; entries: RankingEntry[] }

const rankingMetrics = {
  smash: { label: '撃破数', unit: '体' },
  setsuna: { label: '抜き数', unit: '人' },
  scoreAttack: { label: 'スコア', unit: 'pt' },
}

type RankingListProps = { mode: PlayRankingMode; domain?: never; day?: never; level?: never }
  | { mode: 'scoreAttack'; domain: DojoDomain; day: string; level: Level }

function RankingList({ mode, day, domain, level }: RankingListProps) {
  const metric = rankingMetrics[mode]
  const [state, setState] = useState<RankingState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const request = mode === 'scoreAttack'
      ? getScoreAttackRankings({ day, domain, level }, controller.signal)
      : getPlayRankings(mode, controller.signal)
    request.then(
      (entries) => {
        if (!controller.signal.aborted) setState({ status: 'loaded', entries })
      },
      () => {
        if (!controller.signal.aborted) setState({ status: 'error' })
      },
    )
    return () => controller.abort()
  }, [mode, day, domain, level, attempt])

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
          <th scope="col">{metric.label}</th>
          {domain && <th scope="col">条件</th>}
        </tr>
      </thead>
      <tbody>
        {state.entries.map((entry, index) => (
          <tr key={entry.id}>
            <td>{index + 1}</td>
            <th scope="row"><bdi className="ranking-nickname">{entry.nickname}</bdi></th>
            <td>{entry.score.toLocaleString('ja-JP')} {metric.unit}</td>
            {domain && <td>{domains[domain]} Lv.{level}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function DailyRanking({ domain, level, online }: { domain: DojoDomain; level: Level; online: boolean }) {
  const [day, setDay] = useState(() => getScoreAttackDay())

  useEffect(() => {
    const nextMidnight = Date.parse(`${day}T00:00:00+09:00`) + 24 * 60 * 60 * 1000
    const timer = window.setTimeout(() => setDay(getScoreAttackDay()), Math.max(0, nextMidnight - Date.now()))
    return () => window.clearTimeout(timer)
  }, [day])

  return (
    <>
      <p><time dateTime={day}>{day}（JST）</time></p>
      {online && <RankingList key={`${day}:${domain}:${level}`} mode="scoreAttack" day={day} domain={domain} level={level} />}
    </>
  )
}

type Props = {
  initialMode: RankingMode
  initialScoreAttackDomain?: DojoDomain
  initialScoreAttackLevel?: Level
  online: boolean
  onBack: () => void
  onKeyboardBack: () => void
}

export function RankingScreen({ initialMode, initialScoreAttackDomain, initialScoreAttackLevel, online, onBack, onKeyboardBack }: Props) {
  const menuRef = useMenuNavigation({ initial: '.ranking-back', onBack: onKeyboardBack })
  const [mode, setMode] = useState(initialMode)
  const [domain, setDomain] = useState<DojoDomain>(initialScoreAttackDomain ?? 'arithmetic')
  const [level, setLevel] = useState(initialScoreAttackLevel ?? defaultScoreAttackLevel)
  const configured = rankingConfigured()

  return (
    <main ref={menuRef} className="secondary-screen ranking-screen">
      <h1>ランキング</h1>
      {configured && (
        <div className="ranking-filters" role="group" aria-label="ランキングの条件">
          <select aria-label="ランキングのモード" value={mode}
            onChange={(event) => setMode(event.target.value as RankingMode)}>
            <option value="smash">{presentations.monster}</option>
            <option value="setsuna">{presentations.setsuna}</option>
            <option value="scoreAttack">{presentations.scoreAttack}</option>
          </select>
          {mode === 'scoreAttack' && (
            <>
              <select aria-label="ジャンル" value={domain}
                onChange={(event) => setDomain(event.target.value as DojoDomain)}>
                {Object.entries(domains).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
              <select aria-label="レベル" value={level}
                onChange={(event) => setLevel(Number(event.target.value) as Level)}>
                {levelKeys.map((value) => (
                  <option key={value} value={value}>Lv.{value} {levels[value]}</option>
                ))}
              </select>
            </>
          )}
        </div>
      )}
      {!configured && <p role="status">ランキングは利用できません。</p>}
      {configured && !online && <p role="status">オフラインです。</p>}
      {configured && mode === 'scoreAttack' && <DailyRanking domain={domain} level={level} online={online} />}
      {configured && mode !== 'scoreAttack' && online && <RankingList key={mode} mode={mode} />}
      <button type="button" className="ranking-back" onClick={onBack}>モード選択に戻る</button>
    </main>
  )
}
