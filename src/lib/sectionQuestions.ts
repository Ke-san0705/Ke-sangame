import { createGeometryQuestionGenerator } from './geometry-questions'
import { createAlgebraQuestionGenerator } from './algebra-questions'
import { createCalculusQuestionGenerator } from './calculus-questions'
import { createQuestionGenerator } from './question-generator'
import type { Question } from './question'

const number = () => 2 + Math.floor(Math.random() * 8)

function specialAngle(): Question {
  const ratios = [
    ['sin 30°', 0.5], ['cos 60°', 0.5], ['tan 45°', 1],
    ['sin 90°', 1], ['cos 0°', 1], ['cos 90°', 0], ['sin 0°', 0],
  ] as const
  const [expression, value] = ratios[Math.floor(Math.random() * ratios.length)]
  return { expression, answer: String(value) }
}

function sideRatio(): Question {
  const length = number()
  if (Math.random() < 0.5) return {
    expression: `直角三角形の斜辺が${2 * length}、30°の対辺は？`, answer: String(length),
  }
  return { expression: `直角三角形で45°の隣辺が${length}、対辺は？`, answer: String(length) }
}

function substitution(): Question {
  const a = number(), b = number(), x = number()
  return { expression: `$x=${x}$ のとき $${a}x+${b}$`, answer: String(a * x + b) }
}

function coefficient(): Question {
  const a = number(), b = number()
  return { expression: `$(x+${a})(x+${b})$ の $x$ の係数`, answer: String(a + b) }
}

export function sectionGenerator(stage: number, step: number) {
  const arithmetic = createQuestionGenerator()
  const level = step === 0 ? 1 : 2
  function generators(): Array<() => Question> {
    switch (stage) {
      case 0: return (['addition', 'subtraction', 'multiplication', 'division'] as const)
        .map(mode => () => arithmetic(level, mode))
      case 1: return [
        createGeometryQuestionGenerator(1, Math.random, 'quadrilateral'),
        createGeometryQuestionGenerator(1, Math.random, 'triangle'),
        createGeometryQuestionGenerator(2, Math.random, 'quadrilateral'),
        createGeometryQuestionGenerator(1, Math.random, 'circle'),
      ]
      case 2: return [specialAngle, sideRatio]
      case 3: return [substitution, coefficient, createAlgebraQuestionGenerator(level, Math.random, 'linear')]
      default: {
        const mode = stage === 4 ? 'derivative' : 'integral'
        return [
          createCalculusQuestionGenerator(1, Math.random, mode),
          createCalculusQuestionGenerator(2, Math.random, mode),
        ]
      }
    }
  }
  const pool = generators()
  // 型別にまとめて練習 → 順番に切り替え → ランダムに混ぜる
  return (i: number) => {
    const index = step === 0 ? Math.floor(i * pool.length / 20)
      : step === 1 ? i % pool.length : Math.floor(Math.random() * pool.length)
    return pool[index]()
  }
}
