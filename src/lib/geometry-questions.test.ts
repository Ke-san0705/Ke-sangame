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
  trapezoidPrismVolume: [
    /^台形の角柱 底面の上底(\d+)cm・下底(\d+)cm・高さ(\d+)cm 柱の高さ(\d+)cm 体積\(cm³\)$/, (a, b, h, length) => (a + b) * h * length / 2,
    ['trapezoid', (top, bottom, height, prismHeight) => ({ top, bottom, height, prismHeight })],
  ],
  triangleHeight: [
    /^三角形 面積(\d+)cm² 底辺(\d+)cm 高さ\(cm\)$/, (area, base) => 2 * area / base,
    ['triangle', (area, base) => ({ area, base, height: null })],
  ],
  compositePrismVolume: [
    /^底面は共通の底辺(\d+)cmをもつ2つの三角形。三角形の高さはそれぞれ(\d+)cmと(\d+)cm。柱の奥行きは(\d+)cm。角柱の体積\(cm³\)$/, (b, h1, h2, h) => (b * h1 / 2 + b * h2 / 2) * h,
    ['compositePrism', (base, firstHeight, secondHeight, prismHeight) => ({ base, firstHeight, secondHeight, prismHeight })],
  ],
  triangularPyramidVolume: [
    /^三角錐 底面の底辺(\d+)cm・高さ(\d+)cm 錐の高さ(\d+)cm 体積\(cm³\)$/, (b, h, altitude) => b * h / 2 * altitude / 3,
    ['triangularPyramid', (base, height, pyramidHeight) => ({ base, height, pyramidHeight })],
  ],
  cuboidNetVolume: [
    /^直方体の展開図 縦(\d+)cm 横(\d+)cm 高さ(\d+)cm 体積\(cm³\)$/, (l, w, h) => l * w * h,
    ['cuboidNet', (length, width, height) => ({ length, width, height })],
  ],
  cubeNetVolume: [
    /^立方体の展開図 一辺(\d+)cm 体積\(cm³\)$/, (s) => s ** 3,
    ['cubeNet', (side) => ({ side })],
  ],
  quadrilateralPyramidVolume: [
    /^四角錐 底面の縦(\d+)cm・横(\d+)cm 錐の高さ(\d+)cm 体積\(cm³\)$/, (l, w, h) => l * w * h / 3,
    ['quadrilateralPyramid', (length, width, pyramidHeight) => ({ length, width, pyramidHeight })],
  ],
  circleCircumference: [
    /^円 半径(\d+)cm \(π=3\.14\) 円周\(cm\)$/, (r) => 628 * r / 100,
    ['circle', (radius) => ({ radius })],
  ],
  rotatedRectangleVolume: [
    /^長方形 縦(\d+)cm 横(\d+)cm 縦の辺を軸に1回転 \(π=3\.14\) 体積\(cm³\)$/, (h, r) => 314 * r ** 2 * h / 100,
    ['rotatingRectangle', (height, radius) => ({ height, radius })],
  ],
  rotatedTriangleVolume: [
    /^直角三角形 高さ(\d+)cm 底辺(\d+)cm 高さの辺を軸に1回転 \(π=3\.14\) 体積\(cm³\)$/, (h, r) => 314 * r ** 2 * h / 300,
    ['rotatingRightTriangle', (height, radius) => ({ height, radius })],
  ],
  coneVolume: [
    /^円錐 半径(\d+)cm 高さ(\d+)cm \(π=3\.14\) 体積\(cm³\)$/, (r, h) => 314 * r ** 2 * h / 300,
    ['cone', (radius, height) => ({ radius, height })],
  ],
} satisfies Record<string, GeometryCase>

const singleGenreAllocations = {
  triangle: [['triangleArea'], ['triangleHeight'], ['triangularPrismVolume'], ['compositePrismVolume', 'triangularPyramidVolume'], ['triangleArea', 'triangleHeight', 'triangularPrismVolume', 'compositePrismVolume', 'triangularPyramidVolume']],
  quadrilateral: [['rectangleArea', 'squareArea'], ['parallelogramArea', 'trapezoidArea'], ['cuboidVolume', 'cubeVolume', 'trapezoidPrismVolume'], ['cuboidNetVolume', 'cubeNetVolume', 'quadrilateralPyramidVolume'], ['rectangleArea', 'squareArea', 'parallelogramArea', 'trapezoidArea', 'cuboidVolume', 'cubeVolume', 'trapezoidPrismVolume', 'cuboidNetVolume', 'cubeNetVolume', 'quadrilateralPyramidVolume']],
  circle: [
    ['circleArea'],
    ['circleCircumference'],
    ['cylinderVolume'],
    ['rotatedRectangleVolume', 'rotatedTriangleVolume', 'coneVolume'],
    ['circleArea', 'circleCircumference', 'cylinderVolume', 'rotatedRectangleVolume', 'rotatedTriangleVolume', 'coneVolume'],
  ],
} as const

const allocations = {
  ...singleGenreAllocations,
  mix: singleGenreAllocations.triangle.map((triangle, index) => [
    ...triangle, ...singleGenreAllocations.quadrilateral[index], ...singleGenreAllocations.circle[index],
  ]),
}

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

const boundaries: Partial<Record<keyof typeof cases, [min: number[], max: number[]]>> = {
  circleArea: [[1], [10]],
  circleCircumference: [[1], [10]],
  cylinderVolume: [[2, 2], [10, 12]],
  compositePrismVolume: [[3, 2, 2, 2], [12, 12, 12, 10]],
  triangularPyramidVolume: [[3, 2, 3], [12, 12, 12]],
  cuboidVolume: [[2, 2, 2], [12, 9, 9]],
  cubeVolume: [[2], [12]],
  trapezoidPrismVolume: [[3, 4, 4, 3], [10, 19, 14, 12]],
  cuboidNetVolume: [[2, 2, 2], [12, 9, 9]],
  cubeNetVolume: [[2], [12]],
  quadrilateralPyramidVolume: [[2, 2, 3], [12, 9, 12]],
}

test.each(combinations.filter(({ mode, level, kind }) => (
  mode !== 'mix' && (mode === 'circle' || level >= 3) && kind in boundaries
)))('$mode Lv.$level 種別 $kind が寸法の上下限を生成する', ({ mode, level, variant, variants, kind }) => {
  const [prompt, calculate]: GeometryCase = cases[kind]
  const [min, max] = boundaries[kind]!
  for (const [sample, expected] of [[0, min], [0.999999, max]] as const) {
    let next = (variant + 0.5) / variants
    const generate = createGeometryQuestionGenerator(level, () => {
      const value = next
      next = sample
      return value
    }, mode)
    const { expression, answer } = generate()
    expect(expression.match(prompt)?.slice(1).map(Number)).toEqual(expected)
    expect(answer).toBe(String(calculate(...expected)))
  }
})
