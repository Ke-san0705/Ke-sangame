import type { Question } from './question'
import { sectionGenerator } from './sectionQuestions'
import { emptyStudy, secondsPerQuestion, validStudy, type Study } from './study'
import { createQuestionGenerator, integerQuestion, type Question as ArithmeticQuestion } from './question-generator'
import { readLearning } from './learning'

export const stages = ['四則演算', '図形の面積', '角度と三角比', '文字式・方程式', '微分', '積分']
export const diagnosticTopics = [
  '繰り上がり・繰り下がり', '九九の逆算', '2桁×1桁', '分数・小数の変換', '割合の入口', '混合',
]
export const lessons = ['型を覚える', '速くする', '混ぜる']
export type Task = Question & { educationStage: number; section?: string; review?: boolean }
export type Attempt = { correct: boolean; ms: number }
export type Course = { study: Study; stage: number; steps: number[]; finished?: number[]; diagnosis: Attempt[] }
const key = 'ke-sangame:education:v1'

export function readCourse(): Course {
  try {
    const data: Course = JSON.parse(localStorage.getItem(key) ?? 'null')
    if (Number.isInteger(data?.stage) && stages[data.stage] && Array.isArray(data.steps)
      && data.steps.length === stages.length && data.steps.every(i => Number.isInteger(i) && i >= 0 && i <= 3)
      && Array.isArray(data.diagnosis) && [0, 12].includes(data.diagnosis.length)
      && data.diagnosis.every(a => typeof a.correct === 'boolean' && Number.isFinite(a.ms))) {
      return { ...data, study: validStudy(data.study) ? data.study : emptyStudy() }
    }
  } catch { /* Storage may be unavailable. */ }
  return { study: emptyStudy(), stage: 0, steps: stages.map(() => 0), diagnosis: [] }
}

export function saveCourse(course: Course) {
  try { localStorage.setItem(key, JSON.stringify(course)) } catch { /* Keep session progress. */ }
}


export function assess(attempts: Attempt[]) {
  const map = diagnosticTopics.map((_, i) => {
    const pair = attempts.slice(i * 2, i * 2 + 2)
    if (pair.some(a => !a.correct)) return '理解不足'
    return pair.reduce((sum, a) => sum + a.ms, 0) > secondsPerQuestion[i] * 1000 * pair.length ? '自動化不足' : '自動化済み'
  })
  const first = map.findIndex(status => status !== '自動化済み')
  return { map, recommended: first < 0 ? stages.length - 1 : first }
}

function draw(min: number, max: number) {
  return min + Math.floor(Math.random() * (max - min + 1))
}

export function questions(stage: number | null, step = 0, topic?: number): Task[] {
  const generate = createQuestionGenerator()
  function sample(kind: number, reverse: boolean): ArithmeticQuestion {
    switch (kind) {
      case 0: {
        const a = draw(2, 9)
        const b = draw(10 - a, 9)
        return reverse ? integerQuestion('subtraction', a + b, b) : integerQuestion('addition', a, b)
      }
      case 1: return generate(1, 'division')
      case 2: return integerQuestion('multiplication', draw(11, 99), draw(2, 9))
      case 3: {
        const d = [2, 4, 5, 10, 20, 25][draw(0, 5)]
        const n = draw(1, d - 1)
        const decimal = integerQuestion('division', n, d).answer
        return reverse
          ? { operation: 'multiplication', expression: `${decimal} = □/${d}`, answer: String(n) }
          : { operation: 'division', expression: `${n}/${d} = □`, answer: decimal }
      }
      default: {
        const base = draw(2, 20) * 10
        const percent = draw(1, 9) * 10
        return { ...integerQuestion('multiplication', base / 10, percent / 10),
          expression: `${base} の ${percent}%` }
      }
    }
  }

  const section = stage !== null && topic === undefined ? stages[stage] : undefined
  const lesson = section && stage !== null ? sectionGenerator(stage, step) : null
  const reviews = !section ? [] : readLearning().mistakes.filter((q): q is Task =>
    'section' in q && q.section === section)
  const result: Task[] = []
  const offset = draw(0, 4)
  for (let i = 0; i < (stage === null ? 12 : 20); i++) {
    if (i % 7 === 6 && reviews.length) {
      result.push({ ...reviews.shift()!, review: true })
      continue
    }
    const target = topic ?? stage ?? Math.floor(i / 2)
    const mixed = target === 5 || (step === 2 && i % 3 === 2)
    const kind = mixed ? (offset + i) % 5 : target
    const reverse = stage === null || step !== 0 ? i % 2 === 1 : i >= 10
    const next = () => lesson ? lesson(i) : sample(kind, reverse)
    let q = next()
    for (let retry = 0; retry < 8 && result.slice(-5).some(r => r.expression === q.expression); retry++) {
      q = next()
    }
    result.push({ ...q, section, educationStage: target })
  }
  return result
}

// v1 saved only the number of consecutive lessons completed per stage.
export function finishedLessons(course: Course) {
  if (Array.isArray(course.finished)) return course.finished
  return course.steps.flatMap((count, i) => lessons.slice(0, count).map((_, j) => i * lessons.length + j))
}
