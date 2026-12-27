import { expect, test } from 'vitest'
import { readCourse, stages } from './education'
import { changeGoal, complete, emptyStudy, secondsPerQuestion, summary } from './study'

const today = '2026-12-31'
const attempts = (ms: number, correct = 18) => Array.from({ length: 20 }, (_, i) => ({ correct: i < correct, ms }))

test('正答率・平均時間の境界を含み、初回のみボーナス', () => {
  expect(secondsPerQuestion).toHaveLength(stages.length)
  for (const [i, seconds] of secondsPerQuestion.entries()) {
    const ms = seconds * 1000
    expect(complete(emptyStudy(), i, attempts(ms + 1), today).bonus).toBe(false)
    expect(complete(emptyStudy(), i, attempts(ms, 17), today).bonus).toBe(false)
    const answers = attempts(ms)
    answers[0].ms++
    answers[1].ms--
    const first = complete(emptyStudy(), i, answers, today)
    expect(first.study.mastered).toEqual([i])
    const retry = complete(first.study, i, answers, today)
    expect(retry.xp).toBe(10)
    expect(summary(retry.study, today).xp).toBe(40)
  }
})

test('目標達成を確定し、翌日は維持、空白日でリセット', () => {
  const first = complete(emptyStudy(), 0, attempts(7500), today).study
  expect(summary(first, today)).toMatchObject({ streak: 0, remaining: 1 })
  const second = complete(first, 0, attempts(7500), today).study
  expect(summary(second, today)).toMatchObject({ streak: 1, achieved: true })
  expect(summary(changeGoal(second, 10, today), today).streak).toBe(1)
  expect(summary(second, '2027-01-01')).toMatchObject({ streak: 1, achieved: false, ms: 0 })
  expect(summary(second, '2027-01-02').streak).toBe(0)
  const next = complete(second, 0, attempts(15000), '2027-01-01').study
  expect(summary(next, '2027-01-01').streak).toBe(2)
})

test('旧形式でも進捗を保持', () => {
  const old = { stage: 1, steps: [3, 1, 0, 0, 0, 0], diagnosis: [] }
  localStorage.setItem('ke-sangame:education:v1', JSON.stringify(old))
  expect(readCourse()).toEqual({ ...old, study: emptyStudy() })
  localStorage.clear()
})
