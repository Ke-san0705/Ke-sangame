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

test('刹那・ミックスだけなら四則の内訳があっても初回と同じ提案にする', () => {
  const mixed = { ...play('division', 4, 12), operation: 'mix' as const }
  const duel = { ...play('subtraction', 3, 0, 2), operation: 'setsuna' as const }
  for (const plays of [[mixed], [duel], [mixed, duel], [play('mix', 2, 3), play('setsuna', 1, 1)]]) {
    expect(nextLesson(plays)).toEqual({ grade: '小学低学年', subject: '足し算', level: 1 })
  }
})

test('刹那とミックスが最弱でも対象演算のうち正答率が低いものを選ぶ', () => {
  const plays = [play('setsuna', 1, 0, 3), play('mix', 4, 0, 2),
    play('addition', 2, 8, 1), play('algebra', 3, 1, 2)]
  expect(nextLesson(plays)).toEqual({ grade: '中学', subject: '文字式', level: 3 })
})

test('複数レベルでは直近の対象プレイを基準に昇級する', () => {
  const latest = { ...play('division', 2, 10), at: 2000 }
  const older = { ...play('division', 5, 1), at: 1000 }
  const mixed = { ...play('division', 4, 1), operation: 'mix' as const, at: 3000 }
  expect(nextLesson([mixed, latest, older])).toEqual({ grade: '小学中学年', subject: '割り算', level: 3 })
})
