export type ReplayRecords = {
  totalKoCount: number
  bestKoCount: number
}

const storageKey = 'ke-sangame:replay-records'

function readCount(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0
}

export function readReplayRecords(): ReplayRecords {
  try {
    const saved: Partial<ReplayRecords> | null = JSON.parse(localStorage.getItem(storageKey) ?? 'null')
    return {
      totalKoCount: readCount(saved?.totalKoCount),
      bestKoCount: readCount(saved?.bestKoCount),
    }
  } catch {
    return { totalKoCount: 0, bestKoCount: 0 }
  }
}

export function saveHuntResult(koCount: number) {
  const previous = readReplayRecords()
  const records = {
    totalKoCount: previous.totalKoCount + koCount,
    bestKoCount: Math.max(previous.bestKoCount, koCount),
  }

  try {
    localStorage.setItem(storageKey, JSON.stringify(records))
  } catch {
    // ストレージへのアクセスが無効でも結果を表示する。
  }
}
