import type { Question } from './question'
import type { Level } from './question-generator'

type Draw = (min: number, max: number) => number
type Problem = (draw: Draw) => Question

// Coefficients are indexed by exponent, starting with the constant term.
type Polynomial = readonly number[]

function format(polynomial: Polynomial, variable = 'x'): string {
  const terms: string[] = []
  for (let exponent = polynomial.length - 1; exponent >= 0; exponent--) {
    const coefficient = polynomial[exponent]
    if (coefficient === 0) continue
    const magnitude = Math.abs(coefficient)
    const power = exponent === 0 ? '' : exponent === 1 ? variable : `${variable}^${exponent}`
    const factor = power && magnitude === 1 ? '' : String(magnitude)
    const sign = terms.length === 0
      ? (coefficient < 0 ? '-' : '')
      : (coefficient < 0 ? ' - ' : ' + ')
    terms.push(`${sign}${factor}${power}`)
  }
  return terms.join('')
}

function differentiate(polynomial: Polynomial): Polynomial {
  return polynomial.slice(1).map((coefficient, index) => coefficient * (index + 1))
}

function evaluate(polynomial: Polynomial, point: number): number {
  return polynomial.reduceRight((value, coefficient) => value * point + coefficient, 0)
}

function signedCoefficient(draw: Draw): number {
  const magnitude = draw(1, 4)
  return draw(0, 1) === 0 ? -magnitude : magnitude
}

function derivativeQuestion(polynomial: Polynomial, point: number): Question {
  return {
    expression: `f(x) = ${format(polynomial)} の f'(${point}) の値`,
    answer: String(evaluate(differentiate(polynomial), point)),
  }
}

function integralQuestion(polynomial: Polynomial, start: number, end: number): Question {
  const answer = polynomial.reduce((sum, coefficient, index) => {
    const exponent = index + 1
    return sum + coefficient * (end ** exponent - start ** exponent) / exponent
  }, 0)
  return {
    expression: `∫[${start}→${end}] ${format(polynomial)} dx の値`,
    answer: String(answer),
  }
}

function integrateMonomial(exponent: number): Problem {
  return (draw) => {
    const polynomial = Array<number>(exponent).fill(0)
    polynomial.push(exponent === 0 ? signedCoefficient(draw) : 1)
    const start = draw(-3, 1)
    // Congruent endpoints make the difference of their powers divisible by exponent + 1.
    return integralQuestion(polynomial, start, start + (exponent + 1) * draw(1, 2))
  }
}

function motionQuestion(draw: Draw, measure: '速度' | '加速度'): Question {
  const polynomial = [draw(0, 5), signedCoefficient(draw), signedCoefficient(draw), draw(1, 3)]
  const point = draw(0, 4)
  const velocity = differentiate(polynomial)
  return {
    expression: `位置 s(t) = ${format(polynomial, 't')} の t = ${point} における${measure}`,
    answer: String(evaluate(measure === '速度' ? velocity : differentiate(velocity), point)),
  }
}

const problems: Record<Level, readonly Problem[]> = {
  1: [(draw) => derivativeQuestion(draw(2, 3) === 2 ? [0, 0, 1] : [0, 0, 0, 1], draw(-3, 3))],
  2: [(draw) => derivativeQuestion([draw(-4, 4), signedCoefficient(draw), draw(1, 5)], draw(-3, 3))],
  3: [integrateMonomial(0), integrateMonomial(1), integrateMonomial(2)],
  4: [(draw) => {
    // Each coefficient is divisible by the exponent of its antiderivative term.
    const polynomial = [signedCoefficient(draw), 2 * signedCoefficient(draw), 3 * draw(1, 4)]
    const start = draw(-3, 2)
    return integralQuestion(polynomial, start, start + draw(1, 4))
  }],
  5: [
    (draw) => {
      const polynomial = [draw(-4, 4), signedCoefficient(draw), signedCoefficient(draw), draw(1, 3)]
      const point = draw(-3, 3)
      return {
        expression: `y = ${format(polynomial)} の x = ${point} における接線の傾き`,
        answer: String(evaluate(differentiate(polynomial), point)),
      }
    },
    (draw) => motionQuestion(draw, '速度'),
    (draw) => motionQuestion(draw, '加速度'),
  ],
}

export function createCalculusQuestionGenerator(level: Level, random: () => number = Math.random): () => Question {
  const choices = problems[level]
  const draw: Draw = (min, max) => min + Math.floor(random() * (max - min + 1))
  return () => choices[draw(0, choices.length - 1)](draw)
}
