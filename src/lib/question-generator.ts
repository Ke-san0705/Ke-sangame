import type { Question as BaseQuestion } from './question'

export type Level = 1 | 2 | 3 | 4 | 5

type Random = () => number
type Range = readonly [min: number, max: number]
type Ranges = readonly [left: Range, right: Range]
type Operands = readonly [left: bigint, right: bigint]
type Expression = { text: string; value: bigint; key: string }

const HISTORY_SIZE = 5
// Operands have at most one decimal place. Their products need two.
const SCALE = 100n

function draw(random: Random, [min, max]: Range) {
  return min + Math.floor(random() * (max - min + 1))
}

function samplePair(random: Random, [left, right]: Ranges): Operands {
  return [BigInt(draw(random, left)) * SCALE, BigInt(draw(random, right)) * SCALE]
}

function sampleDivision(random: Random, [[min, max], divisorRange]: Ranges, level: Level): Operands {
  if (level === 5) {
    // Pick the quotient's digit count before choosing a compatible divisor.
    const quotient = draw(random, random() < 0.5 ? [10, 99] : [100, 999])
    const minDivisor = Math.max(divisorRange[0], Math.ceil(min / quotient))
    const maxDivisor = Math.min(divisorRange[1], Math.floor(max / quotient))
    const divisor = draw(random, [minDivisor, maxDivisor])
    return [BigInt(divisor * quotient) * SCALE, BigInt(divisor) * SCALE]
  }

  const divisor = draw(random, divisorRange)
  const quotientLimit = level === 1 ? 9 : level === 3 ? 999 : max
  const minQuotient = level === 3 ? 10 : Math.ceil(min / divisor)
  const maxQuotient = Math.min(quotientLimit, Math.floor(max / divisor))
  const quotient = draw(random, [minQuotient, maxQuotient])
  return [BigInt(divisor * quotient) * SCALE, BigInt(divisor) * SCALE]
}

type OperationDefinition = {
  symbol: string
  commutative: boolean
  decimalsFrom?: Level
  ranges: Record<Level, Ranges>
  sample: (random: Random, ranges: Ranges, level: Level) => Operands
  calculate: (left: bigint, right: bigint) => bigint
}

const easyFactors = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 20, 30, 40, 50, 60, 70, 80, 90]

const definitions = {
  addition: {
    symbol: '+',
    commutative: true,
    decimalsFrom: 4,
    ranges: {
      1: [[1, 9], [1, 9]],
      2: [[10, 99], [10, 99]],
      3: [[100, 999], [100, 999]],
      4: [[1000, 2000], [1000, 2000]],
      5: [[1000, 9999], [1000, 9999]],
    },
    sample: samplePair,
    calculate: (left, right) => left + right,
  },
  subtraction: {
    symbol: '−',
    commutative: false,
    decimalsFrom: 4,
    ranges: {
      1: [[2, 18], [1, 9]],
      2: [[10, 99], [10, 99]],
      3: [[100, 999], [100, 999]],
      4: [[1000, 2000], [1000, 2000]],
      5: [[1000, 9999], [1000, 9999]],
    },
    sample: (random, [leftRange, rightRange], level) => {
      const left = draw(random, leftRange)
      // Keep the Lv.1 difference within 0–9 for every sampled sum.
      const rightMin = level === 1 ? Math.max(rightRange[0], left - 9) : rightRange[0]
      const rightMax = level <= 2 ? Math.min(rightRange[1], left) : rightRange[1]
      return [BigInt(left) * SCALE, BigInt(draw(random, [rightMin, rightMax])) * SCALE]
    },
    calculate: (left, right) => left - right,
  },
  multiplication: {
    symbol: '×',
    commutative: true,
    decimalsFrom: 4,
    ranges: {
      1: [[1, 9], [1, 9]],
      2: [[10, 99], [1, 99]],
      3: [[1, 99], [1, 99]],
      4: [[1, 999], [1, 99]],
      5: [[1, 999], [1, 999]],
    },
    sample: (random, ranges, level) => {
      if (level !== 2) return samplePair(random, ranges)
      const left = draw(random, ranges[0])
      const right = easyFactors[draw(random, [0, easyFactors.length - 1])]
      return [BigInt(left) * SCALE, BigInt(right) * SCALE]
    },
    calculate: (left, right) => (left * right) / SCALE,
  },
  division: {
    symbol: '÷',
    commutative: false,
    ranges: {
      1: [[1, 81], [2, 9]],
      2: [[10, 999], [2, 9]],
      3: [[1, 9999], [2, 99]],
      4: [[1, 9999], [2, 99]],
      5: [[1000, 9999], [10, 999]],
    },
    sample: sampleDivision,
    calculate: (left, right) => (left * SCALE) / right,
  },
} satisfies Record<string, OperationDefinition>

export type Operation = keyof typeof definitions
export type QuestionMode = Operation | 'mix'

export type Question = BaseQuestion & { operation: Operation }

const operations = Object.keys(definitions) as Operation[]

function format(value: bigint) {
  const sign = value < 0n ? '-' : ''
  const magnitude = value < 0n ? -value : value
  const whole = magnitude / SCALE
  const fraction = String(magnitude % SCALE).padStart(2, '0').replace(/0+$/, '')
  return fraction ? `${sign}${whole}.${fraction}` : `${sign}${whole}`
}

function literal(value: bigint): Expression {
  const text = value < 0n ? `(−${format(-value)})` : format(value)
  return { value, text, key: String(value) }
}

function combine(
  operation: Operation,
  left: Expression,
  right: Expression,
): Expression {
  const { calculate, commutative, symbol } = definitions[operation]
  const keys = [left.key, right.key]
  if (commutative) keys.sort()
  return {
    text: `${left.text} ${symbol} ${right.text}`,
    value: calculate(left.value, right.value),
    key: `${symbol}(${keys.join(',')})`,
  }
}

function signed(random: Random, value: bigint) {
  return random() < 0.3 ? -value : value
}

function decimalOperand(random: Random, [min, max]: Range) {
  // Each whole-number step has nine non-integer tenths below the upper bound.
  const index = draw(random, [0, (max - min) * 9 - 1])
  return BigInt((min + Math.floor(index / 9)) * 10 + (index % 9) + 1) * 10n
}

function sampleExpression(operation: Operation, level: Level, random: Random, plain: boolean, decimalRanges?: Ranges) {
  const definition: OperationDefinition = definitions[operation]
  const ranges = definition.ranges[level]
  const decimal = !plain && definition.decimalsFrom !== undefined
    && level >= definition.decimalsFrom
    && random() < 0.25

  const [leftRange, rightRange] = decimalRanges ?? ranges
  let [left, right] = decimal
    ? [decimalOperand(random, leftRange), decimalOperand(random, rightRange)]
    : definition.sample(random, ranges, level)

  if (!plain && level === 5) {
    left = signed(random, left)
    right = signed(random, right)
  }

  return combine(operation, literal(left), literal(right))
}

// Grouped MIX questions retain their original operand ranges.
const level4GroupedRanges: Record<'addition' | 'subtraction', Ranges> = {
  addition: [[1, 99], [1, 9]],
  subtraction: [[10, 99], [1, 9]],
}

const groupedOuterRange: Range = [1000, 9999]
const groupedDecimalRanges: Ranges = [[0, 100], [0, 100]]

function sampleGroupedExpression(operation: Operation, level: Level, random: Random, plain: boolean) {
  const innerOperation = random() < 0.5 ? 'addition' : 'subtraction'
  let inner: Expression
  if (level === 4) {
    const [left, right] = samplePair(random, level4GroupedRanges[innerOperation])
    inner = combine(innerOperation, literal(left), literal(right))
  } else {
    inner = sampleExpression(innerOperation, level, random, plain, groupedDecimalRanges)
  }
  const outerValue = BigInt(draw(random, groupedOuterRange)) * SCALE
  const left = literal(level === 5 && !plain ? signed(random, outerValue) : outerValue)
  return combine(operation, left, { ...inner, text: `(${inner.text})` })
}

/** Create a generator for one play session. The random source returns values in [0, 1). */
export function createQuestionGenerator(random: Random = Math.random) {
  const recent: string[] = []
  const recentMixOperations = new Set<Operation>()
  let mixAdditiveQuestions = 0

  return (level: Level, mode: QuestionMode): Question => {
    let operation: Operation
    if (mode === 'mix') {
      // Give unused operations priority until each has appeared once in this round.
      const available = operations.filter((candidate) => !recentMixOperations.has(candidate))
      operation = available[draw(random, [0, available.length - 1])]
      recentMixOperations.add(operation)
      if (recentMixOperations.size === operations.length) recentMixOperations.clear()
    } else {
      operation = mode
    }

    // Group every third mix addition or subtraction (about one sixth of all mix questions).
    const grouped = mode === 'mix' && level >= 4
      && (operation === 'addition' || operation === 'subtraction')
      && ++mixAdditiveQuestions % 3 === 0
    const sample = grouped ? sampleGroupedExpression : sampleExpression

    let expression = sample(operation, level, random, false)
    for (let attempt = 0; recent.includes(expression.key); attempt++) {
      // After random retries, sample distinct points across the base ranges.
      // Each operation has at least six distinct base questions at these points.
      expression = attempt < 8
        ? sample(operation, level, random, false)
        : sample(operation, level, () => (attempt - 8 + 0.5) / (HISTORY_SIZE + 1), true)
    }

    recent.push(expression.key)
    if (recent.length > HISTORY_SIZE) recent.shift()
    return { operation, expression: expression.text, answer: format(expression.value) }
  }
}

function normalizeDecimal(text: string) {
  const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text.trim())
  if (!match || !(match[2] || match[3])) return null

  const whole = match[2].replace(/^0+/, '') || '0'
  const fraction = (match[3] ?? '').replace(/0+$/, '')
  const sign = match[1] === '-' && (whole !== '0' || fraction) ? '-' : ''
  return fraction ? `${sign}${whole}.${fraction}` : `${sign}${whole}`
}

export function isCorrectAnswer(question: Pick<BaseQuestion, 'answer'>, input: string) {
  const answer = normalizeDecimal(question.answer)
  return answer !== null && normalizeDecimal(input) === answer
}

// 教育パスで桁や繰り上がりを指定した整数の式にも同じ演算・表示を使う。
export function integerQuestion(operation: Operation, left: number, right: number): Question {
  const result = combine(operation, literal(BigInt(left) * SCALE), literal(BigInt(right) * SCALE))
  return { operation, expression: result.text, answer: format(result.value) }
}
