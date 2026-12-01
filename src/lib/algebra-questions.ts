import type { Question } from './question'
import type { Level } from './question-generator'

type Draw = (min: number, max: number) => number
type AlgebraProblem = (draw: Draw) => Question

function question(expression: string, answer: number): Question {
  return { expression, answer: String(answer) }
}

function signedTerm(value: number, variable = ''): string {
  return ` ${value < 0 ? '-' : '+'} ${Math.abs(value)}${variable}`
}

function system(draw: Draw, min: number, max: number): Question {
  const askForX = draw(0, 1) === 0
  const x = draw(-6, 8)
  const y = draw(-6, 8)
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
  const b = -a * (first + second)
  const c = a * first * second
  const equation = advanced
    ? `${a}x^2${signedTerm(b, 'x')} = ${-c}`
    : `x^2${signedTerm(b, 'x')}${signedTerm(c)} = 0`
  const label = askForSmaller ? '小さい方の解' : '大きい方の解'
  return question(`$${equation}$ の ${label}`, askForSmaller ? Math.min(first, second) : Math.max(first, second))
}

const problems: Record<Level, readonly AlgebraProblem[]> = {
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
      const offset = (c - a) * x
      const constant = draw(1, 14)
      // Skip the value that would cancel the right-hand constant.
      const b = constant >= offset && offset > 0 ? constant + 1 : constant
      const d = b - offset
      return question(`$${a}x + ${b} = ${c}x${signedTerm(d)}$ の $x$`, x)
    },
  ],
}

export function createAlgebraQuestionGenerator(level: Level, random: () => number = Math.random): () => Question {
  const choices = problems[level]
  const draw: Draw = (min, max) => min + Math.floor(random() * (max - min + 1))
  return () => choices[draw(0, choices.length - 1)](draw)
}
