import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { recordVisitAndGetToday } from './visits'

const dayKey = 'ke-sangame:visit-recorded-day'
const device = '12345678-1234-4123-8123-123456789abc'
const request = vi.fn<typeof fetch>()

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-13T14:59:59Z'))
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test/')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test')
  vi.stubGlobal('navigator', { onLine: true })
  const storage = new Map([['ke-sangame:ranking-device', device]])
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  })
  vi.stubGlobal('fetch', request)
  request.mockImplementation(async url => String(url).endsWith('/record_visit')
    ? new Response(null, { status: 204 })
    : Response.json({ today: 7 }))
})

afterEach(() => {
  request.mockReset()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

it('ランキング端末で同日は一度だけ記録し、再訪でも集計を取得する', async () => {
  expect(await recordVisitAndGetToday()).toBe(7)
  expect(localStorage.getItem(dayKey)).toBe('2026-12-13')
  expect(await recordVisitAndGetToday()).toBe(7)
  expect(request).toHaveBeenNthCalledWith(1, 'https://example.test/rest/v1/rpc/record_visit',
    expect.objectContaining({ body: JSON.stringify({ p_device_id: device }) }))
  expect(request.mock.calls.slice(1).map(([url]) => url)).toEqual(
    Array(2).fill('https://example.test/rest/v1/rpc/get_visit_stats'))
})

it('JSTの午前0時で再び記録する', async () => {
  await recordVisitAndGetToday()
  vi.setSystemTime(new Date('2026-12-13T15:00:00Z'))
  await recordVisitAndGetToday()
  expect(request.mock.calls[2][0]).toMatch(/record_visit$/)
  expect(localStorage.getItem(dayKey)).toBe('2026-12-14')
})

it('未適用や通信失敗では送信済みにせず次回に再試行する', async () => {
  request.mockResolvedValueOnce(new Response(null, { status: 404 })).mockRejectedValueOnce(new Error())
  expect(await recordVisitAndGetToday()).toBeNull()
  expect(await recordVisitAndGetToday()).toBeNull()
  expect(localStorage.getItem(dayKey)).toBeNull()
  expect(await recordVisitAndGetToday()).toBe(7)
})

it('集計失敗でも記録成功を保持し、人数を表示しない', async () => {
  request.mockResolvedValueOnce(new Response()).mockRejectedValueOnce(new Error())
  expect(await recordVisitAndGetToday()).toBeNull()
  expect(localStorage.getItem(dayKey)).toBe('2026-12-13')
})

it('未設定時は通信しない', async () => {
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
  expect(await recordVisitAndGetToday()).toBeNull()
  expect(request).not.toHaveBeenCalled()
})
