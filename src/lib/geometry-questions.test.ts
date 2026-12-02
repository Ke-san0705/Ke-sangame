import { expect, test } from 'vitest'
import { createGeometryQuestionGenerator } from './geometry-questions'
import type { Level } from './question-generator'

type GeometryCase = [
  prompt: RegExp,
  calculate: (...dimensions: number[]) => number,
  figure: [string, (...dimensions: number[]) => object],
]

const cases = {
  triangleArea: [
    /^三角形 底辺(\d+)cm 高さ(\d+)cm 面積\(cm²\)$/, (b, h) => b * h / 2,
    ['triangle', (base, height) => ({ base, height })],
  ],
  rectangleArea: [
    /^長方形 縦(\d+)cm 横(\d+)cm 面積\(cm²\)$/, (a, b) => a * b,
    ['rectangle', (length, width) => ({ length, width })],
  ],
  squareArea: [
    /^正方形 一辺(\d+)cm 面積\(cm²\)$/, (a) => a ** 2,
    ['square', (side) => ({ side })],
  ],
  parallelogramArea: [
    /^平行四辺形 底辺(\d+)cm 高さ(\d+)cm 面積\(cm²\)$/, (b, h) => b * h,
    ['parallelogram', (base, height) => ({ base, height })],
  ],
  trapezoidArea: [
    /^台形 上底(\d+)cm 下底(\d+)cm 高さ(\d+)cm 面積\(cm²\)$/, (a, b, h) => (a + b) * h / 2,
    ['trapezoid', (top, bottom, height) => ({ top, bottom, height })],
  ],
  rectangleWidth: [
    /^長方形 面積(\d+)cm² 縦(\d+)cm 横\(cm\)$/, (area, a) => area / a,
    ['rectangle', (area, length) => ({ area, length, width: null })],
  ],
  circleArea: [
    /^円 半径(\d+)cm \(π=3\.14\) 面積\(cm²\)$/, (r) => 314 * r ** 2 / 100,
    ['circle', (radius) => ({ radius })],
  ],
  cuboidVolume: [
    /^直方体 縦(\d+)cm 横(\d+)cm 高さ(\d+)cm 体積\(cm³\)$/, (a, b, h) => a * b * h,
    ['cuboid', (length, width, height) => ({ length, width, height })],
  ],
  cubeVolume: [
    /^立方体 一辺(\d+)cm 体積\(cm³\)$/, (a) => a ** 3,
    ['cube', (side) => ({ side })],
  ],
  triangularPrismVolume: [
    /^三角柱 底面の底辺(\d+)cm・高さ(\d+)cm 柱の高さ(\d+)cm 体積\(cm³\)$/, (b, h, length) => b * h * length / 2,
    ['triangularPrism', (base, height, prismHeight) => ({ base, height, prismHeight })],
  ],
  cylinderVolume: [
    /^円柱 半径(\d+)cm 高さ(\d+)cm \(π=3\.14\) 体積\(cm³\)$/, (r, h) => 314 * r ** 2 * h / 100,
    ['cylinder', (radius, height) => ({ radius, height })],
  ],
  cuboidHeight: [
    /^直方体 体積(\d+)cm³ 底面積(\d+)cm² 高さ\(cm\)$/, (volume, area) => volume / area,
    ['cuboid', (volume, baseArea) => ({ volume, baseArea, height: null })],
  ],
  trapezoidPrismVolume: [
    /^台形の角柱 底面の上底(\d+)cm・下底(\d+)cm・高さ(\d+)cm 柱の高さ(\d+)cm 体積\(cm³\)$/, (a, b, h, length) => (a + b) * h * length / 2,
    ['trapezoid', (top, bottom, height, prismHeight) => ({ top, bottom, height, prismHeight })],
  ],
  triangleHeight: [
    /^三角形 面積(\d+)cm² 底辺(\d+)cm 高さ\(cm\)$/, (area, base) => 2 * area / base,
    ['triangle', (area, base) => ({ area, base, height: null })],
  ],
  triangularPrismHeight: [
    /^三角柱 体積(\d+)cm³ 底面の底辺(\d+)cm・高さ(\d+)cm 柱の高さ\(cm\)$/, (volume, base, height) => 2 * volume / (base * height),
    ['triangularPrism', (volume, base, height) => ({ volume, base, height, prismHeight: null })],
  ],
  circleRadius: [
    /^円 面積(\d+(?:\.\d+)?)cm² \(π=3\.14\) 半径\(cm\)$/, (area) => Math.sqrt(Math.round(area * 100) / 314),
    ['circle', (area) => ({ area, radius: null })],
  ],
  cylinderHeight: [
    /^円柱 体積(\d+(?:\.\d+)?)cm³ 半径(\d+)cm \(π=3\.14\) 高さ\(cm\)$/, (volume, radius) => Math.round(volume * 100) / (314 * radius ** 2),
    ['cylinder', (volume, radius) => ({ volume, radius, height: null })],
  ],
} satisfies Record<string, GeometryCase>

const allocations = {
  mix: [['triangleArea', 'rectangleArea', 'squareArea'], ['parallelogramArea', 'trapezoidArea'], ['rectangleWidth', 'circleArea'], ['cuboidVolume', 'cubeVolume', 'triangularPrismVolume'], ['cylinderVolume', 'cuboidHeight', 'trapezoidPrismVolume']],
  triangle: [['triangleArea'], ['triangleHeight'], ['triangularPrismVolume'], ['triangularPrismHeight'], ['triangleArea', 'triangleHeight', 'triangularPrismVolume', 'triangularPrismHeight']],
  quadrilateral: [['rectangleArea', 'squareArea'], ['parallelogramArea', 'trapezoidArea'], ['rectangleWidth'], ['cuboidVolume', 'cubeVolume'], ['cuboidHeight', 'trapezoidPrismVolume']],
  circle: [['circleArea'], ['circleRadius'], ['cylinderVolume'], ['cylinderHeight'], ['circleArea', 'circleRadius', 'cylinderVolume', 'cylinderHeight']],
} as const

const combinations = (Object.keys(allocations) as (keyof typeof allocations)[]).flatMap((mode) =>
  allocations[mode].flatMap((choices, index) => choices.map((kind, variant) => ({
    mode, level: (index + 1) as Level, variant, variants: choices.length, kind,
  }))),
)

test.each(combinations)('$mode Lv.$level 種別 $kind の問題文・図・正答が一致する', ({ mode, level, variant, variants, kind: problem }) => {
  const [prompt, calculate, [kind, params]]: GeometryCase = cases[problem]
  for (let seed = 0; seed < 100; seed++) {
    const samples = [(variant + (seed + 0.5) / 100) / variants, seed / 100]
    let state = seed
    const generate = createGeometryQuestionGenerator(level, () => {
      state = (state * 1664525 + 1013904223) >>> 0
      return samples.shift() ?? state / 2 ** 32
    }, mode)

    const { expression, answer, figure } = generate()
    const match = expression.match(prompt)
    expect(match, expression).not.toBeNull()
    const dimensions = match!.slice(1).map(Number)
    expect(dimensions.every((value) => value > 0)).toBe(true)
    expect(figure).toEqual({ kind, params: params(...dimensions) })
    const expected = calculate(...dimensions)
    if (!expression.includes('π')) expect(Number.isInteger(expected)).toBe(true)
    expect(answer).toMatch(/^\d+(?:\.\d{1,2})?$/)
    expect(answer).toBe(String(expected))
  }
})
