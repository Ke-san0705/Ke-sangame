import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createQuestionGenerator } from '../lib/question-generator'
import { GameScreen } from './GameScreen'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const submit = (answer: string) => {
  for (const key of [...answer, 'Enter']) fireEvent.keyDown(window, { key })
}

test('敵は手前に向かって増え続け、誤答・接触・パスでも制限時間まで続く', () => {
  const onFinish = vi.fn()
  const onSound = vi.fn()
  const { container } = render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
    showMonsterBattle onSound={onSound} onFinish={onFinish} />)
  const enemies = () => container.querySelectorAll<HTMLImageElement>('.hunt-enemy')
  const field = container.querySelector('.hunt-field')!
  const problem = container.querySelector('.game-problem')
  expect(problem).toBeTruthy()
  expect(field.contains(problem)).toBe(false)
  expect(container.querySelector('.hunt-hero')).toBeTruthy()

  advance(3_000)
  const first = enemies()[0]
  const position = parseFloat(first.style.top)
  advance(10_000)
  expect(enemies().length).toBeGreaterThan(3)
  expect(parseFloat(first.style.top)).toBeGreaterThan(position)

  for (let i = 0; i < 12; i++) submit('0')
  const enemyCount = enemies().length
  submit(createQuestionGenerator()(1, 'addition').answer)
  expect(enemies()).toHaveLength(enemyCount)
  expect(screen.getByText('正解 1')).toBeTruthy()
  expect(screen.getByRole('meter', { name: 'パワー' }).getAttribute('value')).toBe('23')
  expect(screen.queryByRole('meter', { name: 'HP' })).toBeNull()
  expect(onSound).toHaveBeenCalledWith('correct', 1)
  expect(onSound).toHaveBeenCalledWith('incorrect')
  expect(onSound).not.toHaveBeenCalledWith('damage')
  fireEvent.click(screen.getByRole('button', { name: 'pass' }))
  advance(16_999)
  expect(screen.getByRole('timer').textContent).toBe('1')
  expect(onFinish).not.toHaveBeenCalled()
  advance(1)
  expect(screen.getByText('FINISH')).toBeTruthy()
})

test('一括攻撃はKOを0から増やし、撃破結果を一度だけ返す', () => {
  const onFinish = vi.fn()
  render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
    showMonsterBattle onFinish={onFinish} />)
  const generate = createQuestionGenerator()
  for (let i = 0; i < 6; i++) submit(generate(1, 'addition').answer)
  advance(30_000)
  advance(800)
  expect(screen.getByRole('status').textContent).toBe('0 K.O.')
  advance(650)
  expect(screen.getByRole('status').textContent).toBe('1 K.O.')
  advance(700)
  expect(parseInt(screen.getByRole('status').textContent ?? '')).toBeGreaterThan(1)
  const skip = screen.getByRole('button', { name: 'スキップ' })
  fireEvent.click(skip)
  fireEvent.click(skip)
  advance(10_000)
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ huntKoCount: 9 }))
})

test('演出を抑えた設定でも撃破を数え、アンマウント後は結果を返さない', () => {
  const onFinish = vi.fn()
  const { unmount } = render(<GameScreen level={1} duration="accuracy" mode="addition" skipCountdown
    showMonsterBattle lowPower onFinish={onFinish} />)
  submit(createQuestionGenerator()(1, 'addition').answer)
  submit('0')
  advance(800)
  expect(screen.getByRole('main', { name: '一括攻撃' }).dataset.reduced).toBe('true')
  advance(650)
  expect(screen.getByRole('status').textContent).toBe('1 K.O.')
  unmount()
  advance(10_000)
  expect(onFinish).not.toHaveBeenCalled()
})
