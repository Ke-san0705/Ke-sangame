import { expect, test } from 'vitest'
import { createGeometryQuestionGenerator } from './geometry-questions'
import type { Level } from './question-generator'

type GeometryCase = [
  level: Level, variant: number, variants: number, prompt: RegExp,
  calculate: (...dimensions: number[]) => number,
]

const cases: GeometryCase[] = [
  [1, 0, 3, /^三角形 底辺(\d+)cm 高さ(\d+)cm 面積\(cm²\)$/, (b, h) => b * h / 2],
  [1, 1, 3, /^長方形 縦(\d+)cm 横(\d+)cm 面積\(cm²\)$/, (a, b) => a * b],
  [1, 2, 3, /^正方形 一辺(\d+)cm 面積\(cm²\)$/, (a) => a ** 2],
  [2, 0, 2, /^平行四辺形 底辺(\d+)cm 高さ(\d+)cm 面積\(cm²\)$/, (b, h) => b * h],
  [2, 1, 2, /^台形 上底(\d+)cm 下底(\d+)cm 高さ(\d+)cm 面積\(cm²\)$/, (a, b, h) => (a + b) * h / 2],
  [3, 0, 2, /^長方形 面積(\d+)cm² 縦(\d+)cm 横\(cm\)$/, (area, a) => area / a],
  [3, 1, 2, /^円 半径(\d+)cm \(π=3\.14\) 面積\(cm²\)$/, (r) => 314 * r ** 2 / 100],
  [4, 0, 3, /^直方体 縦(\d+)cm 横(\d+)cm 高さ(\d+)cm 体積\(cm³\)$/, (a, b, h) => a * b * h],
  [4, 1, 3, /^立方体 一辺(\d+)cm 体積\(cm³\)$/, (a) => a ** 3],
  [4, 2, 3, /^三角柱 底面の底辺(\d+)cm・高さ(\d+)cm 柱の高さ(\d+)cm 体積\(cm³\)$/, (b, h, length) => b * h * length / 2],
  [5, 0, 3, /^円柱 半径(\d+)cm 高さ(\d+)cm \(π=3\.14\) 体積\(cm³\)$/, (r, h) => 314 * r ** 2 * h / 100],
  [5, 1, 3, /^直方体 体積(\d+)cm³ 底面積(\d+)cm² 高さ\(cm\)$/, (volume, area) => volume / area],
  [5, 2, 3, /^台形の角柱 底面の上底(\d+)cm・下底(\d+)cm・高さ(\d+)cm 柱の高さ(\d+)cm 体積\(cm³\)$/, (a, b, h, length) => (a + b) * h * length / 2],
]

const figures: [string, (...dimensions: number[]) => object][] = [
  ['triangle', (base, height) => ({ base, height })],
  ['rectangle', (length, width) => ({ length, width })],
  ['square', (side) => ({ side })],
  ['parallelogram', (base, height) => ({ base, height })],
  ['trapezoid', (top, bottom, height) => ({ top, bottom, height })],
  ['rectangle', (area, length) => ({ area, length, width: null })],
  ['circle', (radius) => ({ radius })],
  ['cuboid', (length, width, height) => ({ length, width, height })],
  ['cube', (side) => ({ side })],
  ['triangularPrism', (base, height, prismHeight) => ({ base, height, prismHeight })],
  ['cylinder', (radius, height) => ({ radius, height })],
  ['cuboid', (volume, baseArea) => ({ volume, baseArea, height: null })],
  ['trapezoid', (top, bottom, height, prismHeight) => ({ top, bottom, height, prismHeight })],
]

test.each(cases.map((entry, index) => [...entry, figures[index]] as const))('Lv.%i 種別%i の問題文・図・正答が一致する', (level, variant, variants, prompt, calculate, [kind, params]) => {
  for (let seed = 0; seed < 100; seed++) {
    const samples = [(variant + 0.5) / variants, seed / 100]
    let state = seed
    const generate = createGeometryQuestionGenerator(level, () => {
      state = (state * 1664525 + 1013904223) >>> 0
      return samples.shift() ?? state / 2 ** 32
    })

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
