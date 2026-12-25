import { scoreAttackRules } from './scoreAttack'

export const dailyMode = { ...scoreAttackRules, domain: 'arithmetic', level: 3 } as const

const key = (day: string) => 'ke-sangame:daily:' + day

function read(day: string) {
  const raw = localStorage.getItem(key(day))
  if (!raw) return
  try {
    const { score, streak } = JSON.parse(raw)
    if (Number.isSafeInteger(score) && Number.isSafeInteger(streak) && streak > 0) {
      return { score: Number(score), streak: Number(streak) }
    }
  } catch {
    // Ignore a damaged entry without losing other days.
  }
}

export function dailyStatus(day: string) {
  try {
    const today = read(day)
    const yesterday = new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10)
    return { score: today?.score, streak: today?.streak ?? read(yesterday)?.streak ?? 0 }
  } catch {
    return { score: undefined, streak: 0 }
  }
}

export function finishDaily(day: string, score: number) {
  const status = dailyStatus(day)
  if (status.score !== undefined) return { ...status, label: '練習' }
  const record = { score, streak: status.streak + 1 }
  try {
    localStorage.setItem(key(day), JSON.stringify(record))
    return { ...record, label: '記録しました' }
  } catch {
    return { ...status, label: '保存できませんでした' }
  }
}
