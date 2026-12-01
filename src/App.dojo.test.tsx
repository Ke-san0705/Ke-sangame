import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from './App'

vi.mock('./lib/dojoQuestions', async (importOriginal) => {
  const original = await importOriginal<typeof import('./lib/dojoQuestions')>()
  return {
    ...original,
    dojoQuestionGenerators: {
      ...original.dojoQuestionGenerators,
      geometry: (level: number) => {
        let count = 0
        return () => ({ expression: `図形 Lv.${level} 問${++count}`, answer: '6' })
      },
    },
  }
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test('ジェネレータの登録で開始でき、新分野の記録は四則演算と分かれランキング登録は表示されない', () => {
  vi.useFakeTimers()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const arithmeticKey = 'ke-sangame:personal-best:mix:2:30'
  localStorage.setItem(arithmeticKey, '9999')
  render(<App />)

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  click('図形')
  click(/^Lv\.2/)
  click('30秒')
  click('START')
  advance(3_000)
  expect(screen.getByText('図形 Lv.2 問1 =')).toBeTruthy()
  fireEvent.keyDown(window, { key: '6' })
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(screen.getByText('図形 Lv.2 問2 =')).toBeTruthy()
  advance(30_050)

  expect(screen.getByText('NEW RECORD!')).toBeTruthy()
  expect(screen.getByText('この分野は自己ベストのみ対象です。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
  expect(localStorage.getItem(arithmeticKey)).toBe('9999')
  const record = localStorage.getItem('ke-sangame:personal-best:geometry:2:30')
  expect(record).not.toBeNull()
  expect(JSON.parse(record!).curve).toHaveLength(31)

  click('もう1回')
  expect(screen.getByText('図形 Lv.2 問1 =')).toBeTruthy()
})
