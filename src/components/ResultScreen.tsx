import { QuestionExpression } from './QuestionExpression'
import type { GameResult } from './GameScreen'
import { getRankProgress } from '../lib/score'
import type { savePersonalBest } from '../lib/personalBest'
import type { GameMode, PlayMode } from '../lib/gameMode'
import type { DojoDomain } from '../lib/dojoQuestions'
import { rankingConfigured, submitRanking, submitScoreAttackScore } from '../lib/ranking'
import { RankingRegistration } from './RankingRegistration'
import './ResultScreen.css'

type ResultScreenProps = {
  result: GameResult
  personalBest: ReturnType<typeof savePersonalBest>
  mode: PlayMode
  scoreAttackDay?: string
  playedOnline: boolean
  online: boolean
  onViewRanking: (mode: GameMode, scoreAttackDomain?: DojoDomain) => void
  onReplay: () => void
  onBack: () => void
}

export function ResultScreen({
  result, personalBest, mode, scoreAttackDay, playedOnline, online, onViewRanking, onReplay, onBack,
}: ResultScreenProps) {
  const {
    correctCount, missCount, accuracy, score, averageAnswerSeconds, reviewQuestions,
    maxCombo,
  } = result

  const { isNewRecord, pointsToBest } = personalBest
  const { title, pointsToNextRank } = getRankProgress(score)
  const domain = mode.domain ?? 'arithmetic'
  const scoreAttack = scoreAttackDay ? { day: scoreAttackDay, domain } : undefined
  const rankingEligible = scoreAttack !== undefined || domain === 'arithmetic'

  return (
    <main className="result-screen" data-mode={scoreAttack ? 'scoreAttack' : 'calculation'}>
      <h1>{mode.duration === 'accuracy' ? 'ミスで終了' : 'TIME UP!'}</h1>
      <div className="result-toolbar">
        <div className="result-actions">
          <button type="button" className="result-replay" onClick={onReplay}>もう1回</button>
          <button type="button" className="result-back" onClick={onBack}>モード選択に戻る</button>
        </div>
        {!rankingEligible && (
          <p className="result-ranking-status">
            この分野は自己ベストのみ対象です。
          </p>
        )}
        {rankingEligible && !playedOnline && <p className="result-ranking-status">オフラインでのプレイは自己ベストのみ対象です。</p>}
        {rankingEligible && playedOnline && rankingConfigured() && (
          <RankingRegistration
            submit={(nickname) => scoreAttack
              ? submitScoreAttackScore(scoreAttack, nickname, score, correctCount, missCount, maxCombo)
              : submitRanking(mode, nickname, correctCount, missCount, maxCombo)}
            online={online}
            onViewRanking={() => onViewRanking(mode, scoreAttack?.domain)}
          />
        )}
      </div>
      <div className="result-details">
        <div className="result-summary">
          <div className="result-rank">
            <span>ランク</span>
            <strong>{title}</strong>
          </div>
          <p className="result-score">{score.toLocaleString('ja-JP')} pt</p>
          <div className="result-progress">
            {isNewRecord && <strong className="result-record">NEW RECORD!</strong>}
            {pointsToBest === 0 && <p>自己ベストとタイ記録</p>}
            {pointsToBest !== null && pointsToBest > 0 && (
              <p>自己ベストまであと{pointsToBest.toLocaleString('ja-JP')}点</p>
            )}
            <p>{pointsToNextRank === null
              ? '最高の称号に到達！'
              : `次の称号まであと${pointsToNextRank.toLocaleString('ja-JP')}点`}</p>
          </div>
        </div>
        <dl className="result-stats">
          <div>
            <dt>正解数</dt>
            <dd>{correctCount} 問</dd>
          </div>
          <div>
            <dt>ミス数</dt>
            <dd>{missCount} 回</dd>
          </div>
          <div>
            <dt>正確率</dt>
            <dd>{(accuracy * 100).toFixed(1)} %</dd>
          </div>
          <div>
            <dt>平均回答</dt>
            <dd>{averageAnswerSeconds.toFixed(1)} 秒/問</dd>
          </div>
          <div>
            <dt>最大コンボ</dt>
            <dd>{maxCombo} 連続</dd>
          </div>
        </dl>
        <section className="result-review" aria-labelledby="result-review-heading">
          <h2 id="result-review-heading">復習リスト</h2>
          {reviewQuestions.length === 0 ? (
            <p>復習する問題はありません。</p>
          ) : (
            <ul>
              {reviewQuestions.map(({ expression, answer, outcome, wrongAnswers }, index) => (
                <li key={index}>
                  <div className="result-review-labels">
                    {wrongAnswers.length > 0 && <span>ミス</span>}
                    {outcome === 'pass' && <span>パス</span>}
                    {outcome === 'timeout' && <span>時間切れ</span>}
                  </div>
                  <div><QuestionExpression expression={expression} /> = <strong>{answer.replace('-', '−')}</strong></div>
                  {wrongAnswers.length > 0 && (
                    <div className="result-review-answers">
                      自分の誤答：{wrongAnswers.map((value) => value.replace('-', '−')).join('、')}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </main>
  )
}
