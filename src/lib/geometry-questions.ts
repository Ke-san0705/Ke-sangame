import type { Question, QuestionFigure } from './question'
import type { Level } from './question-generator'

export type GeometryMode = 'triangle' | 'quadrilateral' | 'circle' | 'mix'

type Draw = (min: number, max: number) => number
type GeometryProblem = (draw: Draw) => Question

function question(expression: string, answer: number, figure: QuestionFigure): Question {
  return { expression, answer: String(answer), figure }
}

// With integer dimensions, π = 314/100 gives an exact answer in hundredths.
function withPi(factor: number): number {
  return (314 * factor) / 100
}

function triangleArea(draw: Draw): Question {
  const base = draw(2, 9)
  const height = 2 * draw(1, 5)
  return question(
    `三角形 底辺${base}cm 高さ${height}cm 面積(cm²)`,
    base * height / 2,
    { kind: 'triangle', params: { base, height } },
  )
}

function rectangleArea(draw: Draw): Question {
  const length = draw(2, 9)
  const width = draw(2, 9)
  return question(
    `長方形 縦${length}cm 横${width}cm 面積(cm²)`,
    length * width,
    { kind: 'rectangle', params: { length, width } },
  )
}

function squareArea(draw: Draw): Question {
  const side = draw(2, 9)
  return question(
    `正方形 一辺${side}cm 面積(cm²)`,
    side ** 2,
    { kind: 'square', params: { side } },
  )
}

function parallelogramArea(draw: Draw): Question {
  const base = draw(3, 15)
  const height = draw(2, 12)
  return question(
    `平行四辺形 底辺${base}cm 高さ${height}cm 面積(cm²)`,
    base * height,
    { kind: 'parallelogram', params: { base, height } },
  )
}

function trapezoidArea(draw: Draw): Question {
  const top = draw(2, 9)
  const bottom = top + draw(1, 8)
  const height = 2 * draw(1, 6)
  return question(
    `台形 上底${top}cm 下底${bottom}cm 高さ${height}cm 面積(cm²)`,
    (top + bottom) * height / 2,
    { kind: 'trapezoid', params: { top, bottom, height } },
  )
}

function circleArea(draw: Draw): Question {
  const radius = draw(1, 10)
  return question(
    `円 半径${radius}cm (π=3.14) 面積(cm²)`,
    withPi(radius ** 2),
    { kind: 'circle', params: { radius } },
  )
}

function cuboidVolume(draw: Draw): Question {
  const length = draw(2, 12)
  const width = draw(2, 9)
  const height = draw(2, 9)
  return question(
    `直方体 縦${length}cm 横${width}cm 高さ${height}cm 体積(cm³)`,
    length * width * height,
    { kind: 'cuboid', params: { length, width, height } },
  )
}

function cubeVolume(draw: Draw): Question {
  const side = draw(2, 12)
  return question(
    `立方体 一辺${side}cm 体積(cm³)`,
    side ** 3,
    { kind: 'cube', params: { side } },
  )
}

function triangularPrismVolume(draw: Draw): Question {
  const base = draw(3, 12)
  const height = 2 * draw(1, 6)
  const prismHeight = draw(2, 10)
  return question(
    `三角柱 底面の底辺${base}cm・高さ${height}cm 柱の高さ${prismHeight}cm 体積(cm³)`,
    base * height / 2 * prismHeight,
    { kind: 'triangularPrism', params: { base, height, prismHeight } },
  )
}

function cylinderVolume(draw: Draw): Question {
  const radius = draw(2, 10)
  const height = draw(2, 12)
  return question(
    `円柱 半径${radius}cm 高さ${height}cm (π=3.14) 体積(cm³)`,
    withPi(radius ** 2 * height),
    { kind: 'cylinder', params: { radius, height } },
  )
}

function trapezoidPrismVolume(draw: Draw): Question {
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
}

function triangleHeight(draw: Draw): Question {
  const base = draw(3, 15)
  const height = 2 * draw(1, 6)
  const area = base * height / 2
  return question(
    `三角形 面積${area}cm² 底辺${base}cm 高さ(cm)`,
    height,
    { kind: 'triangle', params: { base, height: null, area } },
  )
}

function compositePrismVolume(draw: Draw): Question {
  const base = draw(3, 12)
  const firstHeight = 2 * draw(1, 6)
  const secondHeight = 2 * draw(1, 6)
  const prismHeight = draw(2, 10)
  return question(
    `底面は共通の底辺${base}cmをもつ2つの三角形。三角形の高さはそれぞれ${firstHeight}cmと${secondHeight}cm。柱の奥行きは${prismHeight}cm。角柱の体積(cm³)`,
    (base * firstHeight / 2 + base * secondHeight / 2) * prismHeight,
    { kind: 'compositePrism', params: { base, firstHeight, secondHeight, prismHeight } },
  )
}

function triangularPyramidVolume(draw: Draw): Question {
  const base = draw(3, 12)
  const height = 2 * draw(1, 6)
  const pyramidHeight = 3 * draw(1, 4)
  return question(
    `三角錐 底面の底辺${base}cm・高さ${height}cm 錐の高さ${pyramidHeight}cm 体積(cm³)`,
    base * height / 2 * pyramidHeight / 3,
    { kind: 'triangularPyramid', params: { base, height, pyramidHeight } },
  )
}

function cuboidNetVolume(draw: Draw): Question {
  const length = draw(2, 12)
  const width = draw(2, 9)
  const height = draw(2, 9)
  return question(
    `直方体の展開図 縦${length}cm 横${width}cm 高さ${height}cm 体積(cm³)`,
    length * width * height,
    { kind: 'cuboidNet', params: { length, width, height } },
  )
}

function cubeNetVolume(draw: Draw): Question {
  const side = draw(2, 12)
  return question(
    `立方体の展開図 一辺${side}cm 体積(cm³)`,
    side ** 3,
    { kind: 'cubeNet', params: { side } },
  )
}

function quadrilateralPyramidVolume(draw: Draw): Question {
  const length = draw(2, 12)
  const width = draw(2, 9)
  const pyramidHeight = 3 * draw(1, 4)
  return question(
    `四角錐 底面の縦${length}cm・横${width}cm 錐の高さ${pyramidHeight}cm 体積(cm³)`,
    length * width * pyramidHeight / 3,
    { kind: 'quadrilateralPyramid', params: { length, width, pyramidHeight } },
  )
}

function circleCircumference(draw: Draw): Question {
  const radius = draw(1, 10)
  return question(
    `円 半径${radius}cm (π=3.14) 円周(cm)`,
    withPi(2 * radius),
    { kind: 'circle', params: { radius } },
  )
}

function rotatedRectangleVolume(draw: Draw): Question {
  const height = draw(2, 12)
  const radius = draw(2, 10)
  return question(
    `長方形 縦${height}cm 横${radius}cm 縦の辺を軸に1回転 (π=3.14) 体積(cm³)`,
    withPi(radius ** 2 * height),
    { kind: 'rotatingRectangle', params: { height, radius } },
  )
}

function rotatedTriangleVolume(draw: Draw): Question {
  // A multiple of 3 keeps the cone volume expressible in hundredths.
  const height = 3 * draw(1, 4)
  const radius = draw(2, 10)
  return question(
    `直角三角形 高さ${height}cm 底辺${radius}cm 高さの辺を軸に1回転 (π=3.14) 体積(cm³)`,
    withPi(radius ** 2 * (height / 3)),
    { kind: 'rotatingRightTriangle', params: { height, radius } },
  )
}

function coneVolume(draw: Draw): Question {
  const radius = draw(2, 10)
  const height = 3 * draw(1, 4)
  return question(
    `円錐 半径${radius}cm 高さ${height}cm (π=3.14) 体積(cm³)`,
    withPi(radius ** 2 * (height / 3)),
    { kind: 'cone', params: { radius, height } },
  )
}

const triangleLevels = {
  1: [triangleArea],
  2: [triangleHeight],
  3: [triangularPrismVolume],
  4: [compositePrismVolume, triangularPyramidVolume],
}

const quadrilateralLevels = {
  1: [rectangleArea, squareArea],
  2: [parallelogramArea, trapezoidArea],
  3: [cuboidVolume, cubeVolume, trapezoidPrismVolume],
  4: [cuboidNetVolume, cubeNetVolume, quadrilateralPyramidVolume],
}

const circleLevels = {
  1: [circleArea],
  2: [circleCircumference],
  3: [cylinderVolume],
  4: [rotatedRectangleVolume, rotatedTriangleVolume, coneVolume],
}

const problems: Record<Exclude<GeometryMode, 'mix'>, Record<Level, readonly GeometryProblem[]>> = {
  triangle: { ...triangleLevels, 5: Object.values(triangleLevels).flat() },
  quadrilateral: { ...quadrilateralLevels, 5: Object.values(quadrilateralLevels).flat() },
  circle: { ...circleLevels, 5: Object.values(circleLevels).flat() },
}

export function createGeometryQuestionGenerator(
  level: Level, random: () => number = Math.random, mode: GeometryMode = 'mix',
): () => Question {
  const choices = mode === 'mix'
    ? Object.values(problems).flatMap((levels) => levels[level])
    : problems[mode][level]
  const draw: Draw = (min, max) => min + Math.floor(random() * (max - min + 1))
  return () => choices[draw(0, choices.length - 1)](draw)
}
