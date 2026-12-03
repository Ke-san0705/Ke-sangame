export type QuestionFigure =
  | { kind: 'rectangle'; params: { length: number; width: number } | { length: number; width: null; area: number } }
  | { kind: 'square'; params: { side: number } }
  | { kind: 'cube'; params: { side: number } }
  | { kind: 'triangle'; params: { base: number; height: number } | { base: number; height: null; area: number } }
  | { kind: 'parallelogram'; params: { base: number; height: number } }
  | { kind: 'trapezoid'; params: { top: number; bottom: number; height: number; prismHeight?: number } }
  | { kind: 'circle'; params: { radius: number } | { radius: null; area: number } }
  | { kind: 'cuboid'; params: { length: number; width: number; height: number } | { height: null; baseArea: number; volume: number } }
  | { kind: 'triangularPrism'; params: { base: number; height: number; prismHeight: number } | { base: number; height: number; prismHeight: null; volume: number } }
  | { kind: 'compositePrism'; params: { base: number; firstHeight: number; secondHeight: number; prismHeight: number } }
  | { kind: 'triangularPyramid'; params: { base: number; height: number; pyramidHeight: number } }
  | { kind: 'quadrilateralPyramid'; params: { length: number; width: number; pyramidHeight: number } }
  | { kind: 'cuboidNet'; params: { length: number; width: number; height: number } }
  | { kind: 'cubeNet'; params: { side: number } }
  | { kind: 'cylinder'; params: { radius: number; height: number } | { radius: number; height: null; volume: number } }
  | { kind: 'rotatingRectangle' | 'rotatingRightTriangle' | 'cone'; params: { radius: number; height: number } }

export type Question = {
  expression: string
  /** Exact decimal representation for display and answer checking. */
  answer: string
  figure?: QuestionFigure
}
