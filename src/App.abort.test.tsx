import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { App } from './App'
import { HUNT_TIMING } from './lib/huntConfig'
import { SETSUNA, setsunaFinishMs } from './lib/setsunaConfig'

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
const click = (name: string) => fireEvent.click(button(name))
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const records = () => Object.entries(localStorage).filter(([key]) => key !== 'ke-sangame:game-presentation')

it.each([
  ['計算道場', true, 0],
  ['計算道場', true, 4_000],
  ['スコアアタック', false, 4_000],
  ['スマッシュモード', true, 33_000 + HUNT_TIMING.finishDisplayMs],
] as const)('%s の中断（ジャンル選択 %s、%d ms）で、その設定に戻り記録が残らない', (mode, hasGenre, elapsed) => {
  const { container } = render(<App />)
  click(mode)
  if (hasGenre) {
    click('四則演算')
    click('30秒')
  }
  const before = records()
  click('START')
  if (elapsed === 0) expect(screen.getByLabelText('開始までの秒数')).toBeTruthy()
  if (elapsed >= 33_000) {
    advance(3_000)
    advance(30_000)
    advance(HUNT_TIMING.finishDisplayMs)
    expect(container.querySelector('.hunt-finale')).toBeTruthy()
  } else if (elapsed > 0) {
    advance(3_000)
    advance(elapsed - 3_000)
    expect(screen.getByRole('timer')).toBeTruthy()
  }

  click('中断')
  expect(button('START')).toBeTruthy()
  if (hasGenre) expect(button('30秒').getAttribute('aria-pressed')).toBe('true')
  advance(120_000)
  expect(button('START')).toBeTruthy()
  expect(records()).toEqual(before)
})

it('刹那は勝利演出後の次戦も含めて、中断したプレイを記録しない', () => {
  render(<App />)
  click('刹那の見切り')
  const before = records()
  click('START')
  advance(SETSUNA.wait.minMs)
  click('1')
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(screen.getByText('勝利')).toBeTruthy()
  advance(setsunaFinishMs)
  advance(SETSUNA.betweenRoundsMs)
  expect(screen.getByText('第2戦')).toBeTruthy()
  click('中断')
  advance(120_000)
  expect(button('START')).toBeTruthy()
  expect(records()).toEqual(before)
})

it('刹那は敗北演出の途中で中断でき、通常終了したプレイだけを記録する', () => {
  render(<App />)
  click('刹那の見切り')
  const before = records()
  const winFirstDuel = () => {
    advance(SETSUNA.wait.minMs)
    click('1')
    fireEvent.keyDown(window, { key: 'Enter' })
    advance(setsunaFinishMs)
    advance(SETSUNA.betweenRoundsMs)
  }
  const loseNextDuel = () => {
    advance(SETSUNA.wait.minMs)
    advance(SETSUNA.cpu.initialMs)
    expect(screen.getByText('敗北')).toBeTruthy()
  }

  click('START')
  winFirstDuel()
  loseNextDuel()
  click('中断')
  advance(setsunaFinishMs)
  expect(records()).toEqual(before)

  click('START')
  winFirstDuel()
  loseNextDuel()
  advance(setsunaFinishMs)
  expect(screen.queryByRole('button', { name: '中断' })).toBeNull()
  expect(JSON.parse(localStorage.getItem('ke-sangame:setsuna-best:normal')!).defeated).toBe(1)
})

it('計算道場は正確モードも中断でき、設定を引き継いで開始できる', () => {
  render(<App />)
  click('計算道場')
  click('四則演算')
  click('正確')
  const before = records()
  click('START')
  advance(3_000)
  click('中断')
  expect(button('正確').getAttribute('aria-pressed')).toBe('true')
  click('START')
  advance(3_000)
  expect(screen.queryByRole('timer')).toBeNull()
  click('中断')
  expect(records()).toEqual(before)
})

it('刹那の個別再戦を決着演出中に中断しても、既存の強敵戦記録が残る', () => {
  const key = 'ke-sangame:setsuna-strong-enemy:normal'
  localStorage.setItem(key, JSON.stringify({ unlocked: true, rematch: { wins: 1, losses: 0, fastestMs: 120 } }))
  render(<App />)
  click('刹那の見切り')
  fireEvent.click(screen.getByText('強敵・個別再戦'))
  fireEvent.click(screen.getByRole('button', { name: /に再戦$/ }))
  click('強敵戦を開始')
  const before = localStorage.getItem(key)
  for (let i = 0; i < SETSUNA.maxFalseStarts; i++) {
    click('9')
    fireEvent.keyDown(window, { key: 'Enter' })
  }
  expect(screen.getByText('敗北')).toBeTruthy()
  click('中断')
  advance(setsunaFinishMs)
  expect(button('START')).toBeTruthy()
  expect(localStorage.getItem(key)).toBe(before)
})

const visibilityNotice = 'タブを離れたため中断しました'
const changeVisibility = (hidden: boolean) => {
  vi.spyOn(document, 'hidden', 'get').mockReturnValue(hidden)
  fireEvent(document, new Event('visibilitychange'))
}

const blurWindow = () => fireEvent(window, new Event('blur'))
const focusNotice = 'フォーカスが外れたため中断しました'

describe.each([
  { event: 'visibilitychange', interrupt: () => changeVisibility(true), notice: visibilityNotice, followUp: blurWindow },
  { event: 'blur', interrupt: blurWindow, notice: focusNotice, followUp: () => changeVisibility(true) },
])('$event による中断', ({ interrupt, notice, followUp }) => {
  it.each([
    ['計算道場', true, 3_000],
    ['スマッシュモード', true, 3_000],
    ['刹那の見切り', false, SETSUNA.wait.minMs],
    ['スコアアタック', false, 3_000],
  ] as const)('%s は回答中の離脱で即時中断し、結果を記録しない', (mode, hasGenre, readyAfter) => {
    render(<App />)
    click(mode)
    if (hasGenre) {
      click('四則演算')
      click('30秒')
    }
    const before = records()
    click('START')
    advance(readyAfter)
    changeVisibility(false)
    expect(button('中断')).toBeTruthy()

    act(() => {
      interrupt()
      followUp()
    })
    expect(button('START')).toBeTruthy()
    expect(screen.getByRole('heading', { name: mode })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(notice)
    if (hasGenre) expect(button('30秒').getAttribute('aria-pressed')).toBe('true')

    advance(120_000)
    expect(button('START')).toBeTruthy()
    expect(records()).toEqual(before)

    changeVisibility(false)
    click('START')
    click('中断')
    expect(screen.queryByText(notice)).toBeNull()
  })

  it('設定、開始カウントダウン、FINISH表示、スマッシュのフィナーレ、結果では中断しない', () => {
    const { container } = render(<App />)
    click('スマッシュモード')
    click('四則演算')
    click('30秒')
    interrupt()
    expect(button('START')).toBeTruthy()
    expect(screen.queryByText(notice)).toBeNull()
    changeVisibility(false)

    click('START')
    interrupt()
    expect(screen.getByLabelText('開始までの秒数')).toBeTruthy()
    changeVisibility(false)
    advance(3_000)
    advance(30_000)

    interrupt()
    expect(screen.getByText('FINISH')).toBeTruthy()
    changeVisibility(false)
    advance(HUNT_TIMING.finishDisplayMs)
    expect(container.querySelector('.hunt-finale')).toBeTruthy()
    interrupt()
    expect(container.querySelector('.hunt-finale')).toBeTruthy()

    advance(3_000)
    advance(1_200)
    expect(screen.getByRole('heading', { name: /体撃破しました/ })).toBeTruthy()
    changeVisibility(false)
    interrupt()
    expect(button('もう1回')).toBeTruthy()
    expect(screen.queryByText(notice)).toBeNull()
  })

  it('刹那は問題が出る前と決着演出中に中断しない', () => {
    render(<App />)
    click('刹那の見切り')
    click('START')
    interrupt()
    expect(screen.getByText('合図を待て')).toBeTruthy()
    changeVisibility(false)
    advance(SETSUNA.wait.minMs)
    click('1')
    fireEvent.keyDown(window, { key: 'Enter' })
    interrupt()
    expect(screen.getByText('勝利')).toBeTruthy()
    expect(screen.queryByText(notice)).toBeNull()
  })
})

// Exercise the retained Smash flow with its card restored.
vi.mock('./lib/modeVisibility', () => ({ showSmash: true }))
