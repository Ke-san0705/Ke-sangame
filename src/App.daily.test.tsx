import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { dojoQuestionGenerators } from './lib/dojoQuestions'
import { createScoreAttackRandom } from './lib/scoreAttack'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllEnvs()
})

test('デイリーは同じ出題で練習でき、通常ランキング・自己ベストと分離する', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-02T14:55:00Z'))
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  render(<App />)
  const click = (name: RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const prompt = () => document.querySelector('.game-expression')?.textContent
  click(/デイリーチャレンジ/)
  advance(3000)
  const first = prompt()
  expect(first).toBeTruthy()
  advance(60_050)
  expect(screen.getByText(/記録しました/)).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
  click(/練習する/)
  expect(prompt()).toBe(first)
  const question = dojoQuestionGenerators.arithmetic!(
    3, 'mix', undefined, createScoreAttackRandom('2026-12-02', 'arithmetic', 3),
  )()
  for (const key of [...question.answer, 'Enter']) fireEvent.keyDown(window, { key })
  advance(60_050)
  expect(screen.getByText('204 pt')).toBeTruthy()
  expect(screen.getByText(/初回 0 pt/)).toBeTruthy()
  expect(localStorage.getItem('ke-sangame:personal-best:score-attack:arithmetic')).toBeNull()
  click(/モード選択に戻る/)
  expect(screen.getByText(/0 pt・練習する/)).toBeTruthy()
  advance(180_000)
  expect(screen.getByText(/初回のみ記録/)).toBeTruthy()
  click(/デイリーチャレンジ/)
  advance(3000)
  expect(prompt()).not.toBe(first)
  advance(60_050)
  expect(screen.getByText(/連続2日/)).toBeTruthy()
})
