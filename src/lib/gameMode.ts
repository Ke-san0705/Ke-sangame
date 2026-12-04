import type { DojoDomain, DojoQuestionOptions } from './dojoQuestions'

export const operations = {
  add: { symbol: '＋', label: '足し算' },
  subtract: { symbol: '−', label: '引き算' },
  multiply: { symbol: '×', label: '掛け算' },
  divide: { symbol: '÷', label: '割り算' },
  mix: { symbol: 'MIX', label: 'ミックス' },
} as const

export const levels = {
  1: '初級',
  2: '中級',
  3: '上級',
  4: '超級',
  5: '無双',
} as const

export const levelKeys = Object.keys(levels).map(Number) as GameMode['level'][]

export const durations = [30, 60, 120] as const

export type GameMode = {
  operation: keyof typeof operations
  level: keyof typeof levels
  duration: (typeof durations)[number] | 'accuracy'
}

export type PlayMode = GameMode & DojoQuestionOptions & {
  domain?: DojoDomain
  scoreAttack?: true
}

export const defaultMode: PlayMode = { operation: 'mix', level: 1, duration: 60 }

export const presentations = {
  calculation: '計算道場',
  monster: 'スマッシュモード',
  setsuna: '刹那の見切り',
  scoreAttack: 'スコアアタック',
} as const

export type GamePresentation = keyof typeof presentations

const presentationKey = 'ke-sangame:game-presentation'

export function readGamePresentation(): GamePresentation {
  try {
    const saved = localStorage.getItem(presentationKey)
    return saved === 'monster' || saved === 'setsuna' || saved === 'scoreAttack' ? saved : 'calculation'
  } catch {
    return 'calculation'
  }
}

export function saveGamePresentation(presentation: GamePresentation) {
  try {
    localStorage.setItem(presentationKey, presentation)
  } catch {
    // Keep the selection in memory when storage is unavailable.
  }
}
