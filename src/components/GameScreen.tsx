import { LearningRun, subjectFor } from '../lib/learning'
import { GeometryFigure } from './GeometryFigure'
import { QuestionExpression } from './QuestionExpression'
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_AUTO_CONFIRM, matchesAnswerDigitCount } from '../lib/autoConfirm'
import { isCorrectAnswer, type Level, type QuestionMode } from '../lib/question-generator'
import { createScoreAttackRandom } from '../lib/scoreAttack'
import { dojoQuestionGenerators, type DojoDomain, type DojoQuestionOptions } from '../lib/dojoQuestions'
import type { Question } from '../lib/question'
import { calculateCharge } from '../lib/charge'
import type { ChargeResult } from '../lib/charge'
import type { SmashChargeStep, SmashRankingStats } from '../lib/ranking'
import { calculateScore } from '../lib/score'
import type { SoundCue } from '../lib/soundEffects'
import { HuntField, HuntFinale } from './MonsterHunt'
import { GameKeypad, gameKey, keypadRows } from './GameKeypad'
import { ENEMY_STAGE } from '../lib/enemyApproachConfig'
import { HUNT_TIMING } from '../lib/huntConfig'
import { chargeForMaxSpawnBoost, huntEnemies, huntKoCount, huntPowerPerKo, type HuntCharge } from '../lib/monsterHunt'
import { usePlayAbort, type PlayAbortReason } from '../lib/usePlayAbort'
import { useReducedEffects } from '../lib/useEffectTimeline'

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
  huntKoCount?: number
  smashRankingStats?: SmashRankingStats
  maxCombo: number
  averageAnswerSeconds: number
  paceCurve?: number[]
  reviewQuestions: ReviewQuestion[]
}

type GameScreenProps = DojoQuestionOptions & {
  domain?: DojoDomain
  preview?: boolean
  daily?: boolean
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
  onPlayAbort?: (reason: PlayAbortReason) => void
  onFinish: (result: GameResult) => void
}

export function GameScreen({
  domain = 'arithmetic', preview = false, daily, scoreAttackDay, geometryMode, algebraMode, calculusMode, level, mode, duration, skipCountdown = false, showMonsterBattle = false, lowPower = false,
  autoConfirm = DEFAULT_AUTO_CONFIRM, bestCurve, onSound, onPlayAbort, onFinish: reportResult,
}: GameScreenProps) {
  const [learning] = useState(() => new LearningRun())
  const subject = subjectFor(domain, mode)
  const playElapsed = useRef(0)
  function onFinish(result: GameResult) {
    if (!daily) learning.save(subject, level, playElapsed.current)
    reportResult(result)
  }

  const presentation = showMonsterBattle ? 'monster' : scoreAttackDay === undefined ? 'calculation' : 'scoreAttack'
  const accuracyMode = duration === 'accuracy'
  const reducedEffects = useReducedEffects()
  // Keep the cap fixed for the round so a preference change cannot remove enemies.
  const [limitHuntSprites] = useState(lowPower || reducedEffects)
  const [huntElapsedMs, setHuntElapsedMs] = useState(0)
  const initialTimeMs = accuracyMode ? 0 : duration * 1000
  const [{ generateQuestion, firstQuestion }] = useState(() => {
    const createGenerator = dojoQuestionGenerators[domain]
    if (!createGenerator) throw new Error(`No question generator for ${domain}`)
    const random = scoreAttackDay === undefined ? undefined : createScoreAttackRandom(scoreAttackDay, domain, level)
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
  const [counts, setCounts] = useState({ correctCount: 0, incorrectCount: 0, passCount: 0, combo: 0, maxCombo: 0, criticalCount: 0, huntCharge: [] as (HuntCharge & SmashChargeStep)[] })
  const latestCounts = useRef(counts)
  const { correctCount, incorrectCount, passCount } = counts
  const [countdown, setCountdown] = useState(skipCountdown ? 0 : START_COUNTDOWN_SECONDS)
  const [ending, setEnding] = useState<{
    phase: 'finish' | 'attack'
    result: GameResult & { huntKoCount: number; charge: NonNullable<GameResult['charge']> }
    enemies: ReturnType<typeof huntEnemies>
  }>()
  const timedHunt = showMonsterBattle && !accuracyMode
  const playing = !preview && countdown === 0 && ending === undefined
  const showingFinish = ending?.phase === 'finish'
  const [remaining, setRemaining] = useState(initialTimeMs)
  const deadline = useRef(0)
  const gameStartedAt = useRef(0)
  const [elapsedSecond, setElapsedSecond] = useState(0)
  const correctPerSecond = useRef<number[] | undefined>(undefined)
  const questionStartedAt = useRef(0)
  const totalCorrectAnswerMs = useRef(0)
  const lastCountdownSecond = useRef(0)
  const finished = useRef(false)

  const acceptsDecimal = level >= 2
  const algebraRange = algebraMode ?? 'mix'
  const acceptsNegative = level >= 3 || domain === 'calculus'
    || (domain === 'algebra' && level === 2 && (algebraRange === 'quadratic' || algebraRange === 'mix'))
  const endingEnemies = ending?.enemies
  const enemies = useMemo(() => {
    if (!showMonsterBattle) return []
    return endingEnemies ?? huntEnemies(huntElapsedMs, level, counts.huntCharge, limitHuntSprites)
  }, [showMonsterBattle, endingEnemies, huntElapsedMs, level, counts.huntCharge, limitHuntSprites])

  function updateAnswer(value: string) {
    latestAnswer.current = value
    setAnswer(value)
  }

  function recordAnswer(kind: 'correctCount' | 'incorrectCount' | 'passCount', critical = false, huntAnswerMs?: number) {
    const current = latestCounts.current
    const combo = kind === 'correctCount' ? current.combo + 1 : 0
    const next = {
      ...current,
      [kind]: current[kind] + 1,
      combo,
      maxCombo: Math.max(current.maxCombo, combo),
      criticalCount: current.criticalCount + Number(critical),
    }
    if (huntAnswerMs !== undefined && (current.huntCharge.at(-1)?.power ?? 0) < chargeForMaxSpawnBoost) {
      next.huntCharge = [...current.huntCharge, { elapsedMs: huntAnswerMs, power: calculateCharge(next), combo, critical }]
    }
    latestCounts.current = next
    setCounts(next)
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
    if (!showMonsterBattle && !accuracyMode) onSound?.('timeUp')
    const result: GameResult = {
      correctCount,
      maxCombo,
      ...calculateScore({ ...finalCounts, level }),
      paceCurve,
      reviewQuestions: reviewQuestions.current,
      averageAnswerSeconds: correctCount === 0 ? 0 : totalCorrectAnswerMs.current / correctCount / 1000,
    }
    const elapsed = Math.min(performance.now(), deadline.current) - gameStartedAt.current
    playElapsed.current = elapsed
    if (showMonsterBattle) {
      const charge = { power: calculateCharge(finalCounts), criticalCount: finalCounts.criticalCount }
      const enemies = huntEnemies(elapsed, level, finalCounts.huntCharge, limitHuntSprites)
      const smashRankingStats: SmashRankingStats = {
        elapsedMs: elapsed,
        durationSeconds: accuracyMode ? 0 : duration,
        level,
        correctCount,
        missCount: result.missCount,
        maxCombo,
        criticalCount: charge.criticalCount,
        calculationScore: result.score,
        lowPower: limitHuntSprites,
        chargeSteps: finalCounts.huntCharge.map(({ elapsedMs, combo, critical }) => ({ elapsedMs, combo, critical })),
      }
      const huntResult = {
        ...result, charge, smashRankingStats,
        huntKoCount: accuracyMode ? huntKoCount(charge.power, enemies.length) : enemies.length,
      }
      if (accuracyMode) onFinish(huntResult)
      else setEnding({ phase: 'finish', result: huntResult, enemies })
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
      || (autoConfirm && digit && matchesAnswerDigitCount(answer, currentQuestion.current.answer, acceptsNegative))

    switch (submit ? 'Enter' : key) {
      case 'C':
        updateAnswer('')
        return
      case 'pass': {
        learning.record(currentQuestion.current, subject, null)
        recordAnswer('passCount')
        currentQuestionResolved.current = true
        recordReviewQuestion('pass')
        if (accuracyMode) {
          finish()
          return
        }
        if (!showMonsterBattle) {
          deadline.current -= PASS_PENALTY_MS
          updateRemaining(Math.max(0, deadline.current - now))
        }
        updateAnswer('')
        setShowPassAnswer(true)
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
          learning.record(currentQuestion.current, subject, elapsedMs)
          totalCorrectAnswerMs.current += elapsedMs
          if (correctPerSecond.current) {
            // 配列の各要素は、その経過秒に到達した時点の累積正解数になる。
            const second = Math.ceil(Math.max(0, answerTime - gameStartedAt.current) / 1000)
            correctPerSecond.current[second] += 1
          }
          const critical = showMonsterBattle && elapsedMs <= HUNT_TIMING.criticalWindowMs[level]
          recordAnswer('correctCount', critical, showMonsterBattle ? answerTime - gameStartedAt.current : undefined)
          onSound?.('correct', latestCounts.current.combo)
          if (wrongAnswers.current.length > 0) recordReviewQuestion('miss')
          if (now < deadline.current) {
            nextQuestion(now)
          } else {
            currentQuestionResolved.current = true
          }
        } else {
          onSound?.('incorrect')
          learning.record(currentQuestion.current, subject, null)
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
    if (event.key === 'Enter' && event.target instanceof Element && event.target.closest('.abort-game')) return
    if (event.key === 'Tab' && event.shiftKey) return
    const key = gameKey(event)
    if (!key) return
    event.preventDefault()
    if (event.repeat && (key === 'pass' || key === 'Enter')) return
    handleKey(key, event.isTrusted ? event.timeStamp : undefined)
  })

  const updateTimer = useEffectEvent(() => {
    if (finished.current) return false
    const now = performance.now()
    if (showMonsterBattle) setHuntElapsedMs(Math.min(now, deadline.current) - gameStartedAt.current)
    if (accuracyMode) return false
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
    const deadlineTimeout = accuracyMode ? undefined : window.setTimeout(tick, initialTimeMs)
    const onKeyDown = (event: KeyboardEvent) => handleKeyboard(event)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearInterval(interval)
      window.clearTimeout(deadlineTimeout)
      window.clearTimeout(finishTimeout)
      window.clearTimeout(passTimeout.current)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [accuracyMode, duration, initialTimeMs, playing, showMonsterBattle])

  usePlayAbort((reason) => {
    if (playing && !finished.current && !currentQuestionResolved.current && performance.now() < deadline.current) {
      onPlayAbort?.(reason)
    }
  })

  const completeHunt = useEffectEvent(onFinish)

  useEffect(() => {
    if (ending?.phase !== 'finish') return
    const timeout = window.setTimeout(() => {
      if (ending.enemies.length === 0) completeHunt(ending.result)
      else setEnding({ ...ending, phase: 'attack' })
    }, HUNT_TIMING.finishDisplayMs)
    return () => window.clearTimeout(timeout)
  }, [ending])

  if (ending?.phase === 'attack') {
    return (
      <HuntFinale
        enemies={ending.enemies}
        power={ending.result.charge.power}
        lowPower={lowPower}
        onSound={onSound}
        onComplete={() => onFinish(ending.result)}
      />
    )
  }

  if (countdown > 0) {
    return (
      <main className="game-screen game-start-countdown" data-mode={presentation} aria-label="ゲーム">
        <div role="status" aria-label="開始までの秒数">{countdown}</div>
      </main>
    )
  }

  const paceDifference = bestCurve ? correctCount - bestCurve[elapsedSecond] : undefined
  const remainingSeconds = Math.ceil(remaining / 1000)
  const power = showMonsterBattle ? calculateCharge(counts) : 0
  const powerCapacity = Math.max(100, enemies.length * huntPowerPerKo)
  const score = showMonsterBattle ? 0 : calculateScore({ ...counts, level }).score
  const percentage = accuracyMode ? 0 : Math.min(100, remaining / initialTimeMs * 100)
  const keypad = [...keypadRows, '0']
  if (acceptsNegative) keypad.push('−')
  if (acceptsDecimal) keypad.push('.')

  const Panel = preview ? 'section' : 'main'
  return (
    <Panel className={showMonsterBattle ? 'game-screen hunt-screen' : 'game-screen'} data-mode={presentation} aria-label="ゲーム">
      {showMonsterBattle ? (
        <header className="hunt-hud">
          {!accuracyMode && (
            <div className="hunt-stat game-time">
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
          <div className="hunt-stat hunt-power">
            <span>パワー</span>
            <strong>{power.toLocaleString('ja-JP')}</strong>
            <meter aria-label="パワー" min={0} max={powerCapacity} value={Math.min(power, powerCapacity)} />
          </div>
          <strong>{`正解 ${correctCount}`}</strong>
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
            {presentation === 'calculation' && <span>コンボ {counts.combo}</span>}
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
      {showMonsterBattle && <HuntField enemies={enemies} filtered />}
      <GameProblem
        wrapPrompt={domain !== 'arithmetic'}
        expression={question.expression}
        figure={question.figure}
        answer={(showPassAnswer ? question.answer : answer).replace('-', '−')}
        showPassAnswer={showPassAnswer}
      />
      <GameKeypad keys={keypad} disabled={preview || showPassAnswer || showingFinish} onKey={handleKey} />
      <div className="game-shortcuts">
        <span>{autoConfirm && (acceptsNegative || !question.answer.startsWith('-')) ? '桁数が合うと確定' : 'Enter：決定'}</span>
        <span>Backspace：クリア</span>
        <button type="button" disabled={preview || showPassAnswer || showingFinish} onClick={() => handleKey('pass')}>Tab：パス</button>
      </div>
      {showingFinish && <div className="game-finish" role="status">FINISH</div>}
    </Panel>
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

  function fitPrompt() {
    const container = viewport.current
    const group = lines.current
    const equation = expressionText.current
    if (!container || !group || !equation) return

    if (getComputedStyle(group).display === 'flex') {
      equation.style.removeProperty('--game-text-scale')
    } else {
      group.style.removeProperty('--game-text-scale')
      fitText(equation, container.clientWidth)
    }
  }

  function fitAnswer() {
    const container = viewport.current
    const group = lines.current
    const input = answerText.current
    if (!container || !group || !input) return

    if (getComputedStyle(group).display === 'flex') {
      input.style.removeProperty('--game-text-scale')
      fitText(group, container.clientWidth)
    } else {
      group.style.removeProperty('--game-text-scale')
      fitText(input, container.clientWidth)
    }
  }

  useLayoutEffect(fitPrompt, [expression, figure, wrapPrompt])
  // On narrow layouts the prompt has its own row and keeps its measured size as digits change.
  useLayoutEffect(fitAnswer, [answer, showPassAnswer, expression, figure, wrapPrompt])

  const refit = useEffectEvent(() => {
    fitPrompt()
    fitAnswer()
  })
  useLayoutEffect(() => {
    const container = viewport.current
    if (!container) return

    let lastWidth = container.clientWidth
    const observer = new ResizeObserver(() => {
      const width = container.clientWidth
      if (width === lastWidth) return
      lastWidth = width
      refit()
    })
    const onFontsLoaded = () => refit()
    observer.observe(container)
    document.fonts?.addEventListener('loadingdone', onFontsLoaded)
    return () => {
      observer.disconnect()
      document.fonts?.removeEventListener('loadingdone', onFontsLoaded)
    }
  }, [])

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
