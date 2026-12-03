import { expect, test } from 'vitest'
import { createHuntFlights, huntFlightCounters } from './huntFlight'
import { huntEnemies, huntPowerPerKo } from './monsterHunt'

test.each([30, 120])('高パワーでは一部の敵が空へ消え、残りは着地する（%s秒）', (seconds) => {
  const enemies = huntEnemies(seconds * 1_000, 1)
  const low = createHuntFlights(enemies, huntPowerPerKo, false)
  const high = createHuntFlights(enemies, huntPowerPerKo * enemies.length, false)
  const sky = high.filter(({ keyframes }) => keyframes.at(-1)?.opacity === 0)
  expect(sky.length).toBeGreaterThan(0)
  expect(sky.length).toBeLessThan(enemies.length)
  for (const { keyframes } of sky) {
    expect(keyframes.at(-1)?.translate).toContain('- 110dvh')
  }
  expect(low.every(({ keyframes }) => keyframes.at(-1)?.opacity !== 0)).toBe(true)
  const skyExit = Math.max(...sky.map(({ duration }) => duration))
  expect(huntFlightCounters(high, skyExit).ko).toBe(sky.length)
  const highFinal = huntFlightCounters(high, Math.max(...high.map(({ duration }) => duration)))
  expect(highFinal.ko).toBe(enemies.length)
  expect(highFinal.distance).toBeGreaterThan(huntFlightCounters(low, Infinity).distance)
})
