import { ENEMY_SPAWN_ORDER, ENEMY_TYPES } from './enemyApproachConfig'
import { CHARGE_POWER } from './huntConfig'
import type { Level } from './question-generator'

const initialEnemies = 3
// Keep the field bounded in untimed accuracy runs.
const maxEnemies = 224
const lowPowerMaxEnemies = 200
const baseSpawnAcceleration = 0.010
export const chargeForMaxSpawnBoost = 300
const maxSpawnBoost = 0.5
export const huntPowerPerKo = CHARGE_POWER.perCorrect + CHARGE_POWER.perMaxCombo

export type HuntEnemy = { id: number; sprite: string; x: number; depth: number }

export type HuntCharge = { elapsedMs: number; power: number }

export function huntEnemies(elapsedMs: number, level: Level, charge: readonly HuntCharge[] = [], lowPower = false): HuntEnemy[] {
  const seconds = elapsedMs / 1000
  const rate = 0.72 + 0.10 * (level - 1)
  const cap = lowPower ? lowPowerMaxEnemies : maxEnemies
  const spawnTimes = Array<number>(initialEnemies).fill(0)
  const baseProgress = (time: number) => rate * time + baseSpawnAcceleration * time ** 2 / 2
  let periodStart = 0
  let progress = 0
  let multiplier = 1

  // Apply each charge increase from the answer time forward.
  for (let index = 0; index <= charge.length && spawnTimes.length < cap; index++) {
    const next = charge[index]
    const periodEnd = Math.min(seconds, next ? next.elapsedMs / 1000 : seconds)
    const startProgress = baseProgress(periodStart)
    const endProgress = progress + multiplier * (baseProgress(periodEnd) - startProgress)
    while (spawnTimes.length < cap && spawnTimes.length - initialEnemies + 1 <= endProgress) {
      const spawn = spawnTimes.length - initialEnemies + 1
      const target = startProgress + (spawn - progress) / multiplier
      // Invert the accumulated base rate to get the arrival time.
      spawnTimes.push(2 * target / (rate + Math.sqrt(rate ** 2 + 2 * baseSpawnAcceleration * target)))
    }
    if (!next || periodEnd === seconds) break
    periodStart = periodEnd
    progress = endProgress
    multiplier = 1 + maxSpawnBoost * Math.min(1, next.power / chargeForMaxSpawnBoost)
  }

  return spawnTimes.map((spawnAt, id) => {
    const type = ENEMY_TYPES[ENEMY_SPAWN_ORDER[id % ENEMY_SPAWN_ORDER.length]]
    const age = Math.max(0, seconds - spawnAt)
    const depth = Math.min(0.65 + (id * 11 % 19) / 100, age * type.speed)
    const lane = ((id * 37) % 97) / 96 - 0.5
    return { id, sprite: type.sprite, x: 50 + lane * (62 + depth * 24), depth }
  })
}

export function huntKoCount(power: number, enemyCount: number) {
  return Math.min(enemyCount, Math.floor(power / huntPowerPerKo))
}
