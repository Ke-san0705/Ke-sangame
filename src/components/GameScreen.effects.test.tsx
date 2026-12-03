import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import * as monsterHunt from '../lib/monsterHunt'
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
  const position = parseFloat(first.style.getPropertyValue('--hunt-y'))
  advance(10_000)
  expect(enemies().length).toBeGreaterThan(3)
  expect(parseFloat(first.style.getPropertyValue('--hunt-y'))).toBeGreaterThan(position)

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

test('同じ残り時間でもパワーを溜めると敵が増え、終了時の全員がKOになる', () => {
  const answer = createQuestionGenerator()(1, 'addition').answer
  const playRound = (correct: number) => {
    const onFinish = vi.fn()
    const { container, unmount } = render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
      showMonsterBattle onFinish={onFinish} />)
    for (let i = 0; i < correct; i++) {
      advance(1_000)
      submit(answer)
    }
    advance(20_000 - correct * 1_000)
    const duringPlay = container.querySelectorAll('.hunt-enemy').length
    advance(10_000)
    const atFinish = container.querySelectorAll('.hunt-enemy').length
    advance(800)
    fireEvent.click(screen.getByRole('button', { name: 'フィナーレをスキップ' }))
    expect(screen.getByRole('status').textContent).toBe(`${atFinish}体 KO!`)
    advance(1_650)
    expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ huntKoCount: atFinish }))
    unmount()
    return { duringPlay, atFinish }
  }

  const uncharged = playRound(0)
  const charged = playRound(10)
  expect(uncharged.atFinish).toBeGreaterThan(23)
  expect(charged.duringPlay).toBeGreaterThan(uncharged.duringPlay)
  expect(charged.atFinish).toBeGreaterThan(uncharged.atFinish)
})

test.each(['charge', 'flight', 'none'])('フィナーレは終了時点の敵全員をKOとして数える（スキップ: %s）', (skip) => {
  const onFinish = vi.fn()
  const onSound = vi.fn()
  const { container } = render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
    showMonsterBattle onFinish={onFinish} onSound={onSound} />)
  submit(createQuestionGenerator()(1, 'addition').answer)
  advance(30_000)
  expect(screen.getByText('FINISH')).toBeTruthy()
  const enemyCount = container.querySelectorAll('.hunt-enemy').length
  advance(800)
  const scene = screen.getByRole('main', { name: '一括攻撃' })
  expect(scene.dataset.phase).toBe('charge')
  expect(screen.queryByText(/^飛距離/)).toBeNull()
  expect(onSound).toHaveBeenCalledWith('ultimateGather')
  advance(999)
  expect(scene.dataset.phase).toBe('charge')
  expect(onSound).not.toHaveBeenCalledWith('ultimateSlash')

  if (skip !== 'charge') {
    advance(1)
    expect(scene.dataset.phase).toBe('flight')
    expect(onSound).toHaveBeenCalledWith('ultimateSlash')
    advance(250)
    expect(screen.getByRole('status').textContent).toBe('0体 KO!')
    expect(screen.getByText(/^飛距離 [1-9]/)).toBeTruthy()
  }

  if (skip !== 'none') {
    const finale = screen.getByRole('button', { name: 'フィナーレをスキップ' })
    fireEvent.click(finale)
    fireEvent.click(finale)
  } else {
    advance(1_650)
    const count = parseInt(screen.getByRole('status').textContent ?? '')
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThan(enemyCount)
    advance(500)
  }
  expect(screen.getByRole('status').textContent).toBe(`${enemyCount}体 KO!`)
  const finalDistance = screen.getByText(/^飛距離 [1-9]/).textContent
  advance(1_649)
  expect(screen.getByRole('status').textContent).toBe(`${enemyCount}体 KO!`)
  expect(screen.getByText(/^飛距離 [1-9]/).textContent).toBe(finalDistance)
  expect(onFinish).not.toHaveBeenCalled()
  advance(1)
  if (skip === 'charge') expect(onSound).not.toHaveBeenCalledWith('ultimateSlash')
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ huntKoCount: enemyCount }))
})

test('演出を抑えた設定では簡略表示し、アンマウント後は結果を返さない', () => {
  const onFinish = vi.fn()
  const { unmount } = render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
    showMonsterBattle lowPower onFinish={onFinish} />)
  advance(30_000)
  advance(800)
  expect(screen.getByRole('main', { name: '一括攻撃' }).dataset.reduced).toBe('true')
  unmount()
  advance(10_000)
  expect(onFinish).not.toHaveBeenCalled()
})

test('パワーなしでは短い解放とKO表示で結果へ進む', () => {
  const onFinish = vi.fn()
  const onSound = vi.fn()
  const { container } = render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
    showMonsterBattle onFinish={onFinish} onSound={onSound} />)
  advance(30_000)
  const enemyCount = container.querySelectorAll('.hunt-enemy').length
  advance(800)
  expect(screen.getByRole('main', { name: '一括攻撃' }).dataset.reduced).toBe('true')
  expect(screen.queryByText(/飛距離/)).toBeNull()
  advance(200)
  expect(screen.getByRole('status').textContent).toBe(`${enemyCount}体 KO!`)
  advance(1_199)
  expect(onFinish).not.toHaveBeenCalled()
  advance(1)
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ huntKoCount: enemyCount }))
  expect(onSound).not.toHaveBeenCalledWith('ultimateSlash')
})

test('終了時に敵がいなければFINISHの直後に結果へ進む', () => {
  vi.spyOn(monsterHunt, 'huntEnemies').mockReturnValue([])
  const onFinish = vi.fn()
  render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
    showMonsterBattle onFinish={onFinish} />)
  advance(30_000)
  expect(screen.getByText('FINISH')).toBeTruthy()
  advance(800)
  expect(screen.queryByRole('main', { name: '一括攻撃' })).toBeNull()
  expect(onFinish).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ huntKoCount: 0 }))
})


test('短縮演出をスキップした後の連続タップをKO表示中に受け止める', () => {
  const onFinish = vi.fn()
  render(<GameScreen level={1} duration={30} mode="addition" skipCountdown
    showMonsterBattle lowPower onFinish={onFinish} />)
  advance(30_000)
  advance(800)
  const skip = screen.getByRole('button', { name: 'フィナーレをスキップ' })
  fireEvent.click(skip)
  advance(300)
  expect(screen.getByRole('button', { name: 'フィナーレをスキップ' })).toBe(skip)
  expect(skip.getAttribute('aria-disabled')).toBe('true')
  fireEvent.click(skip)
  expect(onFinish).not.toHaveBeenCalled()
  advance(1_350)
  expect(onFinish).toHaveBeenCalledOnce()
})
