import { ENEMY_SPAWN_ORDER, ENEMY_TYPES } from './enemyApproachConfig'
import { CHARGE_POWER } from './huntConfig'
import type { Level } from './question-generator'

const initialEnemies = 3
// Keep the field bounded in untimed accuracy runs.
const maxEnemies = 192
const spawnAcceleration = 0.012
export const huntPowerPerKo = CHARGE_POWER.perCorrect + CHARGE_POWER.perMaxCombo

export type HuntEnemy = { id: number; sprite: string; x: number; depth: number }

export function huntEnemies(elapsedMs: number, level: Level): HuntEnemy[] {
  const seconds = elapsedMs / 1000
  const rate = 0.5 + 0.08 * (level - 1)
  const spawned = Math.floor(rate * seconds + spawnAcceleration * seconds ** 2 / 2)
  const count = Math.min(maxEnemies, initialEnemies + spawned)

  return Array.from({ length: count }, (_, id) => {
    const spawn = Math.max(0, id - initialEnemies + 1)
    // Invert the accumulated spawn rate to get each enemy's arrival time.
    const spawnAt = 2 * spawn / (rate + Math.sqrt(rate ** 2 + 2 * spawnAcceleration * spawn))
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
