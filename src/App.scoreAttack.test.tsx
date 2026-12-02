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

test('スコアアタックは固定条件で出題し、日をまたいでも分野別の自己ベストを保持する', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-02T12:00:00Z'))
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  const dojoKey = 'ke-sangame:personal-best:mix:3:60'
  const arithmeticKey = 'ke-sangame:personal-best:score-attack:arithmetic'
  localStorage.setItem(dojoKey, '9999')
  render(<App />)

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  const prompt = () => document.querySelector('.game-expression')?.textContent

  click('計算道場')
  click('四則演算')
  click('足し算')
  click(/^Lv\.5/)
  click('30秒')
  click('1つ戻る')
  click('1つ戻る')
  click('スコアアタック')
  expect(screen.getByText(/Lv\.3・60秒・MIX 固定/)).toBeTruthy()
  expect(screen.queryByRole('group', { name: '演算' })).toBeNull()
  expect(screen.queryByRole('group', { name: 'レベル' })).toBeNull()
  expect(screen.queryByRole('group', { name: '制限時間' })).toBeNull()

  click('START')
  advance(3_000)
  const firstPrompt = prompt()
  expect(firstPrompt).toBeTruthy()
  const question = dojoQuestionGenerators.arithmetic!(
    3, 'mix', undefined, createScoreAttackRandom('2026-12-02', 'arithmetic'),
  )()
  for (const key of [...question.answer, 'Enter']) fireEvent.keyDown(window, { key })
  expect(screen.getByText('正解 1')).toBeTruthy()
  advance(30_050)
  expect(screen.getByRole('timer')).toBeTruthy()
  advance(30_000)
  expect(screen.getByText('204 pt')).toBeTruthy()
  expect(screen.getByRole('button', { name: '登録' })).toBeTruthy()
  const record = localStorage.getItem(arithmeticKey)
  expect(JSON.parse(record!).score).toBe(204)
  expect(localStorage.getItem(dojoKey)).toBe('9999')

  click('もう1回')
  expect(prompt()).toBe(firstPrompt)
  advance(60_050)
  vi.setSystemTime(new Date('2026-12-02T15:00:00Z'))
  click('もう1回')
  expect(prompt()).not.toBe(firstPrompt)
  advance(60_050)
  expect(screen.getByText('自己ベストまであと204点')).toBeTruthy()

  click('モード選択に戻る')
  click('スコアアタック')
  click('図形')
  click('START')
  advance(3_000)
  advance(60_050)
  expect(localStorage.getItem('ke-sangame:personal-best:score-attack:geometry')).not.toBeNull()
  expect(localStorage.getItem(arithmeticKey)).toBe(record)
})
