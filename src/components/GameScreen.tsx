import { GeometryFigure } from './GeometryFigure'
import { QuestionExpression } from './QuestionExpression'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { DEFAULT_AUTO_CONFIRM, matchesAnswerDigitCount } from '../lib/autoConfirm'
import { isCorrectAnswer, type Level, type QuestionMode } from '../lib/question-generator'
import { createScoreAttackRandom } from '../lib/scoreAttack'
import { dojoQuestionGenerators, type DojoDomain, type DojoQuestionOptions } from '../lib/dojoQuestions'
import type { Question } from '../lib/question'
import { calculateCharge } from '../lib/charge'
import type { ChargeResult } from '../lib/charge'
import { planRelease, type ReleasePlan, type ReleaseResult } from '../lib/release'
import { calculateScore } from '../lib/score'
import { BATTLE_FEEDBACK } from '../lib/battleUi'
import { advanceCombat, applyCombatAnswer, createCombat, finishCombat } from '../lib/combat'
import { ATTACK_STAGES, COMBAT_CONFIG, ENEMY_STAGE } from '../lib/enemyApproachConfig'
import { attackEffectForStage, queueAttackVisual, type AttackVisual } from '../lib/attackEffects'
import type { BattleMotion } from './BattleStage'
import type { SoundCue } from '../lib/soundEffects'
import { ChargeArena, preloadChargeSprites } from './ChargeArena'
import { ReleaseSequence } from './ReleaseSequence'
import { GameKeypad, gameKey, keypadRows } from './GameKeypad'
import { useReducedEffects } from '../lib/useEffectTimeline'
import { advanceEnemies } from '../lib/enemyApproach'
import { HUNT_TIMING } from '../lib/huntConfig'

const FINAL_INPUT_DRAIN_MS = 50
const START_COUNTDOWN_SECONDS = 3
const TIMER_WARNING_SECONDS = 10
const TIMER_SOUND_SECONDS = 5
const PASS_PENALTY_MS = 3_000
const PASS_REVEAL_MS = 1_000

type ReviewQuestion = Pick<Question, 'expression' | 'answer'> & {
  outcome: 'miss' | 'pass' | 'timeout'
  wrongAnswers: string[]
}

export type GameResult = ReturnType<typeof calculateScore> & {
  correctCount: number
  charge?: ChargeResult
  release?: ReleaseResult
  maxCombo: number
  battleOutcome?: 'defeat'
  averageAnswerSeconds: number
  paceCurve?: number[]
  reviewQuestions: ReviewQuestion[]
}

type GameScreenProps = DojoQuestionOptions & {
  domain?: DojoDomain
  scoreAttackDay?: string
  level: Level
  mode: QuestionMode
  duration: number | 'accuracy'
  autoConfirm?: boolean
  skipCountdown?: boolean
  showMonsterBattle?: boolean
  lowPower?: boolean
  bestCurve?: number[]
  onSound?: (cue: SoundCue, combo?: number) => void
  onFinish: (result: GameResult) => void
}

export function GameScreen({
  domain = 'arithmetic', scoreAttackDay, geometryMode, algebraMode, calculusMode, level, mode, duration, skipCountdown = false, showMonsterBattle = false, lowPower = false,
  autoConfirm = DEFAULT_AUTO_CONFIRM, bestCurve, onSound, onFinish,
}: GameScreenProps) {
  const accuracyMode = duration === 'accuracy'
  const reducedEffects = useReducedEffects()
  const [combat, setCombat] = useState(createCombat)
  const latestCombat = useRef(combat)
  const lastCombatTick = useRef(0)
  const initialTimeMs = accuracyMode ? 0 : duration * 1000
  const [{ generateQuestion, firstQuestion }] = useState(() => {
    const createGenerator = dojoQuestionGenerators[domain]
    if (!createGenerator) throw new Error(`No question generator for ${domain}`)
    const random = scoreAttackDay === undefined ? undefined : createScoreAttackRandom(scoreAttackDay, domain)
    const generateQuestion = createGenerator(level, mode, { geometryMode, algebraMode, calculusMode }, random)
    return { generateQuestion, firstQuestion: generateQuestion() }
  })
  const [question, setQuestion] = useState(firstQuestion)
  const [answer, setAnswer] = useState('')
  const latestAnswer = useRef('')
  const [showPassAnswer, setShowPassAnswer] = useState(false)
  const passTimeout = useRef<number | undefined>(undefined)
  const reviewQuestions = useRef<ReviewQuestion[]>([])
  const currentQuestion = useRef(firstQuestion)
  const wrongAnswers = useRef<string[]>([])
  const currentQuestionResolved = useRef(false)
  const [counts, setCounts] = useState({ correctCount: 0, incorrectCount: 0, passCount: 0, combo: 0, maxCombo: 0, criticalCount: 0 })
  const latestCounts = useRef(counts)
  const [attacks, setAttacks] = useState<readonly AttackVisual[]>([])
  const [battleMotion, setBattleMotion] = useState<BattleMotion>()
  const motionId = useRef(0)
  const [comboNotice, setComboNotice] = useState<number>()
  const comboTimeout = useRef<number | undefined>(undefined)
  const { correctCount, incorrectCount, passCount } = counts
  const [countdown, setCountdown] = useState(skipCountdown ? 0 : START_COUNTDOWN_SECONDS)
  const [ending, setEnding] = useState<{
    phase: 'finish' | 'release'
    result: GameResult
    finale: ReleasePlan
  }>()
  const timedHunt = showMonsterBattle && !accuracyMode
  const playing = countdown === 0 && ending === undefined
  const showingFinish = ending?.phase === 'finish'
  const [remaining, setRemaining] = useState(initialTimeMs)
  const deadline = useRef(0)
  const deadlineTimeout = useRef<number | undefined>(undefined)
  const gameStartedAt = useRef(0)
  const [elapsedSecond, setElapsedSecond] = useState(0)
  const correctPerSecond = useRef<number[] | undefined>(undefined)
  const questionStartedAt = useRef(0)
  const totalCorrectAnswerMs = useRef(0)
  const lastCountdownSecond = useRef(0)
  const finished = useRef(false)

  const acceptsDecimal = level >= 2
  const acceptsNegative = level >= 3 || domain === 'calculus'
    || (domain === 'algebra' && algebraMode === 'quadratic' && level === 2)
  const autoConfirmNegative = domain === 'calculus' && !showMonsterBattle

  function completeAttack(id: number, replace: boolean) {
    setAttacks((current) => current.filter((attack) => replace ? attack.id > id : attack.id !== id))
  }

  function updateAnswer(value: string) {
    latestAnswer.current = value
    setAnswer(value)
  }

  function updateCombat(next: typeof combat) {
    if (latestCombat.current === next) return
    if (next.hp < latestCombat.current.hp) {
      setBattleMotion({ cue: 'hit', trigger: ++motionId.current })
      onSound?.('damage')
    }
    latestCombat.current = next
    setCombat(next)
  }

  function advanceBattle(now: number) {
    if (!showMonsterBattle || now <= lastCombatTick.current) return
    const current = latestCombat.current
    const seconds = (now - lastCombatTick.current) / 1_000
    const options = { lowPower: lowPower || reducedEffects }
    updateCombat(accuracyMode
      ? { ...current, ...advanceEnemies(current, seconds, level, current.combo, options) }
      : advanceCombat(current, seconds, level, options))
    lastCombatTick.current = now
    if (latestCombat.current.phase === 'defeat') finish()
  }

  function recordAnswer(kind: 'correctCount' | 'incorrectCount' | 'passCount', critical = false) {
    const current = latestCounts.current
    const combo = kind === 'correctCount' ? current.combo + 1 : 0
    const next = {
      ...current,
      [kind]: current[kind] + 1,
      combo,
      maxCombo: Math.max(current.maxCombo, combo),
      criticalCount: current.criticalCount + Number(critical),
    }
    latestCounts.current = next
    setCounts(next)
    if (showMonsterBattle) {
      if (kind === 'passCount') return
      const previous = latestCombat.current
      const battle = applyCombatAnswer(previous, kind === 'correctCount' ? 'correct' : 'incorrect')
      updateCombat(battle)
      if (kind === 'correctCount') {
        const stage = ATTACK_STAGES.find(({ stage }) => stage === battle.attackStage) ?? ATTACK_STAGES[0]
        const attack = { id: next.correctCount, stage: stage.stage, hits: battle.lastHits }
        setAttacks((current) => queueAttackVisual(current, attack))
        onSound?.(attackEffectForStage(stage.stage).sound, battle.combo)
      }
      const battleCombo = battle.combo
      window.clearTimeout(comboTimeout.current)
      setComboNotice(battleCombo >= BATTLE_FEEDBACK.comboMinimum ? battleCombo : undefined)
      if (battleCombo >= BATTLE_FEEDBACK.comboMinimum) {
        comboTimeout.current = window.setTimeout(() => setComboNotice(undefined), BATTLE_FEEDBACK.comboDurationMs)
      }
    }
  }

  function recordReviewQuestion(outcome: ReviewQuestion['outcome']) {
    const { expression, answer } = currentQuestion.current
    reviewQuestions.current.push({ expression, answer, outcome, wrongAnswers: wrongAnswers.current })
  }

  function finish() {
    if (finished.current) return
    finished.current = true
    if (!currentQuestionResolved.current) {
      recordReviewQuestion(wrongAnswers.current.length > 0 ? 'miss' : 'timeout')
    }
    const finalCounts = latestCounts.current
    const { correctCount, maxCombo } = finalCounts
    let cumulativeCorrect = 0
    const paceCurve = correctPerSecond.current?.map((count) => {
      cumulativeCorrect += count
      return cumulativeCorrect
    })
    const defeated = showMonsterBattle && (accuracyMode || latestCombat.current.phase === 'defeat')
    const ultimate = timedHunt && !defeated
    if (ultimate) updateCombat(finishCombat(latestCombat.current))
    else if (!defeated && !accuracyMode) onSound?.('timeUp')
    const result: GameResult = {
      correctCount,
      maxCombo,
      ...(defeated && { battleOutcome: 'defeat' as const }),
      ...(showMonsterBattle && {
        charge: { power: calculateCharge(finalCounts), criticalCount: finalCounts.criticalCount },
      }),
      ...calculateScore({ ...finalCounts, level }),
      paceCurve,
      reviewQuestions: reviewQuestions.current,
      averageAnswerSeconds: correctCount === 0 ? 0 : totalCorrectAnswerMs.current / correctCount / 1000,
    }
    if (ultimate && result.charge) {
      setRemaining(0)
      const finale = planRelease(result.charge.power, latestCombat.current)
      setEnding({ phase: 'finish', result: { ...result, release: finale.result }, finale })
    } else {
      onFinish(result)
    }
  }

  function updateRemaining(timeLeft: number) {
    setRemaining(timeLeft)
    const seconds = Math.ceil(timeLeft / 1000)
    if (seconds >= 1 && seconds <= TIMER_SOUND_SECONDS && seconds < lastCountdownSecond.current) {
      onSound?.('countdown')
    }
    lastCountdownSecond.current = seconds
  }

  function nextQuestion(now: number) {
    questionStartedAt.current = now
    currentQuestionResolved.current = false
    wrongAnswers.current = []
    const next = generateQuestion()
    currentQuestion.current = next
    setQuestion(next)
  }

  function handleKey(key: string, eventTime?: number) {
    if (finished.current || currentQuestionResolved.current || passTimeout.current !== undefined) return
    const now = performance.now()
    const answerTime = eventTime ?? now
    if (answerTime < questionStartedAt.current || answerTime > deadline.current) return
    if (key === 'pass' && now >= deadline.current) return
    const bufferedAnswer = latestAnswer.current
    const digit = /^\d$/.test(key)
    const acceptsKey = digit
      || (key === '.' && acceptsDecimal && !bufferedAnswer.includes('.'))
      || (key === '-' && acceptsNegative && bufferedAnswer === '')
    const answer = acceptsKey ? bufferedAnswer + key : bufferedAnswer
    const submit = key === 'Enter'
      || (autoConfirm && digit && matchesAnswerDigitCount(answer, currentQuestion.current.answer, autoConfirmNegative))
    if (key === 'pass' || submit) advanceBattle(Math.min(answerTime, deadline.current))
    if (finished.current) return

    switch (submit ? 'Enter' : key) {
      case 'C':
        updateAnswer('')
        return
      case 'pass': {
        recordAnswer('passCount')
        currentQuestionResolved.current = true
        recordReviewQuestion('pass')
        if (accuracyMode) {
          finish()
          return
        }
        deadline.current -= PASS_PENALTY_MS
        updateRemaining(Math.max(0, deadline.current - now))
        updateAnswer('')
        setShowPassAnswer(true)
        if (timedHunt) {
          window.clearTimeout(deadlineTimeout.current)
          if (now >= deadline.current) {
            finish()
            return
          }
          deadlineTimeout.current = window.setTimeout(() => {
            advanceBattle(deadline.current)
            finish()
          }, Math.ceil(deadline.current - performance.now()))
        }
        passTimeout.current = window.setTimeout(() => {
          passTimeout.current = undefined
          const nextQuestionTime = performance.now()
          if (nextQuestionTime >= deadline.current) {
            finish()
            return
          }
          setShowPassAnswer(false)
          nextQuestion(nextQuestionTime)
        }, PASS_REVEAL_MS)
        return
      }
      case 'Enter':
        if (answer === '') return
        updateAnswer('')
        if (isCorrectAnswer(currentQuestion.current, answer)) {
          const elapsedMs = Math.max(0, answerTime - questionStartedAt.current)
          totalCorrectAnswerMs.current += elapsedMs
          if (correctPerSecond.current) {
            // 配列の各要素は、その経過秒に到達した時点の累積正解数になる。
            const second = Math.ceil(Math.max(0, answerTime - gameStartedAt.current) / 1000)
            correctPerSecond.current[second] += 1
          }
          const critical = showMonsterBattle && elapsedMs <= HUNT_TIMING.criticalWindowMs[level]
          recordAnswer('correctCount', critical)
          if (!showMonsterBattle) onSound?.('correct', latestCounts.current.combo)
          if (wrongAnswers.current.length > 0) recordReviewQuestion('miss')
          if (now < deadline.current) {
            nextQuestion(now)
          } else {
            currentQuestionResolved.current = true
          }
        } else {
          if (!showMonsterBattle) onSound?.('incorrect')
          recordAnswer('incorrectCount')
          wrongAnswers.current.push(answer)
          if (accuracyMode) {
            currentQuestionResolved.current = true
            recordReviewQuestion('miss')
            finish()
            return
          }
          if (showMonsterBattle) {
            recordReviewQuestion('miss')
            if (latestCombat.current.phase === 'defeat') {
              currentQuestionResolved.current = true
              finish()
              return
            }
            if (now < deadline.current) nextQuestion(now)
            else currentQuestionResolved.current = true
          }
        }
        return
      default:
        if (acceptsKey) updateAnswer(answer)
    }
  }

  const handleKeyboard = useEffectEvent((event: KeyboardEvent) => {
    const key = gameKey(event)
    if (!key) return
    event.preventDefault()
    if (event.repeat && (key === 'pass' || key === 'Enter')) return
    handleKey(key, event.isTrusted ? event.timeStamp : undefined)
  })

  const updateTimer = useEffectEvent(() => {
    if (finished.current) return false
    const now = performance.now()
    advanceBattle(Math.min(now, deadline.current))
    if (finished.current || accuracyMode) return false
    const timeLeft = Math.max(0, deadline.current - now)
    if (bestCurve) {
      const seconds = Math.floor((now - gameStartedAt.current) / 1000)
      setElapsedSecond(Math.min(bestCurve.length - 1, seconds))
    }
    updateRemaining(timeLeft)
    if (timedHunt && timeLeft === 0) {
      finish()
      return false
    }
    return timeLeft === 0 && passTimeout.current === undefined
  })

  const finishOnTimeUp = useEffectEvent(() => {
    if (performance.now() >= deadline.current) {
      advanceBattle(deadline.current)
      finish()
    }
  })

  useEffect(() => {
    if (skipCountdown) return
    let count = START_COUNTDOWN_SECONDS
    const interval = window.setInterval(() => {
      count -= 1
      setCountdown(count)
      if (count === 0) window.clearInterval(interval)
    }, 1_000)
    return () => window.clearInterval(interval)
  }, [skipCountdown])

  useEffect(() => {
    if (!playing) return
    const now = performance.now()
    correctPerSecond.current = duration === 'accuracy' ? undefined : Array<number>(duration + 1).fill(0)
    gameStartedAt.current = now
    questionStartedAt.current = now
    lastCountdownSecond.current = Math.ceil(initialTimeMs / 1000) + 1
    lastCombatTick.current = now
    deadline.current = accuracyMode ? Infinity : now + initialTimeMs
    let finishTimeout: number | undefined
    const tick = () => {
      if (!updateTimer() || finishTimeout !== undefined) return
      // Give queued input time to reach the handlers. The deadline still gates event timestamps.
      finishTimeout = window.setTimeout(() => {
        finishTimeout = undefined
        finishOnTimeUp()
      }, FINAL_INPUT_DRAIN_MS)
    }
    const interval = !accuracyMode || showMonsterBattle ? window.setInterval(tick, ENEMY_STAGE.tickMs) : undefined
    if (!accuracyMode) deadlineTimeout.current = window.setTimeout(tick, initialTimeMs)
    const onKeyDown = (event: KeyboardEvent) => handleKeyboard(event)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(deadlineTimeout.current)
      window.clearTimeout(finishTimeout)
      window.clearTimeout(passTimeout.current)
      window.clearTimeout(comboTimeout.current)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [accuracyMode, duration, initialTimeMs, playing, showMonsterBattle])

  useEffect(() => {
    if (showMonsterBattle) preloadChargeSprites()
  }, [showMonsterBattle])

  useEffect(() => {
    if (ending?.phase !== 'finish') return
    const timeout = window.setTimeout(() => {
      setEnding({ ...ending, phase: 'release' })
    }, HUNT_TIMING.finishDisplayMs)
    return () => window.clearTimeout(timeout)
  }, [ending])

  if (ending?.phase === 'release') {
    return (
      <ReleaseSequence
        plan={ending.finale}
        lowPower={lowPower}
        onSound={onSound}
        onComplete={() => onFinish(ending.result)}
      />
    )
  }

  if (countdown > 0) {
    return (
      <main className="game-screen game-start-countdown" aria-label="ゲーム">
        <div role="status" aria-label="開始までの秒数">{countdown}</div>
      </main>
    )
  }

  const paceDifference = bestCurve ? correctCount - bestCurve[elapsedSecond] : undefined
  const remainingSeconds = Math.ceil(remaining / 1000)
  const { score } = calculateScore({ ...counts, level })
  const percentage = accuracyMode ? 0 : Math.min(100, remaining / initialTimeMs * 100)
  const keypad = [...keypadRows, '0']
  if (acceptsNegative) keypad.push('−')
  if (acceptsDecimal) keypad.push('.')

  return (
    <main className={showMonsterBattle ? 'game-screen game-screen-charge battle-screen' : 'game-screen'} aria-label="ゲーム">
      {showMonsterBattle ? (
        <header className="battle-hud" data-accuracy={accuracyMode}>
          {!accuracyMode && (
            <div className="battle-stat game-time">
              <span>残り時間</span>
              <strong
                role="timer"
                aria-label="残り時間"
                data-time={remainingSeconds <= TIMER_WARNING_SECONDS ? 'low' : 'normal'}
              >
                {remainingSeconds}
              </strong>
            </div>
          )}
          {!accuracyMode && (
            <div className="battle-stat battle-health">
              <span>HP</span>
              <meter aria-label="HP" min={0} max={COMBAT_CONFIG.maxHp} value={combat.hp} />
            </div>
          )}
          <div className="battle-stat">
            <span>討伐数</span>
            <strong>{combat.defeated}</strong>
          </div>
        </header>
      ) : (
        <header className="game-hud">
          {!accuracyMode && (
            <div className="game-timer-bar" aria-hidden="true">
              <div
                className="game-timer-fill"
                data-time={remainingSeconds <= TIMER_WARNING_SECONDS ? 'low' : 'normal'}
                style={{ width: `${percentage}%` }}
              />
            </div>
          )}
          <div className="game-status">
            {!accuracyMode && (
              <div className="game-time">
                <strong className="game-stat-value" role="timer" aria-label="残り時間">
                  {remainingSeconds}
                </strong>
              </div>
            )}
            <div className="game-score" role="group" aria-label="暫定スコア">
              <span className="game-stat-label" aria-hidden="true">スコア（暫定）</span>
              <strong className="game-stat-value">{score.toLocaleString('ja-JP')}</strong>
            </div>
            <span className="game-correct">正解 {correctCount}</span>
            <span
              key={incorrectCount}
              className={incorrectCount > 0 ? 'game-misses game-feedback-pop' : 'game-misses'}
            >
              ミス {incorrectCount + passCount}
            </span>
            {paceDifference !== undefined && (
              <span className="game-pace">
                {`ベスト比 ${paceDifference > 0 ? '+' : paceDifference < 0 ? '−' : ''}${Math.abs(paceDifference)}問`}
              </span>
            )}
          </div>
        </header>
      )}
      {showMonsterBattle && (
        <ChargeArena correctCount={correctCount} battle={{
          lowPower,
          frozen: showingFinish,
          enemies: combat.enemies,
          attacks: showingFinish ? [] : attacks,
          onAttackComplete: completeAttack,
          stage: combat.attackStage,
          motion: showingFinish ? undefined : battleMotion,
          foreground: (
            <div className="battle-feedback" role="status">
              {!showingFinish && comboNotice !== undefined && <strong key={correctCount} className="battle-combo">{comboNotice} COMBO</strong>}
            </div>
          ),
        }} />
      )}
      <GameProblem
        wrapPrompt={domain !== 'arithmetic'}
        expression={question.expression}
        figure={question.figure}
        answer={(showPassAnswer ? question.answer : answer).replace('-', '−')}
        showPassAnswer={showPassAnswer}
      />
      <GameKeypad keys={keypad} disabled={showPassAnswer || showingFinish} onKey={handleKey} />
      <div className="game-shortcuts">
        <span>{autoConfirm && (autoConfirmNegative || !question.answer.startsWith('-')) ? '桁数が合うと確定' : 'Enter：決定'}</span>
        <span>Backspace：クリア</span>
        <button type="button" disabled={showPassAnswer || showingFinish} onClick={() => handleKey('pass')}>Tab：パス</button>
      </div>
      {showingFinish && <div className="game-finish" role="status">FINISH</div>}
    </main>
  )
}

function fitText(element: HTMLElement, availableWidth: number) {
  element.style.removeProperty('--game-text-scale')
  const width = () => element.getBoundingClientRect().width
  if (width() <= availableWidth) return

  // The layout stays readable and scrollable if even the minimum size is too wide.
  let min = 0
  let max = 1
  for (let step = 0; step < 8; step++) {
    const scale = (min + max) / 2
    element.style.setProperty('--game-text-scale', String(scale))
    if (width() <= availableWidth) min = scale
    else max = scale
  }
  element.style.setProperty('--game-text-scale', String(min))
}

function GameProblem({ expression, figure, answer, showPassAnswer, wrapPrompt }: {
  expression: string
  figure?: Question['figure']
  answer: string
  showPassAnswer: boolean
  wrapPrompt: boolean
}) {
  const viewport = useRef<HTMLDivElement>(null)
  const lines = useRef<HTMLDivElement>(null)
  const expressionText = useRef<HTMLSpanElement>(null)
  const answerText = useRef<HTMLSpanElement>(null)

  useLayoutEffect(() => {
    const container = viewport.current
    const group = lines.current
    const equation = expressionText.current
    const input = answerText.current
    if (!container || !group || !equation || !input) return

    let lastWidth = 0
    const fit = () => {
      const width = container.clientWidth
      lastWidth = width
      if (getComputedStyle(group).display === 'flex') {
        equation.style.removeProperty('--game-text-scale')
        input.style.removeProperty('--game-text-scale')
        fitText(group, width)
      } else {
        group.style.removeProperty('--game-text-scale')
        fitText(equation, width)
        fitText(input, width)
      }
    }

    fit()
    const observer = new ResizeObserver(() => {
      if (container.clientWidth !== lastWidth) fit()
    })
    observer.observe(container)
    document.fonts?.addEventListener('loadingdone', fit)
    return () => {
      observer.disconnect()
      document.fonts?.removeEventListener('loadingdone', fit)
    }
  }, [expression, answer, showPassAnswer])

  return (
    <div className={`game-problem${wrapPrompt ? ' game-problem--wrap-prompt' : ''}${figure ? ' game-problem--figure' : ''}`}>
      {figure && <GeometryFigure figure={figure} />}
      <div className="game-problem-viewport" ref={viewport}>
        <div className="game-problem-lines" ref={lines}>
          <div className="game-problem-line">
            <span className="game-expression" ref={expressionText}><QuestionExpression expression={expression} /> =</span>
          </div>
          <div className="game-problem-line">
            <span
              className="game-answer"
              ref={answerText}
              role={showPassAnswer ? 'status' : undefined}
              aria-label={showPassAnswer ? undefined : '入力した答え'}
            >
              {showPassAnswer ? `正解：${answer}` : answer}
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
