import setsunaDefeat from './setsunaDefeat.json'

export const SETSUNA = {
  wait: { minMs: 1_500, maxMs: 4_000 },
  cpu: { initialMs: 1_500, fasterPerWinMs: 75, minMs: 650 },
  betweenRoundsMs: 1_250,
  maxFalseStarts: 2,
  question: { maxDigit: 9, twoDigitMin: 10, twoDigitMax: 20, maxInputLength: 2 },
  heartbeatIntervalMs: 720,
  arena: {
    fighterScale: 0.7,
    stanceGapPercent: 36.4,
  },
  finish: {
    stepMs: 80,
    slashMs: 120,
    hitStopMs: 50,
    silenceMs: 200,
    fallMs: 350,
    zoom: 1.1,
    stepDistance: 3.5,
    passDistance: 44.8,
    followThroughDistance: 2.8,
    defeat: setsunaDefeat,
    setback: 10.5,
    drawFrames: 3,
  },
} as const

const { stepMs, slashMs, hitStopMs, silenceMs, fallMs } = SETSUNA.finish
export const setsunaFinishMs = stepMs + slashMs + hitStopMs + silenceMs + fallMs

export const setsunaDifficulties = {
  easy: { label: '初級', operators: ['＋', '−'] },
  normal: { label: '中級', operators: ['×', '÷'] },
  hard: { label: '上級', operators: ['＋', '−', '×', '÷'] },
} as const

export type SetsunaDifficulty = keyof typeof setsunaDifficulties
export const defaultSetsunaDifficulty: SetsunaDifficulty = 'normal'

export const setsunaRanks = [
  { defeated: 3, label: '初段' },
  { defeated: 5, label: '二段' },
  { defeated: 10, label: '三段' },
  { defeated: 15, label: '四段' },
  { defeated: 20, label: '五段' },
  { defeated: 30, label: '免許皆伝' },
  { defeated: 50, label: '剣聖' },
] as const

export const setsunaStrongEnemy = {
  label: '剣豪',
  afterWins: 10,
  initialPercent: 15,
  increasePercent: 10,
  maxPercent: 50,
  reactionMs: 600,
} as const
