import { expect, test } from 'vitest'
import { createCalculusQuestionGenerator, type CalculusMode } from './calculus-questions'
import type { Level } from './question-generator'

function evaluate(polynomial: string, value: number): number {
  return polynomial.replaceAll(' ', '').match(/[+-]?[^+-]+/g)!.reduce((sum, term) => {
    const [, coefficient, variable, exponent] = term.match(/^([+-]?\d*)([xt])?(?:\^(\d+))?$/)!
    const factor = coefficient === '-' ? -1 : ['', '+'].includes(coefficient) ? 1 : Number(coefficient)
    return sum + factor * value ** (variable ? Number(exponent ?? 1) : 0)
  }, 0)
}

function* samples(level: Level, kind: number, count: number, mode: CalculusMode = 'mix') {
  let state = 149
  for (let index = 0; index < 100; index++) {
    let first = true
    yield createCalculusQuestionGenerator(level, () => {
      if (first) {
        first = false
        return (kind + 0.5) / count
      }
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0
      return state / 2 ** 32
    }, mode)()
  }
}

const integral = /^\$\\int_\{(-?\d+)\}\^\{(-?\d+)\} \(([^$]+)\)\\,dx\$ の値$/

test.each([
  [3, 0, 3, /^-?\d+$/],
  [3, 1, 3, /^x$/],
  [3, 2, 3, /^x\^2$/],
  [4, 0, 1, /^\d+x\^2 [+-] \d+x [+-] \d+$/],
] as const)('Lv.%i の定積分（種別 %i）をシンプソン則で検算する', (level, kind, count, form) => {
  for (const { expression, answer } of samples(level, kind, count)) {
    const [, start, end, polynomial] = expression.match(integral)!
    const a = Number(start)
    const b = Number(end)
    expect(a).toBeLessThan(b)
    expect(polynomial).toMatch(form)
    const expected = (b - a) / 6 * (
      evaluate(polynomial, a) + 4 * evaluate(polynomial, (a + b) / 2) + evaluate(polynomial, b)
    )
    expect(answer).toMatch(/^-?\d+$/)
    expect(Number(answer)).toBeCloseTo(expected, 8)
  }
})

const firstDerivative = /^\$f\(x\) = ([^$]+)\$ の \$f'\((-?\d+)\)\$ の値$/
const tangent = /^\$y = ([^$]+)\$ の \$x = (-?\d+)\$ における接線の傾き$/
const velocity = /^位置 \$s\(t\) = ([^$]+)\$ の \$t = (\d+)\$ における速度$/
const acceleration = /^位置 \$s\(t\) = ([^$]+)\$ の \$t = (\d+)\$ における加速度$/
const secondDerivative = /^\$f\(x\) = ([^$]+)\$ の \$f''\((-?\d+)\)\$ の値$/

test.each([
  ['mix', 1, 0, 1, firstDerivative, 1],
  ['mix', 2, 0, 1, firstDerivative, 1],
  ['mix', 5, 0, 3, tangent, 1],
  ['mix', 5, 1, 3, velocity, 1],
  ['mix', 5, 2, 3, acceleration, 2],
  ['derivative', 1, 0, 1, firstDerivative, 1],
  ['derivative', 2, 0, 1, firstDerivative, 1],
  ['derivative', 3, 0, 1, tangent, 1],
  ['derivative', 4, 0, 2, velocity, 1],
  ['derivative', 4, 1, 2, acceleration, 2],
  ['derivative', 5, 0, 3, tangent, 1],
  ['derivative', 5, 1, 3, velocity, 1],
  ['derivative', 5, 2, 3, secondDerivative, 2],
] as const)('%s Lv.%i（種別 %i）の微分を検算する', (mode, level, kind, count, prompt, order) => {
  const monomials = new Set<string>()
  for (const { expression, answer } of samples(level, kind, count, mode)) {
    expect(expression).toMatch(prompt)
    const [, polynomial, point] = expression.match(prompt)!
    if (level === 1) monomials.add(polynomial)
    if (level === 2) expect(polynomial.match(/[+-]?[^+-]+/g)!.length).toBeGreaterThanOrEqual(2)
    const x = Number(point)
    const h = 0.001
    const left = evaluate(polynomial, x - h)
    const right = evaluate(polynomial, x + h)
    const expected = order === 1
      ? (right - left) / (2 * h)
      : (right - 2 * evaluate(polynomial, x) + left) / h ** 2
    expect(answer).toMatch(/^-?\d+$/)
    expect(Number(answer)).toBeCloseTo(expected, 3)
  }
  if (level === 1) {
    expect(monomials).toEqual(new Set(mode === 'mix' ? ['x^2', 'x^3'] : ['x^2', 'x^3', 'x^4', 'x^5']))
  }
})

const axisArea = /^\$x = (-?\d+)\$ から \$(-?\d+)\$ まで、\$y = ([^$]+)\$ と \$x\$ 軸の間の面積$/
const distance = /^\$t = (\d+)\$ から \$(\d+)\$ まで、速度 \$v\(t\) = ([^$]+)\$ の物体が進む距離$/

function quadrature(a: number, b: number, f: (x: number) => number): number {
  // Boole's rule integrates polynomials of degree up to five exactly.
  const h = (b - a) / 4
  return (2 * h / 45) * [7, 32, 12, 32, 7].reduce(
    (sum, weight, i) => sum + weight * f(a + i * h), 0,
  )
}

test.each([
  [1, 0, 1, integral, /^x(?:\^[2-5])?$/],
  [2, 0, 1, integral, /^\d+x\^2 [+-] \d+x [+-] \d+$/],
  [3, 0, 1, axisArea, /x\^2/],
  [5, 0, 3, axisArea, /x\^2/],
  [5, 2, 3, distance, /t/],
] as const)('積分のみ Lv.%i（種別 %i）の解を検算する', (level, kind, count, prompt, form) => {
  const monomials = new Set<string>()
  for (const { expression, answer } of samples(level, kind, count, 'integral')) {
    expect(expression).toMatch(prompt)
    const [, start, end, polynomial] = expression.match(prompt)!
    expect(polynomial).toMatch(form)
    if (level === 1) monomials.add(polynomial)
    const a = Number(start)
    const b = Number(end)
    expect(a).toBeLessThan(b)
    if (prompt === axisArea) {
      expect(evaluate(polynomial, a)).toBe(0)
      expect(evaluate(polynomial, b)).toBe(0)
      expect(evaluate(polynomial, (a + b) / 2)).toBeGreaterThan(0)
    }
    const expected = quadrature(a, b, (x) => {
      const value = evaluate(polynomial, x)
      return prompt === integral ? value : Math.abs(value)
    })
    expect(answer).toMatch(/^-?\d+$/)
    expect(Number(answer)).toBeCloseTo(expected, 8)
  }
  if (level === 1) expect(monomials).toEqual(new Set(['x', 'x^2', 'x^3', 'x^4', 'x^5']))
})

test.each([[4, 0, 1], [5, 1, 3]] as const)(
  '積分のみ Lv.%i（種別 %i）の放物線と直線の間の面積を検算する',
  (level, kind, count) => {
    const prompt = /^放物線 \$y = ([^$]+)\$ と直線 \$y = ([^$]+)\$ で囲まれた面積$/
    for (const { expression, answer } of samples(level, kind, count, 'integral')) {
      expect(expression).toMatch(prompt)
      const [, parabola, line] = expression.match(prompt)!
      const gap = (x: number) => evaluate(parabola, x) - evaluate(line, x)
      const c = gap(0)
      const a = (gap(1) + gap(-1)) / 2 - c
      const b = (gap(1) - gap(-1)) / 2
      const discriminant = b ** 2 - 4 * a * c
      expect(a).toBeGreaterThan(0)
      expect(discriminant).toBeGreaterThan(0)
      const left = (-b - Math.sqrt(discriminant)) / (2 * a)
      const right = (-b + Math.sqrt(discriminant)) / (2 * a)
      expect(answer).toMatch(/^\d+$/)
      expect(Number(answer)).toBeCloseTo(quadrature(left, right, (x) => -gap(x)), 8)
    }
  },
)
