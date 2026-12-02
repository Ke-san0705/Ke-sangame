import { expect, test } from 'vitest'
import { createAlgebraQuestionGenerator } from './algebra-questions'
import type { Level } from './question-generator'

type EquationCase = [
  level: Level, variant: number, variants: number, prompt: RegExp,
  solve: (match: RegExpMatchArray, level: Level, selection: number) => number,
]

function solveSystem(match: RegExpMatchArray, level: Level, selection: number): number {
  const [a, b, c, d, e, f] = match.slice(1, 7).map(Number)
  const determinant = a * e + b * d
  expect(determinant).not.toBe(0)
  expect([a, b, d, e].every((coefficient) => level === 3 ? coefficient <= 4 : coefficient >= 5)).toBe(true)
  expect(match[7]).toBe(selection < 0.5 ? 'x' : 'y')
  const x = (c * e + b * f) / determinant
  const y = (d * c - a * f) / determinant
  expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true)
  return match[7] === 'x' ? x : y
}

function solveQuadratic(a: number, b: number, c: number, label: string, selection: number, integerRoots = true): number {
  const discriminant = b ** 2 - 4 * a * c
  expect(discriminant).toBeGreaterThan(0)
  const larger = (-b + Math.sqrt(discriminant)) / (2 * a)
  const smaller = (-b - Math.sqrt(discriminant)) / (2 * a)
  if (integerRoots) expect(Number.isInteger(larger) && Number.isInteger(smaller)).toBe(true)
  expect(label).toBe(selection < 0.5 ? '小さい方の解' : '大きい方の解')
  return label === '大きい方の解' ? larger : smaller
}

const system = /^\$(\d+)x \+ (\d+)y = (-?\d+)\$、\$(\d+)x - (\d+)y = (-?\d+)\$ の \$([xy])\$$/

const cases: EquationCase[] = [
  [1, 0, 2, /^\$x \+ (\d+) = (-?\d+)\$ の \$x\$$/, ([, a, b]) => Number(b) - Number(a)],
  [1, 1, 2, /^\$x - (\d+) = (-?\d+)\$ の \$x\$$/, ([, a, b]) => Number(b) + Number(a)],
  [2, 0, 2, /^\$(\d+)x = (\d+)\$ の \$x\$$/, ([, a, b]) => Number(b) / Number(a)],
  [2, 1, 2, /^\$(\d+)x \+ (\d+) = (\d+)\$ の \$x\$$/, ([, a, b, c]) => (Number(c) - Number(b)) / Number(a)],
  [3, 0, 1, system, solveSystem],
  [4, 0, 1, /^\$x\^2 ([+-]) (\d+)x ([+-]) (\d+) = 0\$ の (大きい方の解|小さい方の解)$/, (
    [, bSign, b, cSign, c, label], _level, selection,
  ) => solveQuadratic(1, signed(bSign, b), signed(cSign, c), label, selection)],
  [5, 0, 3, /^\$(\d+)x\^2 ([+-]) (\d+)x = (-?\d+)\$ の (大きい方の解|小さい方の解)$/, (
    [, a, bSign, b, c, label], _level, selection,
  ) => {
    expect(Number(a)).toBeGreaterThan(1)
    return solveQuadratic(Number(a), signed(bSign, b), -Number(c), label, selection)
  }],
  [5, 1, 3, system, solveSystem],
  [5, 2, 3, /^\$(\d+)x \+ (\d+) = (\d+)x ([+-]) (\d+)\$ の \$x\$$/, ([, a, b, c, dSign, d]) => {
    expect(a).not.toBe(c)
    expect(Number(d)).toBeGreaterThan(0)
    return (signed(dSign, d) - Number(b)) / (Number(a) - Number(c))
  }],
]

function signed(sign: string, magnitude: string): number {
  return Number(magnitude) * (sign === '-' ? -1 : 1)
}

test.each(cases)('Lv.%i 種別%i の方程式を解くと指定された正答が得られる', (level, variant, count, prompt, solve) => {
  for (let seed = 0; seed < 100; seed++) {
    const selection = seed / 100
    const samples = [(variant + 0.5) / count, selection]
    let state = seed
    const generate = createAlgebraQuestionGenerator(level, () => {
      state = (state * 1664525 + 1013904223) >>> 0
      return samples.shift() ?? state / 2 ** 32
    })

    const { expression, answer } = generate()
    const match = expression.match(prompt)
    expect(match, expression).not.toBeNull()
    const expected = solve(match!, level, selection)
    expect(Number.isInteger(expected)).toBe(true)
    if (level <= 2) expect(expected).toBeGreaterThan(0)
    expect(answer).toBe(String(expected))
  }
})

const bothSides = /^\$(\d+)x \+ (\d+) = (\d+)x ([+-]) (\d+)\$ の \$x\$$/
const standardQuadratic = /^\$(\d*)x\^2 ([+-]) (\d+)x ([+-]) (\d+) = 0\$ の (大きい方の解|小さい方の解)$/

const basicLinear = { add: cases[0], subtract: cases[1], multiply: cases[2], multiplyAndAdd: cases[3] }
const linearTypes = [['add', 'subtract'], ['multiply', 'multiplyAndAdd'], ['bothSides'], ['wideBothSides']] as const
const quadraticTypes = [['positiveRoots'], ['mixedRoots'], ['nonMonic'], ['formula']] as const
const systemTypes = [['smallCoefficients'], ['mediumCoefficients'], ['largeCoefficients'], ['negativeSolution']] as const

const subdivisions = [
  ['linear', linearTypes],
  ['quadratic', quadraticTypes],
  ['system', systemTypes],
] as const

const systemCoefficientRanges = {
  smallCoefficients: [1, 2],
  mediumCoefficients: [1, 4],
  largeCoefficients: [5, 12],
  negativeSolution: [5, 12],
} as const

function isBasicLinear(type: string): type is keyof typeof basicLinear {
  return Object.hasOwn(basicLinear, type)
}

function isSystem(type: string): type is keyof typeof systemCoefficientRanges {
  return Object.hasOwn(systemCoefficientRanges, type)
}

const specializedCases = subdivisions.flatMap(([mode, levels]) =>
  [...levels, levels.flat()].flatMap((types, index) => types.map((type, variant) => ({
    mode, level: (index + 1) as Level, type, variant, count: types.length,
  }))),
)

test.each(specializedCases)('$mode Lv.$level 種別$type の正答を検証する', ({ mode, level, type, variant, count }) => {
  for (let seed = 0; seed < 100; seed++) {
    const selection = seed / 100
    const samples = [(variant + 0.5) / count, selection]
    let state = seed
    const generate = createAlgebraQuestionGenerator(level, () => {
      state = (state * 1664525 + 1013904223) >>> 0
      return samples.shift() ?? state / 2 ** 32
    }, mode)

    const { expression, answer } = generate()
    let expected: number
    if (isBasicLinear(type)) {
      const [caseLevel, , , prompt, solve] = basicLinear[type]
      const match = expression.match(prompt)
      expect(match, expression).not.toBeNull()
      expected = solve(match!, caseLevel, selection)
    } else if (type === 'bothSides' || type === 'wideBothSides') {
      const match = expression.match(bothSides)
      expect(match, expression).not.toBeNull()
      const [, a, b, c, sign, d] = match!
      expect(a).not.toBe(c)
      expect(Math.max(Number(a), Number(c))).toBeLessThanOrEqual(type === 'bothSides' ? 8 : 20)
      expected = (signed(sign, d) - Number(b)) / (Number(a) - Number(c))
      expect(type === 'bothSides' ? expected > 0 : expected < 0).toBe(true)
    } else if (!isSystem(type)) {
      const match = expression.match(standardQuadratic)
      expect(match, expression).not.toBeNull()
      const [, coefficient, bSign, b, cSign, c, label] = match!
      const a = Number(coefficient || 1)
      const linear = signed(bSign, b)
      const constant = signed(cSign, c)
      expect(a >= 2).toBe(type === 'nonMonic' || type === 'formula')
      if (type === 'positiveRoots') {
        expect(linear).toBeLessThan(0)
        expect(constant).toBeGreaterThan(0)
      }
      if (type === 'mixedRoots' || type === 'formula') expect(constant).toBeLessThan(0)
      if (type === 'nonMonic') {
        expect(Math.abs(linear) % a).toBe(1)
        expect([2, 4, 5, 8]).toContain(a)
      }
      expected = solveQuadratic(a, linear, constant, label, selection, type !== 'nonMonic')
    } else {
      const match = expression.match(system)
      expect(match, expression).not.toBeNull()
      const [, a, b, c, d, e, f, variable] = match!
      const determinant = Number(a) * Number(e) + Number(b) * Number(d)
      expect(determinant).not.toBe(0)
      const [min, max] = systemCoefficientRanges[type]
      for (const coefficient of [a, b, d, e].map(Number)) {
        expect(coefficient).toBeGreaterThanOrEqual(min)
        expect(coefficient).toBeLessThanOrEqual(max)
      }
      const x = (Number(c) * Number(e) + Number(b) * Number(f)) / determinant
      const y = (Number(d) * Number(c) - Number(a) * Number(f)) / determinant
      expect(Number.isInteger(x) && Number.isInteger(y)).toBe(true)
      expect(type === 'negativeSolution' ? Math.min(x, y) < 0 : Math.min(x, y) > 0).toBe(true)
      expect(variable).toBe(selection < 0.5 ? 'x' : 'y')
      expected = variable === 'x' ? x : y
    }
    if (type !== 'nonMonic') expect(Number.isInteger(expected)).toBe(true)
    expect(answer).toBe(String(expected))
  }
})
