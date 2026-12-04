import type { PlayMode } from './gameMode'
import { defaultScoreAttackLevel } from './scoreAttack'

function personalBestKey({ domain = 'arithmetic', operation, level, duration, geometryMode = 'mix', algebraMode = 'mix', calculusMode = 'mix', scoreAttack }: PlayMode) {
  if (scoreAttack) {
    const key = `ke-sangame:personal-best:score-attack:${domain}`
    // The original Lv.3 records already use the unqualified key.
    return level === defaultScoreAttackLevel ? key : `${key}:${level}`
  }
  let category: string = domain === 'arithmetic' ? operation : domain
  // Keep the legacy category for MIX in each subdivided domain.
  if (domain === 'geometry' && geometryMode !== 'mix') category += `:${geometryMode}`
  if (domain === 'algebra' && algebraMode !== 'mix') category += `:${algebraMode}`
  if (domain === 'calculus' && calculusMode !== 'mix') category += `:${calculusMode}`
  return `ke-sangame:personal-best:${category}:${level}:${duration}`
}

function readPersonalBest(key: string, duration: PlayMode['duration']) {
  const saved = window.localStorage.getItem(key)
  const legacyScore = saved?.trim() ? Number(saved) : NaN
  if (Number.isSafeInteger(legacyScore)) return { score: legacyScore }
  if (!saved || duration === 'accuracy') return

  try {
    const record = JSON.parse(saved) as { score?: unknown; curve?: unknown } | null
    if (typeof record?.score !== 'number' || !Number.isSafeInteger(record.score)) return
    const { score, curve } = record
    const validCurve = Array.isArray(curve) && curve.length === duration + 1
      && curve.every((count, second) =>
        Number.isSafeInteger(count) && count >= (second === 0 ? 0 : curve[second - 1]),
      )
    return { score, curve: validCurve ? curve : undefined }
  } catch {
    // 読み取れない記録は次回のプレイで保存し直す。
  }
}

export function readPersonalBestCurve(mode: PlayMode): number[] | undefined {
  if (mode.duration === 'accuracy') return
  try {
    return readPersonalBest(personalBestKey(mode), mode.duration)?.curve
  } catch {
    // ストレージへのアクセスが無効でもプレイできるようにする。
  }
}

export function savePersonalBest(
  mode: PlayMode,
  score: number,
  curve?: number[],
): { best: number; isNewRecord: boolean; pointsToBest: number | null } {
  const key = personalBestKey(mode)
  let best = score

  try {
    const saved = readPersonalBest(key, mode.duration)
    if (saved) {
      best = saved.score
      if (score <= best) {
        if (score === best && curve && !saved.curve) {
          window.localStorage.setItem(key, JSON.stringify({ score, curve }))
        }
        return { best, isNewRecord: false, pointsToBest: best - score }
      }
    }

    window.localStorage.setItem(key, curve ? JSON.stringify({ score, curve }) : String(score))
    return { best: score, isNewRecord: true, pointsToBest: null }
  } catch {
    // 保存が無効な環境でも結果画面に進めるようにする。
    return { best, isNewRecord: false, pointsToBest: null }
  }
}
