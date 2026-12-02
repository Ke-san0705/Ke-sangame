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
export type QuestionGeneratorFactory = (level: Level, mode: QuestionMode, options?: DojoQuestionOptions) => () => Question

export const dojoQuestionGenerators: Partial<Record<DojoDomain, QuestionGeneratorFactory>> = {
  arithmetic: (level, mode) => {
    const generate = createQuestionGenerator()
    return () => generate(level, mode)
  },
  geometry: (level, _mode, options) => createGeometryQuestionGenerator(level, undefined, options?.geometryMode),
  algebra: (level, _mode, options) => createAlgebraQuestionGenerator(level, undefined, options?.algebraMode),
  calculus: (level, _mode, options) => createCalculusQuestionGenerator(level, undefined, options?.calculusMode),
}
