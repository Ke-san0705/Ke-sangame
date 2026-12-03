import type { GeometryMode } from './geometry-questions'
import type { AlgebraMode } from './algebra-questions'
import type { CalculusMode } from './calculus-questions'

export const geometryOptions = [
  ['triangle', '三角形'],
  ['quadrilateral', '四角形'],
  ['circle', '円'],
  ['mix', 'MIX'],
] as const satisfies readonly (readonly [GeometryMode, string])[]

export const algebraOptions = [
  ['linear', '1次方程式'],
  ['quadratic', '2次方程式'],
  ['system', '連立方程式'],
  ['mix', 'MIX'],
] as const satisfies readonly (readonly [AlgebraMode, string])[]
export const calculusOptions = [
  ['derivative', '微分のみ'],
  ['integral', '積分のみ'],
  ['mix', 'MIX'],
] as const satisfies readonly (readonly [CalculusMode, string])[]
