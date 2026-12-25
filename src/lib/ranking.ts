import { calculateScore } from './score'
import { reactionLimit } from './setsuna'
import { getDeviceId, supabaseConfig } from './supabase'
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

export function rankingConfigured(): boolean {
  return supabaseConfig() !== null
}

async function rankingRpc(
  name: 'submit_play_ranking' | 'get_play_rankings' | 'submit_score_attack_score' | 'get_score_attack_rankings',
  params: Record<string, string | number | PlayRankingResult['stats']>,
  signal?: AbortSignal,
): Promise<RankingEntry[]> {
  const config = supabaseConfig()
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

// Keep in sync with 20261225000000_ranking_limits.sql and the RPC pace checks.
const maxElapsedMs = 3_600_000

function validAnswers(ms: number, untimed: boolean, correct: number, misses: number, combo: number) {
  return [correct, misses, combo].every(n => Number.isSafeInteger(n) && n >= 0)
    && correct <= Math.ceil(ms / 250)
    && correct + misses <= Math.ceil(ms / 100) + Number(untimed)
    && combo <= correct && combo * (misses + 1) >= correct
    && (!untimed || (misses === 1 && combo === correct))
}

function validPlay({ mode, score, stats }: PlayRankingResult) {
  const { elapsedMs } = stats
  if (!Number.isSafeInteger(score) || score < 0 || !Number.isFinite(elapsedMs)
    || elapsedMs < 0 || elapsedMs > maxElapsedMs) return false

  if (mode === 'setsuna') {
    const { winReactionMs } = stats
    if (score !== winReactionMs.length || score * 2749 > elapsedMs) return false
    let minimum = 0
    for (const [wins, ms] of winReactionMs.entries()) {
      if (!Number.isFinite(ms) || ms < 0 || ms >= reactionLimit(wins)) return false
      minimum += 2749 + ms
    }
    return minimum <= elapsedMs
  }

  const { durationSeconds, correctCount, missCount, maxCombo, criticalCount, chargeSteps, level } = stats
  const untimed = durationSeconds === 0
  const ms = untimed ? elapsedMs : durationSeconds * 1000
  return [0, 30, 60, 120].includes(durationSeconds) && Math.abs(ms - elapsedMs) <= 0.001
    && score <= (stats.lowPower ? 200 : 224)
    && validAnswers(ms, untimed, correctCount, missCount, maxCombo)
    && Number.isInteger(criticalCount) && criticalCount >= 0 && criticalCount <= correctCount
    && chargeSteps.length <= Math.min(correctCount, 30)
    && chargeSteps.every(step => step.elapsedMs >= 0 && step.elapsedMs <= elapsedMs
      && Number.isInteger(step.combo) && step.combo > 0 && step.combo <= maxCombo)
    && stats.calculationScore === calculateScore({
      level, correctCount, incorrectCount: missCount, passCount: 0, maxCombo,
    }).score
}

export async function submitPlayRanking(result: PlayRankingResult, nickname: string) {
  if (!validPlay(result)) throw new RankingError('この記録は登録できません。')
  const { mode, score, stats } = result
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
  if (!validAnswers(60_000, false, correctCount, missCount, maxCombo)
    || score !== calculateScore({ level, correctCount, incorrectCount: missCount, passCount: 0, maxCombo }).score) {
    throw new RankingError('この記録は登録できません。')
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
