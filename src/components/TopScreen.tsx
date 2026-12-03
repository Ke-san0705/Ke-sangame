import { readSetsunaBest } from '../lib/setsuna'
import { readStrongEnemy, setsunaRank } from '../lib/setsunaProgress'
import { setsunaDifficulties, setsunaStrongEnemy, type SetsunaDifficulty } from '../lib/setsunaConfig'
import { SetsunaDuelRecord, SetsunaRecords } from './SetsunaScreen'
import { algebraOptions, calculusOptions, geometryOptions } from '../lib/dojoGenreOptions'
import { DojoDifficultyTable } from './DojoDifficultyTable'
import { DifficultyInfo } from './DifficultyInfo'
import { DomainList, GenreSelection } from './GenreSelection'
import { durations, levels, operations, presentations, type GamePresentation, type PlayMode } from '../lib/gameMode'
import { scoreAttackRules } from '../lib/scoreAttack'
import { dojoQuestionGenerators, type DojoDomain } from '../lib/dojoQuestions'
import { SOUND_CONFIG } from '../lib/soundConfig'
import { focusMenuChoice, useMenuNavigation } from '../lib/useMenuNavigation'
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

const operationKeys = Object.keys(operations) as PlayMode['operation'][]
const levelKeys = Object.keys(levels).map(Number) as PlayMode['level'][]

const monsterDomains = ['arithmetic'] as const
const setsunaDifficultyKeys = Object.keys(setsunaDifficulties) as SetsunaDifficulty[]
const modeCards = [
  { mode: 'calculation', description: '分野と難易度を選んで計算を練習' },
  { mode: 'monster', description: '計算でパワーを溜め、モンスターを吹っ飛ばせ!' },
  { mode: 'setsuna', description: '合図を待って、早打ち計算' },
  { mode: 'scoreAttack', description: '毎日変わる問題で60秒のスコア勝負' },
] as const satisfies readonly { mode: GamePresentation; description: string }[]

const domainsSelector = '.domain-options button'
const levelsSelector = '.level-options button'
const timesSelector = '.duration-options button'
const startSelector = '.start-button'
const setupSteps = [levelsSelector, timesSelector, startSelector]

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
  const monster = presentation === 'monster'
  const scoreAttack = presentation === 'scoreAttack'
  const domain = monster ? 'arithmetic' : mode.domain ?? 'arithmetic'
  const availableDomains = monster ? monsterDomains : undefined
  const arithmetic = domain === 'arithmetic'
  const unavailable = !setsuna && !dojoQuestionGenerators[domain]
  const initial = !showSettings ? '.mode-card'
    : chooseGenre || scoreAttack ? domainsSelector : levelsSelector
  const menuRef = useMenuNavigation({
    initial,
    onBack: (control, root) => {
      if (!showSettings) return
      const step = setupSteps.findIndex((selector) => control?.matches(selector))
      if (scoreAttack && step === 2) focusMenuChoice(root, domainsSelector)
      else if (step > 0) {
        focusMenuChoice(root, setupSteps[step - 1]!)
      } else onBack()
    },
    afterConfirm: (control, root) => {
      if (!showSettings || chooseGenre) return
      if (control.matches(domainsSelector)) {
        focusMenuChoice(root, scoreAttack ? startSelector : levelsSelector)
      } else if (control.matches('.operation-options button')) {
        focusMenuChoice(root, levelsSelector)
      } else {
        const step = setupSteps.findIndex((selector) => control.matches(selector))
        if (step >= 0 && step < setupSteps.length - 1) focusMenuChoice(root, setupSteps[step + 1]!)
      }
    },
  })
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
    <main ref={menuRef} className="top-screen" data-mode={showSettings ? presentation : undefined}>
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
        {!showSettings && <h1>計算無双</h1>}
        {showSettings && (
          <div className="mode-settings-header">
            <div className="mode-settings-actions">
              <button type="button" className="mode-settings-back" onClick={onBack}>
                {setsuna ? 'モード選択に戻る' : '1つ戻る'}
              </button>
              {chooseGenre && presentation === 'calculation' && <DojoDifficultyTable />}
            </div>
            <h1>{presentations[presentation]}</h1>
          </div>
        )}
      </header>

      {!showSettings && (
        <div className="mode-cards" role="group" aria-label="ゲームモード">
          {modeCards.map(({ mode: selection, description }) => (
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
        <GenreSelection availableDomains={availableDomains} domain={domain} onSelect={onDomainChange}>
          {scoreAttack && (
            <>
              <p id="score-attack-rules">
                Lv.{scoreAttackRules.level}・{scoreAttackRules.duration}秒・MIX 固定（日本時間0時更新）
              </p>
              {startButton}
            </>
          )}
        </GenreSelection>
      ) : (
        <div className="genre-layout">
          <DomainList availableDomains={availableDomains} selected={domain} onSelect={onDomainChange} />
          <div className="dojo-settings">
            <header className="dojo-settings-heading">
              <h3>難易度設定</h3>
              <DifficultyInfo mode={{ ...mode, domain }} />
            </header>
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
              {accuracyDescription}
            </div>
            {startButton}
          </div>
        </div>
      ))}

      {setsuna && startButton}
      {showSettings && monster && !chooseGenre && (
        <p className="top-replay-records">
          <span>{`累計KO数 ${replayRecords.totalKoCount.toLocaleString('ja-JP')}`}</span>
          <span>{`最多撃破数 ${replayRecords.bestKoCount.toLocaleString('ja-JP')}`}</span>
        </p>
      )}
    </main>
  )
}
