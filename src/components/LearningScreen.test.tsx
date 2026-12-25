import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { LearningRun, mastery, readLearning } from '../lib/learning'
import { createQuestionGenerator } from '../lib/question-generator'
import { GameScreen } from './GameScreen'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  localStorage.clear()
})

test('正確の誤答を記録から再出題し、正解した問題だけを消す', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const question = createQuestionGenerator()(1, 'addition')
  const game = render(<GameScreen level={1} mode="addition" duration="accuracy"
    skipCountdown autoConfirm={false} onFinish={vi.fn()} />)
  act(() => vi.advanceTimersByTime(1250))
  fireEvent.keyDown(window, { key: '0' })
  fireEvent.keyDown(window, { key: 'Enter' })
  game.unmount()
  expect(readLearning().plays).toMatchObject([
    { operation: 'addition', level: 1, correct: 0, misses: 1, elapsedMs: 1250, at: Date.now() },
  ])
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '記録' }))
  expect(screen.getByText('0%')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /間違い復習/ }))
  expect(screen.getByText(question.expression)).toBeTruthy()
  const submit = (value: string) => {
    fireEvent.change(screen.getByLabelText('答え'), { target: { value } })
    fireEvent.click(screen.getByText('決定'))
  }
  submit('0')
  expect(readLearning().mistakes).toHaveLength(1)
  submit(question.answer)
  expect(screen.getByText('復習完了')).toBeTruthy()
  expect(readLearning().mistakes).toEqual([])
  expect(readLearning().plays).toHaveLength(1)
})

test('ミックスを演算別に分け、直近10回の解答数と正解時間を集計する', () => {
  const add = createQuestionGenerator()(1, 'addition')
  const divide = createQuestionGenerator()(1, 'division')
  for (let i = 0; i <= 10; i++) {
    const run = new LearningRun()
    run.record(add, 'mix', i === 0 ? 9000 : 500)
    run.record(add, 'mix', null)
    if (!i) run.record(divide, 'mix', 750)
    run.save('mix', 1, 10000)
  }
  const records = readLearning()
  expect(records.mistakes).toHaveLength(1)
  expect(mastery(records.plays)).toEqual([
    { operation: 'addition', correct: 10, misses: 10, correctMs: 5000 },
    { operation: 'division', correct: 1, misses: 0, correctMs: 750 },
  ])
})

test('破損データや保存不可でもプレイを妨げない', () => {
  localStorage.setItem('ke-sangame:learning:v1', '{')
  expect(readLearning()).toEqual({ plays: [], mistakes: [] })
  vi.stubGlobal('localStorage', { setItem() { throw new Error('full') }, getItem: () => null })
  expect(new LearningRun().save('geometry', 2, 500)).toBe(false)
})

test('記録で今日の達成と次の練習を表示し、日付変更で目標をリセットする', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 0, 1, 23, 59, 59))
  const run = new LearningRun()
  const question = createQuestionGenerator()(1, 'addition')
  for (let i = 0; i < 100; i++) run.record(question, 'addition', 500)
  run.save('addition', 1, 50000)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '記録' }))
  expect(screen.getByText('達成！')).toBeTruthy()
  expect(screen.getByText('道場 · 足し算 Lv.2（小学低学年）')).toBeTruthy()
  act(() => vi.advanceTimersByTime(1000))
  expect(screen.queryByText('達成！')).toBeNull()
  expect(screen.getByText(/正解 0 \/ 100問/)).toBeTruthy()
})
