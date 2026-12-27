import type { Attempt } from './education'

// 繰り上がり・繰り下がり、九九の逆算、2桁×1桁、分数・小数、割合、混合
export const secondsPerQuestion = [4, 4, 8, 10, 9, 8]
export const goals = [5, 10, 15]
type Day = { date: string; ms: number; count: number; xp: number; achieved: boolean }
export type Study = {
  goal: number
  exam: string
  focus: number
  mastered: number[]
  days: Day[]
}

export function emptyStudy(): Study {
  return { goal: 5, exam: '', focus: 0, mastered: [], days: [] }
}

const validStage = (i: number) => Number.isInteger(i) && !!secondsPerQuestion[i]
const validDate = (s: string) => /^\d{4}-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s))
export function validStudy(s?: Study): s is Study {
  return !!s && goals.includes(s.goal) && validStage(s.focus) && (s.exam === '' || validDate(s.exam))
    && Array.isArray(s.mastered) && s.mastered.every(validStage)
    && Array.isArray(s.days) && s.days.every(d => d && validDate(d.date)
      && [d.ms, d.count, d.xp].every(n => Number.isSafeInteger(n) && n >= 0)
      && typeof d.achieved === 'boolean')
}

export function localDay(now: Date) {
  return [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(n => String(n).padStart(2, '0')).join('-')
}

// Compare local calendar labels at UTC midnight so DST changes don't affect the count.
export function daysUntil(today: string, date: string) {
  return (Date.parse(date) - Date.parse(today)) / 86400000
}

function updateDay(study: Study, date: string, ms = 0, xp = 0): Study {
  const day = study.days.find(d => d.date === date)
  if (!day && !xp) return study
  const total = (day?.ms ?? 0) + ms
  const updated = {
    date, ms: total, count: (day?.count ?? 0) + Number(xp > 0), xp: (day?.xp ?? 0) + xp,
    achieved: !!day?.achieved || total >= study.goal * 60000,
  }
  return { ...study, days: [updated, ...study.days.filter(d => d.date !== date)] }
}

export function changeGoal(study: Study, goal: number, date: string) {
  return updateDay({ ...study, goal }, date)
}

export function complete(study: Study, stage: number, answers: Attempt[], date: string) {
  const ms = answers.reduce((sum, a) => sum + a.ms, 0)
  const bonus = !study.mastered.includes(stage)
    && answers.filter(a => a.correct).length >= answers.length * 0.9
    && ms <= secondsPerQuestion[stage] * 1000 * answers.length
  const xp = bonus ? 30 : 10
  const next = updateDay(study, date, ms, xp)
  if (bonus) next.mastered = [...study.mastered, stage]
  return { study: next, xp, bonus }
}

export function summary(study: Study, date: string) {
  const today = study.days.find(d => d.date === date)
  const achieved = !!today?.achieved
  const offsets = new Set(study.days.filter(d => d.achieved).map(d => daysUntil(d.date, date)))
  let streak = 0
  while (offsets.has(streak + Number(!achieved))) streak++
  const ms = today?.ms ?? 0
  const average = today && ms ? ms / today.count : 120000
  return { streak, achieved, ms, xp: study.days.reduce((sum, d) => sum + d.xp, 0),
    remaining: Math.max(0, Math.ceil((study.goal * 60000 - ms) / average)) }
}
