import { createAlgebraQuestionGenerator } from './algebra-questions'
import { createCalculusQuestionGenerator } from './calculus-questions'
import { createGeometryQuestionGenerator } from './geometry-questions'
import { createQuestionGenerator, type Level, type QuestionMode } from './question-generator'
import type { Question } from './question'

export const domains = {
  arithmetic: '四則演算',
  geometry: '図形',
  algebra: '文字式',
  calculus: '微積分',
} as const

export type DojoDomain = keyof typeof domains

// Each factory starts a fresh round. Other domains only need the level.
export type QuestionGeneratorFactory = (level: Level, mode: QuestionMode) => () => Question

export const dojoQuestionGenerators: Partial<Record<DojoDomain, QuestionGeneratorFactory>> = {
  arithmetic: (level, mode) => {
    const generate = createQuestionGenerator()
    return () => generate(level, mode)
  },
  geometry: (level) => createGeometryQuestionGenerator(level),
  algebra: (level) => createAlgebraQuestionGenerator(level),
  calculus: (level) => createCalculusQuestionGenerator(level),
}
