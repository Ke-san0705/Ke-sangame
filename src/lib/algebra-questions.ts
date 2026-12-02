import type { Question } from './question'
import type { Level } from './question-generator'

export type AlgebraMode = 'linear' | 'quadratic' | 'system' | 'mix'

type Draw = (min: number, max: number) => number
type AlgebraProblem = (draw: Draw) => Question

function question(expression: string, answer: number): Question {
  return { expression, answer: String(answer) }
}

function signedTerm(value: number, variable = ''): string {
  return ` ${value < 0 ? '-' : '+'} ${Math.abs(value)}${variable}`
}

function system(
  draw: Draw, min: number, max: number, xRange: [number, number] = [-6, 8], minY = -6,
): Question {
  const askForX = draw(0, 1) === 0
  const x = draw(...xRange)
  const y = draw(minY, 8)
  const a = draw(min, max)
  const b = draw(min, max)
  const c = draw(min, max)
  const d = draw(min, max)

  // Opposite signs on the y terms ensure the determinant is nonzero.
  return question(
    `$${a}x + ${b}y = ${a * x + b * y}$、$${c}x - ${d}y = ${c * x - d * y}$ の $${askForX ? 'x' : 'y'}$`,
    askForX ? x : y,
  )
}

function quadratic(draw: Draw, advanced: boolean): Question {
  const askForSmaller = draw(0, 1) === 0
  const first = draw(1, 6) * (draw(0, 1) === 0 ? -1 : 1)
  const second = (Math.abs(first) + draw(1, 5)) * (draw(0, 1) === 0 ? -1 : 1)
  const a = advanced ? draw(2, 5) : 1
  return quadraticFromRoots(first, second, a, askForSmaller, advanced)
}

function quadraticFromRoots(
  first: number, second: number, a: number, askForSmaller: boolean, moveConstant = false,
): Question {
  const b = -(a * first + a * second)
  const c = a * first * second
  const equation = moveConstant
    ? `${a}x^2${signedTerm(b, 'x')} = ${-c}`
    : `${a === 1 ? '' : a}x^2${signedTerm(b, 'x')}${signedTerm(c)} = 0`
  const label = askForSmaller ? '小さい方の解' : '大きい方の解'
  return question(`$${equation}$ の ${label}`, askForSmaller ? Math.min(first, second) : Math.max(first, second))
}

function linearBothSides(draw: Draw, x: number, a: number, c: number): Question {
  const offset = (c - a) * x
  const constant = draw(1, 14)
  // Skip the value that would cancel the right-hand constant.
  const b = constant >= offset && offset > 0 ? constant + 1 : constant
  const d = b - offset
  return question(`$${a}x + ${b} = ${c}x${signedTerm(d)}$ の $x$`, x)
}

const mixProblems: Record<Level, readonly AlgebraProblem[]> = {
  1: [
    (draw) => {
      const x = draw(1, 15)
      const a = draw(1, 9)
      return question(`$x + ${a} = ${x + a}$ の $x$`, x)
    },
    (draw) => {
      const x = draw(1, 15)
      const a = draw(1, 9)
      return question(`$x - ${a} = ${x - a}$ の $x$`, x)
    },
  ],
  2: [
    (draw) => {
      const x = draw(1, 12)
      const a = draw(2, 9)
      return question(`$${a}x = ${a * x}$ の $x$`, x)
    },
    (draw) => {
      const x = draw(1, 12)
      const a = draw(2, 9)
      const b = draw(1, 15)
      return question(`$${a}x + ${b} = ${a * x + b}$ の $x$`, x)
    },
  ],
  3: [(draw) => system(draw, 1, 4)],
  4: [(draw) => quadratic(draw, false)],
  5: [
    (draw) => quadratic(draw, true),
    (draw) => system(draw, 5, 12),
    (draw) => {
      const x = draw(-9, 12)
      const a = draw(2, 8)
      const c = a + draw(1, 5)
      return linearBothSides(draw, x, a, c)
    },
  ],
}

const linearLevels: AlgebraProblem[][] = [
  [...mixProblems[1]],
  [...mixProblems[2]],
  [(draw) => {
    const x = draw(1, 12)
    const a = draw(2, 7)
    return linearBothSides(draw, x, a, draw(a + 1, 8))
  }],
  [(draw) => {
    const x = draw(-15, -1)
    const a = draw(2, 19)
    return linearBothSides(draw, x, a, draw(a + 1, 20))
  }],
]

const terminatingRootCoefficients = [2, 4, 5, 8]

const quadraticLevels: AlgebraProblem[][] = [
  [(draw) => {
    const askForSmaller = draw(0, 1) === 0
    const first = draw(1, 5)
    return quadraticFromRoots(first, first + draw(1, 4), 1, askForSmaller)
  }],
  [(draw) => {
    const askForSmaller = draw(0, 1) === 0
    const magnitude = draw(1, 6)
    return quadraticFromRoots(-magnitude, magnitude + draw(1, 5), 1, askForSmaller)
  }],
  [(draw) => {
    const askForSmaller = draw(0, 1) === 0
    const a = terminatingRootCoefficients[draw(0, terminatingRootCoefficients.length - 1)]
    const second = draw(1, 8)
    // (ax − 1)(x − second) has integer coefficients and a terminating root 1/a.
    return quadraticFromRoots(1 / a, second, a, askForSmaller)
  }],
  [(draw) => {
    const askForSmaller = draw(0, 1) === 0
    const magnitude = draw(2, 12)
    // Integer roots give the quadratic formula a positive square discriminant.
    return quadraticFromRoots(-magnitude, magnitude + draw(1, 8), draw(2, 9), askForSmaller)
  }],
]

const systemLevels: AlgebraProblem[][] = [
  [(draw) => system(draw, 1, 2, [1, 8], 1)],
  [(draw) => system(draw, 1, 4, [1, 8], 1)],
  [(draw) => system(draw, 5, 12, [1, 8], 1)],
  [(draw) => system(draw, 5, 12, [-8, -1], 1)],
]

const specializedLevels = {
  linear: linearLevels,
  quadratic: quadraticLevels,
  system: systemLevels,
}

export function createAlgebraQuestionGenerator(
  level: Level, random: () => number = Math.random, mode: AlgebraMode = 'mix',
): () => Question {
  const choices = mode === 'mix' ? mixProblems[level]
    : level === 5 ? specializedLevels[mode].flat() : specializedLevels[mode][level - 1]
  const draw: Draw = (min, max) => min + Math.floor(random() * (max - min + 1))
  return () => choices[draw(0, choices.length - 1)](draw)
}
