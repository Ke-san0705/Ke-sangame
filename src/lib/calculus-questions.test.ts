import { expect, test } from 'vitest'
import { createCalculusQuestionGenerator } from './calculus-questions'
import type { Level } from './question-generator'

function evaluate(polynomial: string, value: number): number {
  return polynomial.replaceAll(' ', '').match(/[+-]?[^+-]+/g)!.reduce((sum, term) => {
    const [, coefficient, variable, exponent] = term.match(/^([+-]?\d*)([xt])?(?:\^(\d+))?$/)!
    const factor = coefficient === '-' ? -1 : ['', '+'].includes(coefficient) ? 1 : Number(coefficient)
    return sum + factor * value ** (variable ? Number(exponent ?? 1) : 0)
  }, 0)
}

function* samples(level: Level, kind: number, count: number) {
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
    })()
  }
}

test.each([
  [1, 0, 1, /^f\(x\) = (x\^[23]) の f'\((-?\d+)\) の値$/, 1],
  [2, 0, 1, /^f\(x\) = (.+) の f'\((-?\d+)\) の値$/, 1],
  [5, 0, 3, /^y = (.+) の x = (-?\d+) における接線の傾き$/, 1],
  [5, 1, 3, /^位置 s\(t\) = (.+) の t = (\d+) における速度$/, 1],
  [5, 2, 3, /^位置 s\(t\) = (.+) の t = (\d+) における加速度$/, 2],
] as const)('Lv.%i の微分（種別 %i）を数値微分で検算する', (level, kind, count, prompt, order) => {
  for (const { expression, answer } of samples(level, kind, count)) {
    expect(expression).toMatch(prompt)
    const [, polynomial, point] = expression.match(prompt)!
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
})

test.each([
  [3, 0, 3, /^-?\d+$/],
  [3, 1, 3, /^x$/],
  [3, 2, 3, /^x\^2$/],
  [4, 0, 1, /^\d+x\^2 [+-] \d+x [+-] \d+$/],
] as const)('Lv.%i の定積分（種別 %i）をシンプソン則で検算する', (level, kind, count, form) => {
  for (const { expression, answer } of samples(level, kind, count)) {
    const [, start, end, polynomial] = expression.match(/^∫\[(-?\d+)→(-?\d+)\] (.+) dx の値$/)!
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
