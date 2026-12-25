import type { Question } from './question'
import type { Operation, QuestionMode } from './question-generator'
import type { DojoDomain } from './dojoQuestions'

export const subjects = {
  addition: '足し算', subtraction: '引き算', multiplication: '掛け算', division: '割り算',
  mix: 'ミックス', geometry: '図形', algebra: '文字式', calculus: '微積分', setsuna: '刹那',
} as const
type Subject = keyof typeof subjects
type Stats = { operation: Subject; correct: number; misses: number; correctMs: number }
export type Play = {
  operation: Subject
  level: number
  at: number
  elapsedMs: number
  correct: number
  misses: number
  breakdown: Stats[]
}
type Records = { plays: Play[]; mistakes: Question[] }
const key = 'ke-sangame:learning:v1'

function validCount(value: number) {
  return Number.isSafeInteger(value) && value >= 0
}

function validStats(row: Stats) {
  return row && Object.hasOwn(subjects, row.operation) && validCount(row.correct)
    && validCount(row.misses) && Number.isFinite(row.correctMs) && row.correctMs >= 0
}

export function readLearning(): Records {
  try {
    const data: Records = JSON.parse(localStorage.getItem(key) ?? '{}')
    return {
      plays: (data.plays ?? []).filter(p => p && Object.hasOwn(subjects, p.operation)
        && validCount(p.level) && validCount(p.at) && validCount(p.correct) && validCount(p.misses)
        && Number.isFinite(p.elapsedMs) && Array.isArray(p.breakdown) && p.breakdown.every(validStats)),
      mistakes: (data.mistakes ?? []).filter(q => q && typeof q.expression === 'string'
        && typeof q.answer === 'string' && (!q.figure || (typeof q.figure.kind === 'string'
          && q.figure.params && Object.values(q.figure.params).every(v => v === null || Number.isFinite(v))))),
    }
  } catch {
    return { plays: [], mistakes: [] }
  }
}

function writeLearning(data: Records) {
  try {
    localStorage.setItem(key, JSON.stringify(data))
    return true
  } catch {
    return false
  }
}

function questionKey({ expression, answer, figure }: Question) {
  return JSON.stringify([expression, answer, figure])
}

export function resolveMistake(question: Question) {
  const data = readLearning()
  data.mistakes = data.mistakes.filter(q => questionKey(q) !== questionKey(question))
  return writeLearning(data)
}

function statsFor(rows: Stats[], operation: Subject) {
  const existing = rows.find(row => row.operation === operation)
  if (existing) return existing
  const row = { operation, correct: 0, misses: 0, correctMs: 0 }
  rows.push(row)
  return row
}

// Keep answers in memory until the run completes. Never retain typed input.
export class LearningRun {
  private rows: Stats[] = []
  private mistakes = new Map<string, Question>()

  record(question: Question & { operation?: Operation }, subject: Subject, correctMs: number | null) {
    const row = statsFor(this.rows, question.operation ?? subject)
    if (correctMs !== null) {
      row.correct++
      row.correctMs += correctMs
    } else {
      row.misses++
      this.mistakes.set(questionKey(question), question)
    }
  }

  save(operation: Subject, level: number, elapsedMs: number) {
    const data = readLearning()
    const play = {
      operation, level, at: Date.now(), elapsedMs: Math.max(0, elapsedMs),
      correct: this.rows.reduce((sum, row) => sum + row.correct, 0),
      misses: this.rows.reduce((sum, row) => sum + row.misses, 0),
      breakdown: this.rows,
    }
    for (const q of data.mistakes) {
      if (!this.mistakes.has(questionKey(q))) this.mistakes.set(questionKey(q), q)
    }
    return writeLearning({
      plays: [play, ...data.plays].slice(0, 500),
      mistakes: [...this.mistakes.values()].slice(0, 100),
    })
  }
}

export function subjectFor(domain: DojoDomain, mode: QuestionMode) {
  return domain === 'arithmetic' ? mode : domain
}

export function mastery(plays: Play[]) {
  const totals: Stats[] = []
  const seen = new Map<Subject, number>()
  for (const play of plays) {
    for (const row of play.breakdown) {
      const count = seen.get(row.operation) ?? 0
      if (count >= 10) continue
      seen.set(row.operation, count + 1)
      const total = statsFor(totals, row.operation)
      total.correct += row.correct
      total.misses += row.misses
      total.correctMs += row.correctMs
    }
  }
  return totals
}
