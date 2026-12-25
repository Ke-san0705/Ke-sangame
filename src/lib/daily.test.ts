import { afterEach, expect, test, vi } from 'vitest'
import { dailyStatus, finishDaily } from './daily'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

test('初回が0点でも練習で更新せず、年越しと空白日を判定する', () => {
  finishDaily('2026-12-31', 0)
  expect(finishDaily('2026-12-31', 900)).toMatchObject({ score: 0, streak: 1 })
  expect(dailyStatus('2027-01-01')).toEqual({ score: undefined, streak: 1 })
  expect(finishDaily('2027-01-01', 100).streak).toBe(2)
  expect(dailyStatus('2027-01-03').streak).toBe(0)
  expect(finishDaily('2027-01-03', 100).streak).toBe(1)
})

test('保存不可なら連続日数を増やさない', () => {
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => { throw new Error() } })
  expect(finishDaily('2026-12-31', 100).streak).toBe(0)
})
