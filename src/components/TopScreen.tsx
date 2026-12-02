import type { GeometryMode } from '../lib/geometry-questions'
import type { AlgebraMode } from '../lib/algebra-questions'
import type { CalculusMode } from '../lib/calculus-questions'
import { readSetsunaBest } from '../lib/setsuna'
import { readStrongEnemy, setsunaRank } from '../lib/setsunaProgress'
import { setsunaDifficulties, setsunaStrongEnemy, type SetsunaDifficulty } from '../lib/setsunaConfig'
import { SetsunaDuelRecord, SetsunaRecords } from './SetsunaScreen'
import { DifficultyInfo } from './DifficultyInfo'
import { DomainList, GenreSelection } from './GenreSelection'
import { durations, levels, operations, presentations, type GamePresentation, type PlayMode } from '../lib/gameMode'
import { scoreAttackRules } from '../lib/scoreAttack'
import { domains, dojoQuestionGenerators, type DojoDomain } from '../lib/dojoQuestions'
import { SOUND_CONFIG } from '../lib/soundConfig'
import type { ReplayRecords } from '../lib/replayRecords'

type TopScreenProps = {
  mode: PlayMode
  replayRecords: ReplayRecords
  presentation: GamePresentation
  showSettings: boolean
  chooseGenre: boolean
  onDomainChange: (domain: DojoDomain) => void
  onBack: () => void
  setsunaDifficulty: SetsunaDifficulty
  setsunaAccuracy: boolean
  onSetsunaAccuracyChange: (enabled: boolean) => void
  onSetsunaRematch: () => void
  onSetsunaDifficultyChange: (difficulty: SetsunaDifficulty) => void
  onPresentationChange: (presentation: GamePresentation) => void
  volume: number
  onVolumeChange: (volume: number) => void
  autoConfirm: boolean
  onAutoConfirmChange: (enabled: boolean) => void
  muted: boolean
  onToggleMute: () => void
  onModeChange: (mode: PlayMode) => void
  onStart: () => void
  onRanking: () => void
}

const geometryOptions = [
  ['triangle', '三角形'],
  ['quadrilateral', '四角形'],
  ['circle', '円'],
  ['mix', 'MIX'],
] as const satisfies readonly (readonly [GeometryMode, string])[]

const algebraOptions = [
  ['linear', '1次方程式'],
  ['quadratic', '2次方程式'],
  ['system', '連立方程式'],
  ['mix', 'MIX'],
] as const satisfies readonly (readonly [AlgebraMode, string])[]
const calculusOptions = [
  ['derivative', '微分のみ'],
  ['integral', '積分のみ'],
  ['mix', 'MIX'],
] as const satisfies readonly (readonly [CalculusMode, string])[]
const operationKeys = Object.keys(operations) as PlayMode['operation'][]
const levelKeys = Object.keys(levels).map(Number) as PlayMode['level'][]

const setsunaDifficultyKeys = Object.keys(setsunaDifficulties) as SetsunaDifficulty[]
const modeCards = [
  { mode: 'calculation', symbol: '＋', description: '分野と難易度を選んで計算を練習' },
  { mode: 'monster', symbol: '⚔', description: '計算に正解してモンスターを討伐' },
  { mode: 'setsuna', symbol: '⚡︎', description: '合図を待ち、相手より速く解答' },
  { mode: 'scoreAttack', symbol: '★', description: '毎日変わる問題で60秒のスコア勝負' },
] as const satisfies readonly { mode: GamePresentation; symbol: string; description: string }[]

function focusSettingsHeading(heading: HTMLHeadingElement | null) {
  heading?.focus()
}

export function TopScreen({
  mode, replayRecords, presentation, showSettings, chooseGenre, onDomainChange, onBack, onPresentationChange, setsunaDifficulty, onSetsunaDifficultyChange,
  setsunaAccuracy, onSetsunaAccuracyChange,
  autoConfirm, onAutoConfirmChange, volume, onVolumeChange, muted, onToggleMute, onModeChange, onStart, onRanking, onSetsunaRematch,
}: TopScreenProps) {
  const { min, max, step } = SOUND_CONFIG.volumeControl
  const setsuna = showSettings && presentation === 'setsuna' ? {
    best: readSetsunaBest(setsunaDifficulty, setsunaAccuracy),
    strongEnemy: readStrongEnemy(setsunaDifficulty, setsunaAccuracy),
  } : null
  const dojo = presentation === 'calculation'
  const scoreAttack = presentation === 'scoreAttack'
  const chooseDomain = dojo || scoreAttack
  const domain = chooseDomain ? mode.domain ?? 'arithmetic' : 'arithmetic'
  const arithmetic = domain === 'arithmetic'
  const unavailable = chooseDomain && !dojoQuestionGenerators[domain]
  const volumePercent = Math.round(volume * max)
  const accuracyDescription = <p id="dojo-accuracy-description">時間無制限・ミス1回（パス含む）で終了</p>
  const startButton = (
    <>
      <button type="button" className="start-button" onClick={onStart} disabled={unavailable}
        aria-describedby={unavailable ? 'dojo-start-status' : scoreAttack ? 'score-attack-rules' : undefined}>START</button>
      {unavailable && <p id="dojo-start-status" role="status">この分野は問題が未登録のため開始できません。</p>}
    </>
  )
  return (
    <main className="top-screen">
      <header className="top-header">
        <div className="top-controls">
          <button type="button" className="mute-button" aria-pressed={muted} onClick={onToggleMute}>
            ミュート<span aria-hidden="true">{muted ? ' ON' : ' OFF'}</span>
          </button>
          <label className="volume-control">
            音量
            <input type="range" min={min} max={max} step={step} value={volumePercent}
              aria-valuetext={`${volumePercent}%`}
              onChange={(event) => onVolumeChange(event.currentTarget.valueAsNumber / max)} />
          </label>
          <button type="button" className="ranking-button" onClick={onRanking}>ランキング</button>
        </div>
        <button type="button" className="auto-confirm-button" aria-pressed={autoConfirm}
          onClick={() => onAutoConfirmChange(!autoConfirm)}>
          自動で確定する<span aria-hidden="true">{autoConfirm ? ' ON' : ' OFF'}</span>
        </button>
        <h1>計算無双</h1>
        {showSettings && (
          <div className="mode-settings-header">
            <button type="button" onClick={onBack}>{chooseDomain ? '1つ戻る' : 'モード選択に戻る'}</button>
            <h2 key={chooseGenre ? 'genre' : presentation} ref={focusSettingsHeading} tabIndex={-1}>{presentations[presentation]}</h2>
          </div>
        )}
      </header>

      {!showSettings && (
        <div className="mode-cards" role="group" aria-label="ゲームモード">
          {modeCards.map(({ mode: selection, symbol, description }) => (
            <button
              key={selection}
              type="button"
              className="mode-card"
              data-mode={selection}
              data-selected={presentation === selection}
              aria-labelledby={`mode-name-${selection}`}
              aria-describedby={`mode-description-${selection}`}
              onClick={() => onPresentationChange(selection)}
            >
              <span className="mode-card-symbol" aria-hidden="true">{symbol}</span>
              <span className="mode-card-name" id={`mode-name-${selection}`}>{presentations[selection]}</span>
              <span className="mode-card-description" id={`mode-description-${selection}`}>{description}</span>
            </button>
          ))}
        </div>
      )}

      {showSettings && (setsuna ? (
        <section className="setsuna-setup" aria-labelledby="setsuna-difficulty">
          <h2 id="setsuna-difficulty">計算難易度</h2>
          <div className="level-options" role="group" aria-labelledby="setsuna-difficulty">
            {setsunaDifficultyKeys.map((difficulty) => (
              <button
                key={difficulty}
                type="button"
                aria-pressed={setsunaDifficulty === difficulty}
                onClick={() => onSetsunaDifficultyChange(difficulty)}
              >
                {setsunaDifficulties[difficulty].label}
              </button>
            ))}
          </div>
          <div className="duration-options" role="group" aria-label="制限時間">
            <button type="button" aria-pressed={!setsunaAccuracy} onClick={() => onSetsunaAccuracyChange(false)}>
              通常
            </button>
            <button type="button" className="accuracy-option" aria-pressed={setsunaAccuracy}
              aria-describedby="setsuna-accuracy-description" onClick={() => onSetsunaAccuracyChange(true)}>
              正確
            </button>
          </div>
          <p id="setsuna-accuracy-description">時間無制限・ミス1回（パス含む）で終了</p>
          <SetsunaRecords best={setsuna.best} rank={setsunaRank(setsunaDifficulty, setsuna.best, setsuna.strongEnemy)} />
          <details className="setsuna-rematches">
            <summary>強敵・個別再戦</summary>
            {setsuna.strongEnemy.unlocked ? (
              <div className="setsuna-rematch">
                <button type="button" onClick={onSetsunaRematch}>{setsunaStrongEnemy.label}に再戦</button>
                <SetsunaDuelRecord record={setsuna.strongEnemy.rematch} />
              </div>
            ) : <p>？？？（未遭遇）</p>}
          </details>
        </section>
      ) : chooseGenre || scoreAttack ? (
        <GenreSelection domain={domain} onSelect={onDomainChange}>
          {scoreAttack && (
            <>
              <p id="score-attack-rules">
                選択中の分野 {domains[domain]}<br />
                Lv.{scoreAttackRules.level}・{scoreAttackRules.duration}秒・MIX 固定（出題は日本時間0時に更新）
              </p>
              {startButton}
            </>
          )}
        </GenreSelection>
      ) : (
        <div className={dojo ? 'genre-layout' : 'monster-settings'}>
          {dojo && <DomainList selected={domain} onSelect={onDomainChange} />}
          <div className={dojo ? 'dojo-settings' : 'monster-settings'}>
            {dojo && (
              <header className="dojo-settings-heading">
                <h3>難易度設定</h3>
                <DifficultyInfo mode={{ ...mode, domain }} />
              </header>
            )}
            {arithmetic && (
              <div className="operation-options" role="group" aria-label="演算">
                {operationKeys.map((operation) => (
                  <button
                    key={operation}
                    type="button"
                    className={operation === 'mix' ? 'mix-option' : undefined}
                    aria-label={operations[operation].label}
                    aria-pressed={mode.operation === operation}
                    onClick={() => onModeChange({ ...mode, operation })}
                  >
                    {operations[operation].symbol}
                  </button>
                ))}
              </div>
            )}

            {domain === 'geometry' && (
              <div className="operation-options domain-operation-options" role="group" aria-label="図形の出題範囲">
                {geometryOptions.map(([selection, label]) => (
                  <button
                    key={selection}
                    type="button"
                    aria-pressed={(mode.geometryMode ?? 'mix') === selection}
                    onClick={() => onModeChange({ ...mode, geometryMode: selection })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {domain === 'algebra' && (
              <div className="operation-options domain-operation-options" role="group" aria-label="文字式の出題範囲">
                {algebraOptions.map(([selection, label]) => (
                  <button
                    key={selection}
                    type="button"
                    aria-pressed={(mode.algebraMode ?? 'mix') === selection}
                    onClick={() => onModeChange({ ...mode, algebraMode: selection })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            {domain === 'calculus' && (
              <div className="operation-options domain-operation-options" role="group" aria-label="微積分の出題範囲">
                {calculusOptions.map(([selection, label]) => (
                  <button
                    key={selection}
                    type="button"
                    aria-pressed={(mode.calculusMode ?? 'mix') === selection}
                    onClick={() => onModeChange({ ...mode, calculusMode: selection })}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div className="level-options" role="group" aria-label="レベル">
              {levelKeys.map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={mode.level === level}
                  onClick={() => onModeChange({ ...mode, level })}
                >
                  Lv.{level}{'\u3000'}{levels[level]}
                </button>
              ))}
              {!dojo && <DifficultyInfo />}
            </div>

            <div className="duration-options" role="group" aria-label="制限時間">
              {durations.map((duration) => (
                <button
                  key={duration}
                  type="button"
                  aria-pressed={mode.duration === duration}
                  onClick={() => onModeChange({ ...mode, duration })}
                >
                  {duration}秒
                </button>
              ))}
              <button
                type="button"
                className="accuracy-option"
                aria-describedby="dojo-accuracy-description"
                aria-pressed={mode.duration === 'accuracy'}
                onClick={() => onModeChange({ ...mode, duration: 'accuracy' })}
              >
                正確
              </button>
              {dojo && accuracyDescription}
            </div>
            {!dojo && accuracyDescription}
            {dojo && startButton}
          </div>
        </div>
      ))}

      {showSettings && !chooseDomain && startButton}
      <p className="top-replay-records">
        <span>{`累計KO数 ${replayRecords.totalKoCount.toLocaleString('ja-JP')}`}</span>
        <span>{`最大飛距離 ${replayRecords.maxDistanceKm.toLocaleString('ja-JP')} km`}</span>
        <span>{`地球爆破 ${replayRecords.earthExplosionCount.toLocaleString('ja-JP')} 回`}</span>
      </p>
    </main>
  )
}
