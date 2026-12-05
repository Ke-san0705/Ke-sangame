import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { RankingRegistration } from './RankingRegistration'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('登録前に禁止文字と文字数超過を通知し、修正後は登録できる', async () => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const submit = vi.fn(async () => {})
  render(<RankingRegistration submit={submit} online onViewRanking={() => {}} />)
  const input = screen.getByRole('textbox', { name: 'ニックネーム' })
  const button = screen.getByRole('button', { name: '登録' })

  for (const invalid of ['計算好き\t', '計算\u202e好き', '計算\u2067好き', '計算\u2028好き']) {
    fireEvent.change(input, { target: { value: invalid } })
    fireEvent.click(button)
    expect(screen.getByRole('alert').textContent).toContain('制御文字')
  }

  fireEvent.change(input, { target: { value: '𠮷'.repeat(11) } })
  fireEvent.click(button)
  expect(screen.getByRole('alert').textContent).toContain('1〜10文字')
  expect(submit).not.toHaveBeenCalled()

  const validName = '𠮷'.repeat(10)
  fireEvent.change(input, { target: { value: ` ${validName} ` } })
  await act(async () => fireEvent.click(button))
  expect(submit).toHaveBeenCalledExactlyOnceWith(validName)
  expect(screen.getByRole('status').textContent).toBe('登録しました。')
})

test('改行を含む貼り付けを拒否して理由を表示する', () => {
  render(<RankingRegistration submit={vi.fn()} online onViewRanking={() => {}} />)
  const input = screen.getByRole('textbox', { name: 'ニックネーム' })
  expect(fireEvent.paste(input, { clipboardData: { getData: () => '計算\n好き' } })).toBe(false)
  expect(screen.getByRole('alert').textContent).toContain('改行')
})
