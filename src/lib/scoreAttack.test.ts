import { expect, test, vi } from 'vitest'
import { domains, dojoQuestionGenerators, type DojoDomain } from './dojoQuestions'
import { createScoreAttackRandom, getScoreAttackDay, scoreAttackRules } from './scoreAttack'

const beforeMidnight = new Date('2026-12-02T14:59:59.999Z')
const midnight = new Date('2026-12-02T15:00:00.000Z')

test('日替わりの境界は日本時間の午前0時', () => {
  expect(getScoreAttackDay(beforeMidnight)).toBe('2026-12-02')
  expect(getScoreAttackDay(midnight)).toBe('2026-12-03')
})

test.each(Object.keys(domains) as DojoDomain[])('%s の問題列は同じ JST 日付で再現できる', (domain) => {
  const sequence = (start: Date) => {
    const generate = dojoQuestionGenerators[domain]!(
      3, scoreAttackRules.operation, undefined,
      createScoreAttackRandom(getScoreAttackDay(start), domain, 3),
    )
    return Array.from({ length: 80 }, () => generate())
  }

  const first = sequence(beforeMidnight)
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.99)
  try {
    expect(sequence(new Date('2026-12-01T15:00:00.000Z'))).toEqual(first)
    expect(sequence(midnight)).not.toEqual(first)
    expect(random).not.toHaveBeenCalled()
  } finally {
    random.mockRestore()
  }
})

test('同じ日付とジャンルでもレベルがシードに反映される', () => {
  const day = getScoreAttackDay(beforeMidnight)
  const firstSamples = ([1, 2, 3, 4, 5] as const).map((level) =>
    createScoreAttackRandom(day, 'arithmetic', level)(),
  )
  expect(new Set(firstSamples).size).toBe(5)
})
