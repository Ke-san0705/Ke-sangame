import { expect, test } from 'vitest'
import { dailyProgress, nextLesson } from './curriculum'
import type { Play } from './learning'

function play(operation: Play['operation'], level: number, correct: number, misses = 0, ms = 500): Play {
  return {
    operation, level, correct, misses, at: new Date(2026, 0, 1, 0, 1).getTime(),
    elapsedMs: correct * ms, breakdown: [{ operation, correct, misses, correctMs: correct * ms }],
  }
}

test('初回は足し算、以降は正答率が低く同率なら時間がかかる演算を選ぶ', () => {
  expect(nextLesson([])).toEqual({ grade: '小学低学年', subject: '足し算', level: 1 })
  const plays = [play('addition', 3, 1, 0, 5000), play('division', 2, 1, 1, 900), play('geometry', 3, 1, 1)]
  expect(nextLesson(plays)).toEqual({ grade: '小学中学年', subject: '割り算', level: 2 })
  expect(nextLesson([{ ...plays[1], operation: 'setsuna' }]).level).toBe(1)
})

test('十分な正解で次の段階へ進み、最高レベルを超えない', () => {
  expect(nextLesson([play('geometry', 2, 9)])).toMatchObject({ grade: '小学高学年', level: 2 })
  expect(nextLesson([play('geometry', 3, 1), play('geometry', 2, 20)]).level).toBe(3)
  expect(nextLesson([play('geometry', 3, 10, 1)])).toMatchObject({ grade: '中学', level: 4 })
  expect(nextLesson([play('calculus', 5, 12)])).toMatchObject({ grade: '高校', level: 5 })
})

test('端末の日付で合算し、年越し・未解答・空白日を区別する', () => {
  const yesterday = new Date(2025, 11, 31, 23, 59).getTime()
  const plays = [play('addition', 1, 60), play('geometry', 1, 40),
    { ...play('division', 1, 0, 1), at: yesterday },
    { ...play('division', 1, 0), at: new Date(2025, 11, 30).getTime() }]
  expect(dailyProgress(plays, new Date(2026, 0, 1, 1))).toEqual({ correct: 100, streak: 2 })
  expect(dailyProgress(plays, new Date(2026, 0, 2))).toEqual({ correct: 0, streak: 2 })
  expect(dailyProgress(plays, new Date(2026, 0, 3))).toEqual({ correct: 0, streak: 0 })
})
