import type { AlgebraMode } from './algebra-questions'
import type { CalculusMode } from './calculus-questions'
import type { GameMode, PlayMode } from './gameMode'
import type { GeometryMode } from './geometry-questions'

type Ranges = readonly [string, string, string, string, string]

const arithmetic = {
  add: ['1桁＋1桁', '2桁＋2桁', '100〜999＋100〜999', '1000〜2000＋1000〜2000', '4桁＋4桁'],
  subtract: ['18以下の数 − 1桁（答えは0〜9）', '2桁−2桁（答えは0以上）', '100〜999−100〜999', '1000〜2000−1000〜2000', '4桁−4桁'],
  multiply: ['九九', '2桁×1桁、または2桁×（11・10の倍数）', '2桁×2桁まで', '3桁×2桁まで', '3桁×3桁まで'],
  divide: ['九九の逆', '2〜3桁÷1桁', '4桁÷2桁まで', '4桁÷2桁まで', '4桁÷3桁まで'],
} satisfies Record<Exclude<GameMode['operation'], 'mix'>, Ranges>

const geometry = {
  triangle: ['三角形の面積', '三角形の高さ', '三角柱の体積', '底面が2つの三角形からなる角柱・三角錐の体積', 'Lv.1〜4のすべて'],
  quadrilateral: ['長方形・正方形の面積', '平行四辺形・台形の面積', '直方体・立方体・台形柱の体積', '直方体・立方体の展開図から体積、四角錐の体積', 'Lv.1〜4のすべて'],
  circle: ['円の面積（半径1〜10 cm）', '円周（半径1〜10 cm）', '円柱の体積', '長方形・直角三角形の回転でできる立体の体積、円錐の体積', 'Lv.1〜4のすべて'],
} satisfies Record<Exclude<GeometryMode, 'mix'>, Ranges>

const algebra = {
  linear: ['足し引きの1次方程式', '係数や定数項のある1次方程式', '両辺に文字がある1次方程式', '両辺に文字があり、解が負の1次方程式', 'Lv.1〜4の1次方程式から出題'],
  quadratic: ['正の整数解を持つ2次方程式', '正と負の整数解を持つ2次方程式', '小数の解を持つ2次方程式', '最高次の係数が1以外で、正と負の整数解を持つ2次方程式', 'Lv.1〜4の2次方程式から出題'],
  system: ['小さな係数の連立方程式', '係数が1〜4の連立方程式', '係数が5〜12の連立方程式', '負の解を含む連立方程式', 'Lv.1〜4の連立方程式から出題'],
} satisfies Record<Exclude<AlgebraMode, 'mix'>, Ranges>

const calculus = {
  derivative: ['単項式の微分', '2次多項式の微分', '接線の傾き', '位置の式から速度・加速度を求める', '接線の傾き、速度、2階微分'],
  integral: ['単項式の定積分', '2次多項式の定積分', '曲線とx軸で囲まれた面積', '放物線と直線で囲まれた面積', '曲線で囲まれた面積、速度から移動距離を求める'],
} satisfies Record<Exclude<CalculusMode, 'mix'>, Ranges>

export function dojoQuestionRange(mode: PlayMode): string {
  const index = mode.level - 1
  switch (mode.domain) {
    case 'geometry': {
      const genre = mode.geometryMode ?? 'mix'
      if (genre !== 'mix') return geometry[genre][index]
      if (mode.level === 5) return '三角形・四角形・円のLv.1〜4のすべて'
      return Object.values(geometry).map((range) => range[index]).join('、')
    }
    case 'algebra': {
      const genre = mode.algebraMode ?? 'mix'
      return genre === 'mix'
        ? Object.values(algebra).map((range) => range[index]).join('、')
        : algebra[genre][index]
    }
    case 'calculus': {
      const genre = mode.calculusMode ?? 'mix'
      return genre === 'mix'
        ? Object.values(calculus).map((range) => range[index]).join('、')
        : calculus[genre][index]
    }
  }
  const { operation, level } = mode
  const ranges = operation === 'mix'
    ? Object.values(arithmetic).map((range) => range[index])
    : [arithmetic[operation][index]]
  const extras = []
  if (level >= 4 && operation !== 'divide') extras.push('小数も出題')
  if (level === 5) extras.push('負の数も出題')
  if (level >= 4 && operation === 'mix') extras.push('括弧付きの足し算・引き算も出題')
  if (operation === 'mix' || operation === 'divide') extras.push('割り算は割り切れる問題')
  return [ranges.join('、'), ...extras].join('。') + '。'
}
