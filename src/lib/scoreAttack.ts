import type { DojoDomain } from './dojoQuestions'
import type { PlayMode } from './gameMode'

export const scoreAttackRules = {
  scoreAttack: true,
  operation: 'mix',
  level: 3,
  duration: 60,
} as const satisfies PlayMode

export function getScoreAttackDay(now = new Date()): string {
  // JST is UTC+09:00 throughout the year.
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10)
}

export function createScoreAttackRandom(day: string, domain: DojoDomain): () => number {
  // FNV-1a hashes the day and domain to a 32-bit seed.
  let state = 0x811c9dc5
  const key = `${day}:${domain}`
  for (let index = 0; index < key.length; index++) {
    state = Math.imul(state ^ key.charCodeAt(index), 0x01000193)
  }

  // Mulberry32 uses only integer operations for a reproducible sequence.
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let sample = Math.imul(state ^ (state >>> 15), state | 1)
    sample ^= sample + Math.imul(sample ^ (sample >>> 7), sample | 61)
    return ((sample ^ (sample >>> 14)) >>> 0) / 0x100000000
  }
}
