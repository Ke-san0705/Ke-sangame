import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { createQuestionGenerator } from '../lib/question-generator'
import { createCalculusQuestionGenerator } from '../lib/calculus-questions'
import { durations, levels, type GameMode } from '../lib/gameMode'
import { App } from '../App'
import { GameScreen } from './GameScreen'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const countdownModes = (Object.keys(levels).map(Number) as GameMode['level'][])
  .flatMap((level) => durations.map((duration) => ({ level, duration })))

test.each(countdownModes)('Lv.$level・$duration 秒の開始前に 3、2、1 を表示する', ({ level, duration }) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const first = createQuestionGenerator()(level, 'addition')
  const onFinish = vi.fn()
  render(<GameScreen level={level} mode="addition" duration={duration} onFinish={onFinish} />)

  for (const count of [3, 2, 1]) {
    expect(screen.getByRole('status').textContent).toBe(String(count))
    expect(screen.queryByRole('timer')).toBeNull()
    expect(screen.queryByText(first.expression + ' =')).toBeNull()
    fireEvent.keyDown(window, { key: 'Tab' })
    act(() => vi.advanceTimersByTime(1_000))
  }

  expect(screen.queryByRole('status')).toBeNull()
  expect(screen.getByText(first.expression + ' =')).toBeTruthy()
  expect(screen.getByRole('timer').textContent).toBe(String(duration))
  expect(screen.getByText('ミス 0')).toBeTruthy()
  expect(within(screen.getByRole('group', { name: '暫定スコア' })).getByText('0')).toBeTruthy()
  act(() => vi.advanceTimersByTime((duration - 1) * 1_000))
  expect(screen.getByRole('timer').textContent).toBe('1')
  expect(onFinish).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(1_000))
  expect(screen.getByRole('timer').textContent).toBe('0')
  act(() => vi.advanceTimersByTime(50))
  expect(onFinish).toHaveBeenCalledTimes(1)
})

test('STARTからキーボードで回答し、時間切れで結果へ進む', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const first = createQuestionGenerator()(1, 'mix')
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  fireEvent.click(screen.getByRole('button', { name: '四則演算' }))
  fireEvent.click(screen.getByRole('button', { name: 'ミックス' }))
  fireEvent.click(screen.getByRole('button', { name: 'START' }))
  expect(screen.getByRole('status').textContent).toBe('3')
  act(() => vi.advanceTimersByTime(3_000))
  expect(screen.getByText(first.expression + ' =')).toBeTruthy()

  fireEvent.keyDown(document.body, { key: '9' })
  expect(fireEvent.keyDown(document.body, { key: 'Backspace' })).toBe(false)
  expect(screen.getByText('ミス 0')).toBeTruthy()
  expect(screen.getByLabelText('入力した答え').textContent).toBe('')

  fireEvent.keyDown(document.body, { key: '0' })
  fireEvent.keyDown(document.body, { key: 'Enter' })
  expect(screen.getByText('ミス 1')).toBeTruthy()
  expect(screen.getByText(first.expression + ' =')).toBeTruthy()
  expect(screen.getByLabelText('入力した答え').textContent).toBe('')

  for (const key of first.answer) fireEvent.keyDown(document.body, { key })
  expect(screen.getByText('正解 0')).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'Enter' })
  expect(screen.getByText('正解 1')).toBeTruthy()
  expect(screen.queryByText(first.expression + ' =')).toBeNull()

  expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(false)
  expect(screen.getByText('ミス 2')).toBeTruthy()
  expect(screen.getByRole('timer').textContent).toBe('57')
  act(() => vi.advanceTimersByTime(57_050))
  expect(screen.getByRole('heading', { name: 'TIME UP!' })).toBeTruthy()
  expect(screen.getByText('1 問')).toBeTruthy()
  expect(screen.getByText('2 回')).toBeTruthy()
  expect(fireEvent.keyDown(document.body, { key: 'Tab' })).toBe(true)
})

test('タッチ用テンキーで負数・小数を入力し、Cでミスを増やさず入力を消す', () => {
  vi.useFakeTimers()
  const onFinish = vi.fn()
  const { container } = render(
    <GameScreen level={3} mode="addition" duration={30} onFinish={onFinish} />,
  )
  act(() => vi.advanceTimersByTime(3_000))
  const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  expect(container.querySelector('input, textarea, [contenteditable]')).toBeNull()

  for (const key of ['−', '1', '.', '5', '0']) press(key)
  expect(screen.getByLabelText('入力した答え').textContent).toBe('−1.50')
  press('C')
  expect(screen.getByLabelText('入力した答え').textContent).toBe('')
  expect(screen.getByText('ミス 0')).toBeTruthy()

  act(() => vi.advanceTimersByTime(28_000))
  press('pass')
  expect(screen.getByRole('status').textContent).toMatch(/^正解：/)
  expect(onFinish).not.toHaveBeenCalled()
  act(() => vi.advanceTimersByTime(1_000))
  expect(onFinish).toHaveBeenCalledExactlyOnceWith({
    correctCount: 0, missCount: 1, accuracy: 0, score: -20, averageAnswerSeconds: 0,
    paceCurve: Array(31).fill(0),
    maxCombo: 0, basePoints: 170, accuracyCoefficient: 1, comboCoefficient: 1,
    reviewQuestions: [expect.objectContaining({ expression: expect.any(String), answer: expect.any(String), outcome: 'pass' })],
  })
})

test('Lv.4の小数問題にテンキーで末尾ゼロを付けて正解できる', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const { answer } = createQuestionGenerator()(4, 'addition')
  render(<GameScreen level={4} mode="addition" duration={30} onFinish={vi.fn()} />)
  act(() => vi.advanceTimersByTime(3_000))
  expect(answer).toContain('.')
  for (const key of answer + '0') {
    fireEvent.click(screen.getByRole('button', { name: key === '-' ? '−' : key }))
  }
  fireEvent.click(screen.getByRole('button', { name: 'Enter' }))
  expect(screen.getByText('正解 1')).toBeTruthy()
})

test.each([
  { timing: 'タイマーより先', offset: 0, scheduleBeforeStart: true, expected: 1 },
  { timing: 'タイマーより後', offset: 0, scheduleBeforeStart: false, expected: 1 },
  { timing: '締切直前', offset: -1, scheduleBeforeStart: false, expected: 1 },
  { timing: '締切後', offset: 1, scheduleBeforeStart: false, expected: 0 },
  { timing: '画面テンキー', offset: 0, scheduleBeforeStart: false, expected: 1 },
  { timing: '未確定', offset: null, scheduleBeforeStart: false, expected: 0 },
])('時間切れ時の集計（$timing）', ({ timing, offset, scheduleBeforeStart, expected }) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const { answer } = createQuestionGenerator()(1, 'addition')
  const onFinish = vi.fn()
  const submit = () => {
    if (timing === '画面テンキー') {
      fireEvent.click(screen.getByRole('button', { name: 'Enter' }))
    } else {
      fireEvent.keyDown(window, { key: 'Enter' })
    }
  }
  if (scheduleBeforeStart) window.setTimeout(submit, 33_000)

  render(<GameScreen level={1} mode="addition" duration={30} onFinish={onFinish} />)
  act(() => vi.advanceTimersByTime(3_000))
  for (const key of answer) fireEvent.keyDown(window, { key })
  if (!scheduleBeforeStart && offset !== null) window.setTimeout(submit, 30_000 + offset)

  act(() => vi.advanceTimersByTime(30_050))
  expect(onFinish).toHaveBeenCalledExactlyOnceWith({
    correctCount: expected,
    paceCurve: [...Array(30).fill(0), expected],
    missCount: 0,
    accuracy: expected,
    score: expected * 120,
    maxCombo: expected,
    basePoints: 100,
    accuracyCoefficient: expected ? 1.2 : 1,
    comboCoefficient: 1,
    reviewQuestions: expected && offset === 0
      ? []
      : [expect.objectContaining({ outcome: 'timeout', answer: expect.any(String) })],
    averageAnswerSeconds: expected ? (30_000 + (offset ?? 0)) / 1000 : 0,
  })
})

test.each([
  { duration: 30, showMonsterBattle: false, keypad: false, beforeDeadline: true },
  { duration: 30, showMonsterBattle: true, keypad: true, beforeDeadline: true },
  { duration: 30, showMonsterBattle: false, keypad: true, beforeDeadline: false },
] as const)('タイマーがゼロを表示した後に届いた確定（%o）', ({
  duration, showMonsterBattle, keypad, beforeDeadline,
}) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const { answer } = createQuestionGenerator()(1, 'addition')
  const onFinish = vi.fn()
  const durationMs = duration * 1000
  render(<GameScreen level={1} mode="addition" duration={duration} skipCountdown
    showMonsterBattle={showMonsterBattle} onFinish={onFinish} />)
  const deadline = performance.now() + durationMs
  const dispatchKey = (key: string, timeStamp: number) => {
    const event = keypad
      ? new MouseEvent('click', { bubbles: true })
      : new KeyboardEvent('keydown', { key, bubbles: true })
    Object.defineProperties(event, {
      isTrusted: { value: true },
      timeStamp: { value: timeStamp },
    })
    fireEvent(keypad ? screen.getByRole('button', { name: key }) : window, event)
  }
  if (!beforeDeadline) {
    for (const key of answer) fireEvent.keyDown(window, { key })
  }

  act(() => vi.advanceTimersByTime(durationMs + 10))
  expect(screen.getByRole('timer').textContent).toBe('0')
  act(() => {
    if (beforeDeadline) {
      for (const [index, key] of [...answer].entries()) {
        dispatchKey(key, deadline - answer.length - 1 + index)
      }
    }
    dispatchKey('Enter', deadline + (beforeDeadline ? -1 : 1))
  })
  if (showMonsterBattle) {
    expect(screen.getByText('FINISH')).toBeTruthy()
    expect(document.querySelector('.hunt-shockwave')).toBeNull()
  } else {
    expect(screen.getByText(beforeDeadline ? '正解 1' : '正解 0')).toBeTruthy()
  }

  act(() => vi.advanceTimersByTime(90))
  if (showMonsterBattle) {
    act(() => vi.advanceTimersByTime(800))
    finishReleaseWithoutInput()
  }
  const accepted = beforeDeadline && !showMonsterBattle
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    correctCount: accepted ? 1 : 0,
    reviewQuestions: accepted
      ? []
      : [expect.objectContaining({ outcome: 'timeout' })],
  }))
})

test('確定済みの誤答は時間切れ時にミスとして復習に残す', () => {
  vi.useFakeTimers()
  const onFinish = vi.fn()
  render(<GameScreen level={1} mode="addition" duration={30} skipCountdown onFinish={onFinish} />)
  act(() => vi.advanceTimersByTime(29_999))
  fireEvent.keyDown(window, { key: '0' })
  fireEvent.keyDown(window, { key: 'Enter' })

  act(() => vi.advanceTimersByTime(101))
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    missCount: 1,
    reviewQuestions: [expect.objectContaining({ outcome: 'miss', wrongAnswers: ['0'] })],
  }))
})

test.each(['不正解', 'パス'])('%sで連続正解が途切れ、セッションの最大コンボを使う', (miss) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const generate = createQuestionGenerator()
  let question = generate(1, 'addition')
  const onFinish = vi.fn()
  render(<GameScreen level={1} mode="addition" duration={30} onFinish={onFinish} />)
  act(() => vi.advanceTimersByTime(3_000))

  const enter = (answer: string) => {
    for (const key of answer) fireEvent.keyDown(window, { key })
    fireEvent.keyDown(window, { key: 'Enter' })
  }
  const correct = () => {
    enter(question.answer)
    question = generate(1, 'addition')
  }
  for (let i = 0; i < 6; i++) correct()
  expect(within(screen.getByRole('group', { name: '暫定スコア' })).getByText('792')).toBeTruthy()
  if (miss === 'パス') {
    fireEvent.keyDown(window, { key: 'Tab' })
    act(() => vi.advanceTimersByTime(1_000))
    question = generate(1, 'addition')
  } else {
    enter('0')
  }
  expect(within(screen.getByRole('group', { name: '暫定スコア' })).getByText('640')).toBeTruthy()
  for (let i = 0; i < 5; i++) correct()
  expect(within(screen.getByRole('group', { name: '暫定スコア' })).getByText('1,311')).toBeTruthy()
  act(() => vi.advanceTimersByTime(30_050))

  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    correctCount: 11, missCount: 1, maxCombo: 6, comboCoefficient: 1.1, score: 1311,
  }))
})

test.each([30, 60] as const)('残り10秒で警告色になり、5秒から毎秒鳴る（%s）', (duration) => {
  vi.useFakeTimers()
  const onSound = vi.fn()
  const { container } = render(
    <GameScreen level={1} mode="addition" duration={duration} skipCountdown onSound={onSound} onFinish={vi.fn()} />,
  )
  const timer = screen.getByRole('timer', { name: '残り時間' })
  const fill = container.querySelector<HTMLElement>('.game-timer-fill')
  const initialSeconds = duration
  expect(fill?.style.width).toBe('100%')
  act(() => vi.advanceTimersByTime((initialSeconds - 11) * 1_000))
  expect(timer.textContent).toBe('11')
  expect(fill?.dataset.time).not.toBe('low')
  act(() => vi.advanceTimersByTime(1_000))
  expect(timer.textContent).toBe('10')
  expect(fill?.dataset.time).toBe('low')
  expect(Number.parseFloat(fill?.style.width ?? '')).toBeCloseTo(1000 / initialSeconds)

  act(() => vi.advanceTimersByTime(4_000))
  expect(timer.textContent).toBe('6')
  expect(onSound).not.toHaveBeenCalled()
  for (let second = 5; second >= 1; second--) {
    act(() => vi.advanceTimersByTime(1_000))
    expect(timer.textContent).toBe(String(second))
    expect(onSound).toHaveBeenCalledTimes(6 - second)
    expect(onSound).toHaveBeenLastCalledWith('countdown')
  }
  act(() => vi.advanceTimersByTime(1_050))
  expect(onSound).toHaveBeenCalledTimes(6)
  expect(onSound).toHaveBeenLastCalledWith('timeUp')
})

test('ベスト比の表示中も幅に合わせて問題文と入力を縮小する', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(100)
  const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const scale = Number(this.style.getPropertyValue('--game-text-scale') || 1)
    return new DOMRect(0, 0, 200 * scale, 20)
  })
  const { expression } = createQuestionGenerator()(1, 'addition')
  render(
    <GameScreen level={1} mode="addition" duration={30} skipCountdown autoConfirm={false}
      bestCurve={Array(31).fill(0)} onFinish={vi.fn()} />,
  )

  const question = screen.getByText(expression + ' =')
  expect(question.style.getPropertyValue('--game-text-scale')).toBe('0.5')
  measure.mockClear()
  for (const key of '1234567890') {
    fireEvent.click(screen.getByRole('button', { name: key }))
  }
  const answer = screen.getByLabelText('入力した答え')
  expect(measure.mock.contexts).toContain(answer)
  expect(measure.mock.contexts).not.toContain(question)
  expect(answer.textContent).toBe('1234567890')
  expect(answer.style.getPropertyValue('--game-text-scale')).toBe('0.5')
  expect(screen.getByText('ベスト比 0問')).toBeTruthy()
})

test.each([
  [1, 3_000], [2, 4_000], [3, 5_000], [4, 7_000], [5, 10_000],
] as const)('Lv.%s の会心しきい値は %s ms', (level, threshold) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const generate = createQuestionGenerator()
  const onFinish = vi.fn()
  render(<GameScreen level={level} mode="addition" duration={30} skipCountdown showMonsterBattle onFinish={onFinish} />)

  for (const delay of [threshold + 1, threshold]) {
    act(() => vi.advanceTimersByTime(delay))
    const { answer } = generate(level, 'addition')
    for (const key of answer) fireEvent.keyDown(window, { key })
    fireEvent.keyDown(window, { key: 'Enter' })
    expect(screen.queryByText('CRITICAL CHARGE!')).toBeNull()
  }
  act(() => vi.advanceTimersByTime(30_000 - (2 * threshold + 1)))
  act(() => vi.advanceTimersByTime(800))
  finishReleaseWithoutInput()
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    charge: { power: 38, criticalCount: 1 },
  }))
})

test.each([
  { showMonsterBattle: false, pass: false },
  { showMonsterBattle: false, pass: true },
  { showMonsterBattle: true, pass: false },
  { showMonsterBattle: true, pass: true },
])('正確は長時間続けられ、誤答またはパス1回で終了する（%o）', ({ showMonsterBattle, pass }) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const onFinish = vi.fn()
  render(<GameScreen level={1} mode="addition" duration="accuracy" skipCountdown
    showMonsterBattle={showMonsterBattle} onFinish={onFinish} />)
  expect(screen.queryByRole('timer')).toBeNull()
  act(() => vi.advanceTimersByTime(180_000))
  expect(onFinish).not.toHaveBeenCalled()

  const { answer } = createQuestionGenerator()(1, 'addition')
  for (const key of answer) fireEvent.keyDown(window, { key })
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(onFinish).not.toHaveBeenCalled()

  if (pass) {
    fireEvent.click(screen.getByRole('button', { name: 'pass' }))
  } else {
    fireEvent.keyDown(window, { key: '0' })
    fireEvent.keyDown(window, { key: 'Enter' })
  }
  expect(screen.queryByText('FINISH')).toBeNull()
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    correctCount: 1,
    missCount: 1,
    score: 80,
    paceCurve: undefined,
    ...(showMonsterBattle && { huntKoCount: 1 }),
    reviewQuestions: [expect.objectContaining({ outcome: pass ? 'pass' : 'miss' })],
  }))
})

function finishReleaseWithoutInput() {
  act(() => vi.advanceTimersByTime(1_000))
  act(() => vi.advanceTimersByTime(4_500))
  act(() => vi.advanceTimersByTime(1_650))
}

test.each([
  { name: '計算道場（正の解）', settings: { level: 4, mode: 'addition' }, answer: '2000.2', expression: '1000.1 + 1000.1' },
  { name: '計算道場（負の解）', settings: { level: 5, mode: 'addition' }, answer: '-2000.2', expression: '(−1000.1) + (−1000.1)' },
  { name: 'スコアアタック', settings: { level: 5, mode: 'mix', scoreAttackDay: '2026-12-06' }, answer: '-117344', expression: '(−152) × 772' },
  { name: 'スマッシュ', settings: { level: 5, mode: 'mix', showMonsterBattle: true }, answer: '-2000.2', expression: '(−1000.1) + (−1000.1)' },
] as const)('$name の自動確定ONで $answer を入力する', ({ settings, answer, expression }) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  render(<GameScreen {...settings} duration={60} skipCountdown autoConfirm onFinish={vi.fn()} />)
  expect(screen.getByText(expression + ' =')).toBeTruthy()
  expect(screen.getByText('桁数が合うと確定')).toBeTruthy()
  const input = (key: string) => fireEvent.keyDown(window, { key })
  for (const key of answer.slice(0, -1)) input(key)
  expect(screen.getByText('正解 0')).toBeTruthy()
  input(answer.slice(-1))
  expect(screen.getByText('正解 1')).toBeTruthy()
})

test.each([
  { random: 0.25, answer: '-10', input: '-10', autoConfirm: true, correct: true },
  { random: 0.25, answer: '-10', input: '-11', autoConfirm: true, correct: false },
  { random: 0.25, answer: '-10', input: '10', autoConfirm: true, correct: false },
  { random: 0.75, answer: '608', input: '608', autoConfirm: true, correct: true },
  { random: 0.25, answer: '-10', input: '-10', autoConfirm: false, correct: true },
])('微積分で $answer に $input を入力する（自動確定=$autoConfirm）', ({
  random, answer, input, autoConfirm, correct,
}) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(random)
  render(<GameScreen domain="calculus" level={2} mode="addition" duration={30}
    skipCountdown autoConfirm={autoConfirm} onFinish={vi.fn()} />)

  expect(createCalculusQuestionGenerator(2)().answer).toBe(answer)
  expect(screen.getByText(autoConfirm ? '桁数が合うと確定' : 'Enter：決定')).toBeTruthy()
  const keyDown = (key: string) => fireEvent.keyDown(window, { key })
  for (const key of input.slice(0, -1)) {
    keyDown(key)
    expect(screen.getByText('正解 0')).toBeTruthy()
    expect(screen.getByText('ミス 0')).toBeTruthy()
  }
  keyDown(input.slice(-1))
  if (!autoConfirm) {
    expect(screen.getByText('正解 0')).toBeTruthy()
    expect(screen.getByText('ミス 0')).toBeTruthy()
    keyDown('Enter')
  }
  expect(screen.getByText(correct ? '正解 1' : '正解 0')).toBeTruthy()
  expect(screen.getByText(correct ? 'ミス 0' : 'ミス 1')).toBeTruthy()
  expect(screen.getByLabelText('入力した答え').textContent).toBe('')
})

test('図形 MIX の同じレベルでジャンルが変わると図と問題文を更新する', () => {
  vi.useFakeTimers()
  const random = vi.spyOn(Math, 'random').mockReturnValue(0)
  const { container } = render(<GameScreen domain="geometry" level={2} mode="addition" duration={30}
    skipCountdown autoConfirm={false} onFinish={vi.fn()} />)

  expect(screen.getByText('三角形 面積3cm² 底辺3cm 高さ(cm) =')).toBeTruthy()
  const labels = () => Array.from(container.querySelectorAll('.geometry-figure text'), (label) => label.textContent)
  expect(labels()).toEqual(['？', '3 cm', '面積 3 cm²'])

  random.mockReturnValue(0.95)
  fireEvent.keyDown(window, { key: '2' })
  fireEvent.keyDown(window, { key: 'Enter' })

  expect(screen.getByText('正解 1')).toBeTruthy()
  expect(screen.getByText('円 半径10cm (π=3.14) 円周(cm) =')).toBeTruthy()
  expect(labels()).toEqual(['10 cm'])
})

test.each([
  ['triangle', 0, ['2 cm', '2 cm', '3 cm', '2 cm', '柱の奥行き']],
  ['triangle', 0.75, ['12 cm', '10 cm', '10 cm']],
  ['quadrilateral', 0, ['2 cm', '2 cm', '2 cm']],
  ['quadrilateral', 0.5, ['7 cm']],
  ['quadrilateral', 0.75, ['12 cm', '8 cm', '10 cm']],
  ['circle', 0, ['回転軸', '2 cm', '2 cm']],
  ['circle', 0.5, ['回転軸', '9 cm', '6 cm']],
  ['circle', 0.75, ['12 cm', '8 cm']],
] as const)('図形 %s Lv.4 の出題に対応する図と寸法を表示する (%s)', (geometryMode, sample, expectedLabels) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(sample)
  const { container } = render(<GameScreen domain="geometry" geometryMode={geometryMode} level={4}
    mode="addition" duration={30} skipCountdown onFinish={vi.fn()} />)

  const labels = Array.from(container.querySelectorAll('.geometry-figure text'), (label) => label.textContent)
  expect(labels).toEqual(expectedLabels)
})
