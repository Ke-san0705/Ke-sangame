import type { Question } from './question'
import type { Level } from './question-generator'

export type CalculusMode = 'derivative' | 'integral' | 'mix'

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

function derivativeQuestion(polynomial: Polynomial, point: number, order: 1 | 2 = 1): Question {
  const derivative = differentiate(polynomial)
  return {
    expression: `$f(x) = ${format(polynomial)}$ の $f${order === 1 ? "'" : "''"}(${point})$ の値`,
    answer: String(evaluate(order === 1 ? derivative : differentiate(derivative), point)),
  }
}

function integrate(polynomial: Polynomial, start: number, end: number): number {
  return polynomial.reduce((sum, coefficient, index) => {
    const exponent = index + 1
    return sum + coefficient * (end ** exponent - start ** exponent) / exponent
  }, 0)
}

function integralQuestion(polynomial: Polynomial, start: number, end: number): Question {
  return {
    expression: `$\\int_{${start}}^{${end}} (${format(polynomial)})\\,dx$ の値`,
    answer: String(integrate(polynomial, start, end)),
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
    expression: `位置 $s(t) = ${format(polynomial, 't')}$ の $t = ${point}$ における${measure}`,
    answer: String(evaluate(measure === '速度' ? velocity : differentiate(velocity), point)),
  }
}

const polynomialDerivative: Problem = (draw) =>
  derivativeQuestion([draw(-4, 4), signedCoefficient(draw), draw(1, 5)], draw(-3, 3))

const polynomialIntegral: Problem = (draw) => {
  // Each coefficient is divisible by the exponent of its antiderivative term.
  const polynomial = [signedCoefficient(draw), 2 * signedCoefficient(draw), 3 * draw(1, 4)]
  const start = draw(-3, 2)
  return integralQuestion(polynomial, start, start + draw(1, 4))
}

const tangentSlope: Problem = (draw) => {
  const polynomial = [draw(-4, 4), signedCoefficient(draw), signedCoefficient(draw), draw(1, 3)]
  const point = draw(-3, 3)
  return {
    expression: `$y = ${format(polynomial)}$ の $x = ${point}$ における接線の傾き`,
    answer: String(evaluate(differentiate(polynomial), point)),
  }
}

const velocity: Problem = (draw) => motionQuestion(draw, '速度')
const acceleration: Problem = (draw) => motionQuestion(draw, '加速度')

const axisArea: Problem = (draw) => {
  const start = draw(-3, 2)
  const end = start + draw(1, 4)
  // The parabola is nonnegative between its roots, so the integral gives the area.
  const leading = -6 * draw(1, 3)
  const polynomial = [leading * start * end, -leading * (start + end), leading]
  return {
    expression: `$x = ${start}$ から $${end}$ まで、$y = ${format(polynomial)}$ と $x$ 軸の間の面積`,
    answer: String(integrate(polynomial, start, end)),
  }
}

const enclosedArea: Problem = (draw) => {
  const left = draw(-3, 1)
  const width = draw(1, 4)
  const right = left + width
  const line = [signedCoefficient(draw), signedCoefficient(draw)]
  const scale = draw(1, 2)
  // Subtracting the line from the parabola gives 6 * scale * (x - left) * (x - right).
  const parabola = [
    line[0] + 6 * scale * left * right,
    line[1] - 6 * scale * (left + right),
    6 * scale,
  ]
  return {
    expression: `放物線 $y = ${format(parabola)}$ と直線 $y = ${format(line)}$ で囲まれた面積`,
    answer: String(scale * width ** 3),
  }
}

const distance: Problem = (draw) => {
  const velocity = [draw(1, 4), 2 * draw(1, 3)]
  const start = draw(0, 3)
  const end = start + draw(1, 4)
  return {
    expression: `$t = ${start}$ から $${end}$ まで、速度 $v(t) = ${format(velocity, 't')}$ の物体が進む距離`,
    answer: String(integrate(velocity, start, end)),
  }
}

const problems: Record<CalculusMode, Record<Level, readonly Problem[]>> = {
  mix: {
    1: [(draw) => derivativeQuestion(draw(2, 3) === 2 ? [0, 0, 1] : [0, 0, 0, 1], draw(-3, 3))],
    2: [polynomialDerivative],
    3: [integrateMonomial(0), integrateMonomial(1), integrateMonomial(2)],
    4: [polynomialIntegral],
    5: [tangentSlope, velocity, acceleration],
  },
  derivative: {
    1: [(draw) => derivativeQuestion([...Array<number>(draw(2, 5)).fill(0), 1], draw(-3, 3))],
    2: [polynomialDerivative],
    3: [tangentSlope],
    4: [velocity, acceleration],
    5: [
      tangentSlope,
      velocity,
      (draw) => derivativeQuestion([draw(-4, 4), signedCoefficient(draw), signedCoefficient(draw), draw(1, 3)], draw(-3, 3), 2),
    ],
  },
  integral: {
    1: [(draw) => integrateMonomial(draw(1, 5))(draw)],
    2: [polynomialIntegral],
    3: [axisArea],
    4: [enclosedArea],
    5: [axisArea, enclosedArea, distance],
  },
}

export function createCalculusQuestionGenerator(
  level: Level,
  random: () => number = Math.random,
  mode: CalculusMode = 'mix',
): () => Question {
  const choices = problems[mode][level]
  const draw: Draw = (min, max) => min + Math.floor(random() * (max - min + 1))
  return () => choices[draw(0, choices.length - 1)](draw)
}
