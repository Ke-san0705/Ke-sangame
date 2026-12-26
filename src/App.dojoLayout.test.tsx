import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { dojoQuestionGenerators, domains } from './lib/dojoQuestions'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))

test('スマッシュを保存済みでもトップは3枚で、Enterは道場を開始する', () => {
  localStorage.setItem('ke-sangame:game-presentation', 'monster')
  render(<App />)
  const cards = within(screen.getByRole('group', { name: 'ゲームモード' }))
  expect(cards.getAllByRole('button')).toEqual(['計算道場', '刹那の見切り', 'スコアアタック']
    .map(name => cards.getByRole('button', { name })))
  fireEvent.keyDown(document.body, { key: 'Enter' })
  expect(screen.getByRole('main', { name: 'ゲーム' }).dataset.mode).toBe('calculation')
})

test.each([
  ['arithmetic', '掛け算'],
  ['geometry', '三角形'],
  ['algebra', '連立方程式'],
  ['calculus', '積分のみ'],
] as const)('%s の種類とレベルで問題例が変わり、同じ枠で開始する', (domain, kind) => {
  vi.useFakeTimers()
  const factory = vi.spyOn(dojoQuestionGenerators, domain)
  const { container } = render(<App />)
  click('計算道場')
  const panel = container.querySelector('.dojo-play')!
  click(domains[domain])
  const calls = factory.mock.calls.length
  click(kind)
  expect(factory).toHaveBeenCalledTimes(calls + 1)
  click(/^Lv\.4/)
  expect(factory.mock.calls.at(-1)?.[0]).toBe(4)
  expect(panel.textContent).toContain(kind)
  expect(panel.querySelector('.game-expression')?.textContent).toBeTruthy()
  if (domain === 'geometry') expect(panel.querySelector('svg')).toBeTruthy()
  click('30秒')
  act(() => vi.advanceTimersByTime(5000))
  expect(screen.getByRole('timer').textContent).toBe('30')
  click('START')
  act(() => vi.advanceTimersByTime(3000))
  act(() => vi.advanceTimersByTime(1100))
  expect(panel.contains(screen.getByRole('timer'))).toBe(true)
  expect(screen.getByRole('timer').textContent).toBe('29')
})

test('道場のSTARTからEscでトップに戻り、Rでランキングを開ける', () => {
  render(<App />)
  click('計算道場')
  const start = screen.getByRole('button', { name: 'START' })
  start.focus()
  fireEvent.keyDown(start, { key: 'Escape' })
  expect(screen.getByRole('group', { name: 'ゲームモード' })).toBeTruthy()
  fireEvent.keyDown(document.body, { key: 'r' })
  expect(screen.getByRole('heading', { name: 'ランキング' })).toBeTruthy()
})
