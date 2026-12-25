import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { submitPlayRanking, submitScoreAttackScore, type SmashRankingStats } from './ranking'
import { getScoreAttackDay } from './scoreAttack'

beforeEach(() => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test')
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([{ id: 1 }])))
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

test('刹那は1時間まで。経過時間や勝数が不正なら送信しない', async () => {
  const submit = (elapsedMs: number, score = 1) => submitPlayRanking({
    mode: 'setsuna', score, stats: { elapsedMs, winReactionMs: [100] },
  }, 'テスト')
  for (const ms of [3_600_001, Infinity, NaN, 2848]) {
    await expect(submit(ms)).rejects.toThrow('この記録')
  }
  await expect(submit(3000, 2)).rejects.toThrow('この記録')
  expect(fetch).not.toHaveBeenCalled()
  await submit(3_600_000)
  expect(fetch).toHaveBeenCalledOnce()
})

test('スマッシュは敵数と正確モードの時間・正解数を制限する', async () => {
  const submit = (score: number, changes: Partial<SmashRankingStats>) => submitPlayRanking({
    mode: 'smash', score, stats: {
      level: 1, durationSeconds: 0, elapsedMs: 3_600_000, correctCount: 0, missCount: 1,
      maxCombo: 0, criticalCount: 0, calculationScore: -20, lowPower: false, chargeSteps: [], ...changes,
    },
  }, 'テスト')
  await expect(submit(225, {})).rejects.toThrow('この記録')
  await expect(submit(201, { lowPower: true })).rejects.toThrow('この記録')
  await expect(submit(0, { elapsedMs: 3_600_001 })).rejects.toThrow('この記録')
  await expect(submit(224, {
    correctCount: 14_401, maxCombo: 14_401, calculationScore: 2_376_145,
  })).rejects.toThrow('この記録')
  expect(fetch).not.toHaveBeenCalled()
  await submit(0, {})
  expect(fetch).toHaveBeenCalledOnce()
})

test('スコアアタックは60秒で240問まで', async () => {
  const submit = (count: number) => submitScoreAttackScore(
    { day: getScoreAttackDay(), domain: 'arithmetic', level: 5 }, 'テスト', count * 504, count, 0, count,
  )
  await expect(submit(241)).rejects.toThrow('この記録')
  expect(fetch).not.toHaveBeenCalled()
  await submit(240)
  expect(fetch).toHaveBeenCalledOnce()
})
