import { mastery, subjects, type Play } from './learning'

export const dailyGoal = 100

const arithmetic = ['addition', 'subtraction', 'multiplication', 'division'] as const
type Course = readonly [readonly Play['operation'][], number, number]

export const curriculum: { grade: string; courses: Course[] }[] = [
  { grade: '小学低学年', courses: [[['addition', 'subtraction'], 1, 2], [['multiplication'], 1, 1]] },
  { grade: '小学中学年', courses: [[['addition', 'subtraction'], 3, 3], [['multiplication'], 2, 3], [['division'], 1, 3]] },
  { grade: '小学高学年', courses: [[arithmetic, 4, 4], [['geometry'], 1, 3]] },
  { grade: '中学', courses: [[arithmetic, 5, 5], [['geometry'], 4, 5], [['algebra'], 1, 5]] },
  { grade: '高校', courses: [[['calculus'], 1, 5]] },
]

export function courseLabel([operations, min, max]: Course) {
  const name = operations === arithmetic ? '四則' : operations.map(op => subjects[op]).join('・')
  return name + ' Lv.' + min + (min === max ? '' : '〜' + max)
}

const lessonOperations = new Set(curriculum.flatMap(stage =>
  stage.courses.flatMap(([operations]) => operations)))

export function nextLesson(plays: Play[]) {
  // 刹那・ミックスは内訳に四則が含まれるため、集計前にプレイ単位で除外する。
  const eligible = plays.filter(play => lessonOperations.has(play.operation))
  const rows = mastery(eligible)
  const accuracy = (row: typeof rows[number]) => row.correct / (row.correct + row.misses)
  const average = (row: typeof rows[number]) => row.correctMs / (row.correct || 1)
  const [weakest] = rows.filter(row => lessonOperations.has(row.operation) && row.correct + row.misses > 0)
    .sort((a, b) => accuracy(a) - accuracy(b) || average(b) - average(a))
  const operation = weakest?.operation ?? 'addition'
  // LearningRun.save は [play, ...data.plays] で新しい順に保存するため、最初の一致が直近。
  const last = eligible.find(play => play.breakdown.some(row => row.operation === operation))
  const current = mastery(eligible.filter(play => play.level === last?.level))
    .find(row => row.operation === operation)
  const advance = current && current.correct >= 10 && accuracy(current) >= 0.9
  const level = Math.max(1, Math.min(5, (last?.level ?? 1) + (advance ? 1 : 0)))
  const stage = curriculum.find(({ courses }) => courses.some(([ops, min, max]) =>
    ops.includes(operation) && min <= level && level <= max))
  return { grade: stage?.grade, subject: subjects[operation], level }
}

export function dailyProgress(plays: Play[], now = new Date()) {
  const days = new Map<string, number>()
  for (const play of plays) {
    if (!play.correct && !play.misses) continue
    const day = new Date(play.at).toDateString()
    days.set(day, (days.get(day) ?? 0) + play.correct)
  }
  const cursor = new Date(now)
  const today = days.get(cursor.toDateString())
  // 今日の初回プレイまでは昨日までの連続日数を表示する。
  if (today === undefined) cursor.setDate(cursor.getDate() - 1)
  let streak = 0
  while (days.has(cursor.toDateString())) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return { correct: today ?? 0, streak }
}
