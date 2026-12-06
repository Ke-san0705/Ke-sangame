import type { DojoDomain } from './dojoQuestions'
import type { Level } from './question-generator'
import { defaultScoreAttackLevel, getScoreAttackDay } from './scoreAttack'

export type PlayRankingMode = 'smash' | 'setsuna'
export type RankingMode = PlayRankingMode | 'scoreAttack'

export type SmashChargeStep = { elapsedMs: number; combo: number; critical: boolean }
export type SmashRankingStats = {
  elapsedMs: number
  durationSeconds: number
  level: Level
  correctCount: number
  missCount: number
  maxCombo: number
  criticalCount: number
  calculationScore: number
  lowPower: boolean
  chargeSteps: readonly SmashChargeStep[]
}
export type SetsunaRankingStats = { elapsedMs: number; winReactionMs: readonly number[] }

export type PlayRankingResult =
  | { mode: 'smash'; score: number; stats: SmashRankingStats }
  | { mode: 'setsuna'; score: number; stats: SetsunaRankingStats }

export type ScoreAttackCategory = { day: string; domain: DojoDomain; level: Level }

export type RankingEntry = { id: number; nickname: string; score: number }

export class RankingError extends Error {}

class ScoreAttackLevelUnavailable extends RankingError {}

const deviceKey = 'ke-sangame:ranking-device'
// Keep this list in sync with the seed values in ranking_blocked_words.
const blockedWords = ['死ね', 'しね', '殺す', 'ころす', 'バカ', 'ばか', 'fuck', 'shit']

const nicknameControlCharacters = /[\p{Cc}\p{Bidi_Control}\p{Zl}\p{Zp}]/u

export function nicknameControlError(nickname: string): string | null {
  return nicknameControlCharacters.test(nickname)
    ? '改行、制御文字、文字の向きを変える特殊な文字は使用できません。'
    : null
}

export function nicknameError(nickname: string): string | null {
  const controlError = nicknameControlError(nickname)
  if (controlError) return controlError

  const name = nickname.trim()
  const length = [...name].length
  if (length < 1 || length > 10) return 'ニックネームは1〜10文字で入力してください。'
  const normalized = name.normalize('NFKC').toLowerCase()
  if (blockedWords.some((word) => normalized.includes(word))) {
    return '使用できない文字や言葉が含まれています。'
  }
  return null
}

function rankingConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  return url && key ? { url, key } : null
}

export function rankingConfigured(): boolean {
  return rankingConfig() !== null
}

async function rankingRpc(
  name: 'submit_play_ranking' | 'get_play_rankings' | 'submit_score_attack_score' | 'get_score_attack_rankings',
  params: Record<string, string | number | PlayRankingResult['stats']>,
  signal?: AbortSignal,
): Promise<RankingEntry[]> {
  const config = rankingConfig()
  if (!config || !navigator.onLine) throw new RankingError('ランキングに接続できません。')

  const timeout = AbortSignal.timeout(10_000)
  const response = await fetch(`${config.url}/rest/v1/rpc/${name}`, {
    method: 'POST',
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(params),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  })
  if (response.status === 429) throw new RankingError('前回の登録から30秒経ってからお試しください。')
  if (name === 'get_score_attack_rankings' && 'p_level' in params && response.status === 404) {
    const error = await response.json().catch(() => null)
    if (error?.code === 'PGRST202') throw new ScoreAttackLevelUnavailable()
  }
  if (!response.ok) throw new RankingError('ランキングに接続できないか、入力を受け付けられませんでした。')
  const entries: RankingEntry[] = await response.json()
  if (!Array.isArray(entries)) throw new RankingError('ランキングの応答を読み取れませんでした。')
  return entries
}

export function getPlayRankings(mode: PlayRankingMode, signal: AbortSignal) {
  return rankingRpc('get_play_rankings', { p_mode: mode }, signal)
}

function getDeviceId() {
  let deviceId = localStorage.getItem(deviceKey)
  if (!deviceId) {
    deviceId = crypto.randomUUID()
    localStorage.setItem(deviceKey, deviceId)
  }
  return deviceId
}

export async function submitPlayRanking({ mode, score, stats }: PlayRankingResult, nickname: string) {
  const entries = await rankingRpc('submit_play_ranking', {
    p_mode: mode,
    p_nickname: nickname,
    p_score: score,
    p_stats: stats,
    p_device_id: getDeviceId(),
  })
  if (!entries.length) throw new RankingError('登録結果を確認できませんでした。')
}

export async function getScoreAttackRankings({ day, domain, level }: ScoreAttackCategory, signal: AbortSignal) {
  const params = { p_day: day, p_domain: domain }
  try {
    return await rankingRpc('get_score_attack_rankings', { ...params, p_level: level }, signal)
  } catch (error) {
    if (!(error instanceof ScoreAttackLevelUnavailable)) throw error
    // Before the migration, the legacy endpoint only contains Lv.3 entries.
    return level === defaultScoreAttackLevel ? rankingRpc('get_score_attack_rankings', params, signal) : []
  }
}

export async function submitScoreAttackScore(
  { day, domain, level }: ScoreAttackCategory, nickname: string, score: number,
  correctCount: number, missCount: number, maxCombo: number,
) {
  if (day !== getScoreAttackDay()) {
    throw new RankingError('日付が変わったため、このスコアは登録できません。')
  }
  const entries = await rankingRpc('submit_score_attack_score', {
    p_day: day,
    p_domain: domain,
    p_level: level,
    p_score: score,
    p_nickname: nickname,
    p_correct_count: correctCount,
    p_miss_count: missCount,
    p_max_combo: maxCombo,
    p_device_id: getDeviceId(),
  })
  if (!entries.length) throw new RankingError('登録結果を確認できませんでした。')
}
