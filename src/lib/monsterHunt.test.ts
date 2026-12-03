import { expect, test } from 'vitest'
import { huntEnemies } from './monsterHunt'

test('出現数は通常時と軽量設定それぞれの上限まで増える', () => {
  const charge = [{ elapsedMs: 0, power: 300 }]
  const normal = huntEnemies(600_000, 5, charge)
  const lowPower = huntEnemies(600_000, 5, charge, true)
  expect(normal).toHaveLength(224)
  expect(lowPower).toHaveLength(200)
  expect(huntEnemies(1_200_000, 5, charge)).toEqual(normal)
  expect(huntEnemies(1_200_000, 5, charge, true)).toEqual(lowPower)
})

test('新たなパワーは既存の敵の位置を変えず、以降の出現を早める', () => {
  const charge = [{ elapsedMs: 60_000, power: 300 }]
  const before = huntEnemies(60_000, 1)
  expect(huntEnemies(60_000, 1, charge)).toEqual(before)
  const later = huntEnemies(64_000, 1, charge)
  const uncharged = huntEnemies(64_000, 1)
  expect(later.slice(0, before.length)).toEqual(uncharged.slice(0, before.length))
  expect(later.length).toBeGreaterThan(uncharged.length)
  expect(later.at(-1)?.depth).toBeLessThan(0.1)
})
