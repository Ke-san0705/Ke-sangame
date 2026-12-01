import type { Question, QuestionFigure } from './question'
import type { Level } from './question-generator'

type Draw = (min: number, max: number) => number
type GeometryProblem = (draw: Draw) => Question

function question(expression: string, answer: number, figure: QuestionFigure): Question {
  return { expression, answer: String(answer), figure }
}

// With integer dimensions, π = 314/100 gives an exact answer in hundredths.
function withPi(factor: number): number {
  return (314 * factor) / 100
}

const problems: Record<Level, readonly GeometryProblem[]> = {
  1: [
    (draw) => {
      const base = draw(2, 9)
      const height = 2 * draw(1, 5)
      return question(
        `三角形 底辺${base}cm 高さ${height}cm 面積(cm²)`,
        base * height / 2,
        { kind: 'triangle', params: { base, height } },
      )
    },
    (draw) => {
      const length = draw(2, 9)
      const width = draw(2, 9)
      return question(
        `長方形 縦${length}cm 横${width}cm 面積(cm²)`,
        length * width,
        { kind: 'rectangle', params: { length, width } },
      )
    },
    (draw) => {
      const side = draw(2, 9)
      return question(
        `正方形 一辺${side}cm 面積(cm²)`,
        side ** 2,
        { kind: 'square', params: { side } },
      )
    },
  ],
  2: [
    (draw) => {
      const base = draw(3, 15)
      const height = draw(2, 12)
      return question(
        `平行四辺形 底辺${base}cm 高さ${height}cm 面積(cm²)`,
        base * height,
        { kind: 'parallelogram', params: { base, height } },
      )
    },
    (draw) => {
      const top = draw(2, 9)
      const bottom = top + draw(1, 8)
      const height = 2 * draw(1, 6)
      return question(
        `台形 上底${top}cm 下底${bottom}cm 高さ${height}cm 面積(cm²)`,
        (top + bottom) * height / 2,
        { kind: 'trapezoid', params: { top, bottom, height } },
      )
    },
  ],
  3: [
    (draw) => {
      const length = draw(3, 15)
      const width = draw(2, 12)
      const area = length * width
      return question(
        `長方形 面積${area}cm² 縦${length}cm 横(cm)`,
        width,
        { kind: 'rectangle', params: { length, width: null, area } },
      )
    },
    (draw) => {
      const radius = draw(2, 12)
      return question(
        `円 半径${radius}cm (π=3.14) 面積(cm²)`,
        withPi(radius ** 2),
        { kind: 'circle', params: { radius } },
      )
    },
  ],
  4: [
    (draw) => {
      const length = draw(2, 12)
      const width = draw(2, 9)
      const height = draw(2, 9)
      return question(
        `直方体 縦${length}cm 横${width}cm 高さ${height}cm 体積(cm³)`,
        length * width * height,
        { kind: 'cuboid', params: { length, width, height } },
      )
    },
    (draw) => {
      const side = draw(2, 12)
      return question(
        `立方体 一辺${side}cm 体積(cm³)`,
        side ** 3,
        { kind: 'cube', params: { side } },
      )
    },
    (draw) => {
      const base = draw(3, 12)
      const height = 2 * draw(1, 6)
      const prismHeight = draw(2, 10)
      return question(
        `三角柱 底面の底辺${base}cm・高さ${height}cm 柱の高さ${prismHeight}cm 体積(cm³)`,
        base * height / 2 * prismHeight,
        { kind: 'triangularPrism', params: { base, height, prismHeight } },
      )
    },
  ],
  5: [
    (draw) => {
      const radius = draw(2, 10)
      const height = draw(2, 12)
      return question(
        `円柱 半径${radius}cm 高さ${height}cm (π=3.14) 体積(cm³)`,
        withPi(radius ** 2 * height),
        { kind: 'cylinder', params: { radius, height } },
      )
    },
    (draw) => {
      const area = draw(12, 90)
      const height = draw(3, 15)
      const volume = area * height
      return question(
        `直方体 体積${volume}cm³ 底面積${area}cm² 高さ(cm)`,
        height,
        { kind: 'cuboid', params: { height: null, baseArea: area, volume } },
      )
    },
    (draw) => {
      const top = draw(3, 10)
      const bottom = top + draw(1, 9)
      const height = 2 * draw(2, 7)
      const prismHeight = draw(3, 12)
      const baseArea = (top + bottom) * height / 2
      return question(
        `台形の角柱 底面の上底${top}cm・下底${bottom}cm・高さ${height}cm 柱の高さ${prismHeight}cm 体積(cm³)`,
        baseArea * prismHeight,
        { kind: 'trapezoid', params: { top, bottom, height, prismHeight } },
      )
    },
  ],
}

export function createGeometryQuestionGenerator(level: Level, random: () => number = Math.random): () => Question {
  const choices = problems[level]
  const draw: Draw = (min, max) => min + Math.floor(random() * (max - min + 1))
  return () => choices[draw(0, choices.length - 1)](draw)
}
