import { createAlgebraQuestionGenerator, type AlgebraMode } from './algebra-questions'
import { createCalculusQuestionGenerator, type CalculusMode } from './calculus-questions'
import { createGeometryQuestionGenerator, type GeometryMode } from './geometry-questions'
import { createQuestionGenerator, type Level, type QuestionMode } from './question-generator'
import type { Question } from './question'

export const domains = {
  arithmetic: '四則演算',
  geometry: '図形',
  algebra: '文字式',
  calculus: '微積分',
} as const

export type DojoDomain = keyof typeof domains

export type DojoQuestionOptions = {
  geometryMode?: GeometryMode
  algebraMode?: AlgebraMode
  calculusMode?: CalculusMode
}

// Each factory starts a fresh round.
export type QuestionGeneratorFactory = (level: Level, mode: QuestionMode, options?: DojoQuestionOptions, random?: () => number) => () => Question

export const dojoQuestionGenerators: Partial<Record<DojoDomain, QuestionGeneratorFactory>> = {
  arithmetic: (level, mode, _options, random) => {
    const generate = createQuestionGenerator(random)
    return () => generate(level, mode)
  },
  geometry: (level, _mode, options, random) => createGeometryQuestionGenerator(level, random, options?.geometryMode),
  algebra: (level, _mode, options, random) => createAlgebraQuestionGenerator(level, random, options?.algebraMode),
  calculus: (level, _mode, options, random) => createCalculusQuestionGenerator(level, random, options?.calculusMode),
}
