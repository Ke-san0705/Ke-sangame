import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { createQuestionGenerator } from './lib/question-generator'
import { SETSUNA, setsunaFinishMs } from './lib/setsunaConfig'

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const finish = () => advance(30_050)

test('ランキングで3モードを切り替え、それぞれの指標を表示する', async () => {
  const fetchRanking = vi.fn(async () => Response.json([{ id: 1, nickname: '計算好き', score: 23 }]))
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  await act(async () => click('ランキング'))

  const select = screen.getByRole('combobox', { name: 'ランキングのモード' })
  expect([...select.querySelectorAll('option')].map((option) => option.textContent))
    .toEqual(['スマッシュモード', '刹那の見切り', 'スコアアタック'])
  expect(screen.getByRole('columnheader', { name: '撃破数' })).toBeTruthy()
  expect(screen.getByText('23 体')).toBeTruthy()

  await act(async () => fireEvent.change(select, { target: { value: 'setsuna' } }))
  expect(screen.getByRole('columnheader', { name: '抜き数' })).toBeTruthy()
  expect(screen.getByText('23 人')).toBeTruthy()

  await act(async () => fireEvent.change(select, { target: { value: 'scoreAttack' } }))
  expect(screen.getByRole('columnheader', { name: 'スコア' })).toBeTruthy()
  expect(screen.getByText('23 pt')).toBeTruthy()

  fireEvent(window, new Event('blur'))
  expect(select).toBe(screen.getByRole('combobox', { name: 'ランキングのモード' }))
  expect(screen.queryByText('フォーカスが外れたため中断しました')).toBeNull()

  vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  fireEvent(document, new Event('visibilitychange'))
  expect(select).toBe(screen.getByRole('combobox', { name: 'ランキングのモード' }))
  expect(screen.queryByText('タブを離れたため中断しました')).toBeNull()
})

test('既存の長いニックネームを他のランキング列から分離して表示する', async () => {
  const nickname = 'قديم' + '\u202e' + '計算'.repeat(30)
  vi.stubGlobal('fetch', vi.fn(async () => Response.json([{ id: 1, nickname, score: 23 }])))
  render(<App />)
  await act(async () => click('ランキング'))

  const row = screen.getByRole('rowheader')
  expect(row.querySelector('bdi.ranking-nickname')?.textContent).toBe(nickname)
  expect(screen.getByRole('cell', { name: '23 体' })).toBeTruthy()
})

test('スマッシュは最終撃破数を任意で登録し、RPC未適用時も再試行できる', async () => {
  const fetchRanking = vi.fn<(url: string, options: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockImplementation(async () => Response.json([{ id: 1, nickname: '計算好き', score: 29 }]))
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('スマッシュモード')
  click('四則演算')
  click('30秒')
  click('START')
  advance(3_000)
  advance(30_000)
  advance(800)
  advance(3_000)
  advance(1_200)
  expect(screen.getByRole('heading', { name: '29体撃破しました' })).toBeTruthy()
  expect(fetchRanking).not.toHaveBeenCalled()

  fireEvent.change(screen.getByRole('textbox', { name: 'ニックネーム' }), { target: { value: ' 計算好き ' } })
  await act(async () => click('登録'))
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'もう1回' })).toBeTruthy()
  expect(fetchRanking.mock.calls[0]?.[0]).toMatch(/\/submit_play_ranking$/)
  expect(JSON.parse(String(fetchRanking.mock.calls[0]?.[1].body))).toMatchObject({
    p_mode: 'smash', p_score: 29, p_nickname: '計算好き',
    p_stats: {
      elapsedMs: 30_000, durationSeconds: 30, level: 1, correctCount: 0,
      missCount: 0, maxCombo: 0, criticalCount: 0, calculationScore: 0,
      lowPower: expect.any(Boolean), chargeSteps: [],
    },
  })

  await act(async () => click('登録'))
  await act(async () => click('ランキングを見る'))
  expect(screen.getByRole('row', { name: /計算好き 29 体/ })).toBeTruthy()
})

test('刹那は連戦終了後に表示した抜き数で登録できる', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0)
  const fetchRanking = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () =>
    Response.json([{ id: 1, nickname: '剣士1', score: 1 }]),
  )
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('刹那の見切り')
  click('START')
  advance(SETSUNA.wait.minMs)
  fireEvent.keyDown(window, { key: '1' })
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(screen.getByText('勝利')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()

  advance(setsunaFinishMs)
  advance(SETSUNA.betweenRoundsMs)
  advance(SETSUNA.wait.minMs)
  fireEvent.keyDown(window, { key: '9' })
  fireEvent.keyDown(window, { key: 'Enter' })
  advance(setsunaFinishMs)
  expect(screen.getByText('1人抜き')).toBeTruthy()
  expect(fetchRanking).not.toHaveBeenCalled()

  const nickname = screen.getByRole('textbox', { name: 'ニックネーム' })
  expect(fireEvent.keyDown(nickname, { key: '1' })).toBe(true)
  expect(fireEvent.keyDown(nickname, { key: 'Enter' })).toBe(true)
  expect(fireEvent.keyDown(nickname, { key: 'r' })).toBe(true)
  expect(fireEvent.keyDown(nickname, { key: 'Escape' })).toBe(true)
  fireEvent.change(nickname, { target: { value: '剣士1' } })
  await act(async () => click('登録'))
  expect(fetchRanking.mock.calls[0]?.[0]).toMatch(/\/submit_play_ranking$/)
  expect(JSON.parse(String(fetchRanking.mock.calls[0]?.[1].body))).toMatchObject({
    p_mode: 'setsuna', p_score: 1, p_nickname: '剣士1',
    p_stats: {
      elapsedMs: 2 * SETSUNA.wait.minMs + setsunaFinishMs + SETSUNA.betweenRoundsMs,
      winReactionMs: [0],
    },
  })

  await act(async () => click('ランキングを見る'))
  expect(JSON.parse(String(fetchRanking.mock.calls[1]?.[1].body))).toEqual({ p_mode: 'setsuna' })
  expect(screen.getByRole('row', { name: /剣士1 1 人/ })).toBeTruthy()
  fireEvent.keyDown(document.activeElement!, { key: 'Backspace' })
  expect(screen.getByText('1人抜き')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'ランキングを見る' })).toBeTruthy()
})

test.each([
  { domain: '四則演算', level: 2, expression: '32 + 32', answer: '64', category: 'add', score: 156 },
  { domain: '図形', level: 3, expression: '直方体 縦4cm 横4cm 高さ4cm 体積(cm³)', answer: '64', category: 'geometry', score: 204 },
  { domain: '文字式', level: 3, expression: ['3x + 4 = 5x - 4', 'x'], answer: '4', category: 'algebra', score: 204 },
  { domain: '微積分', level: 1, expression: ["f(x) = x^3", "f'(-2)"], answer: '12', category: 'calculus', score: 120 },
])('$domain は選択したレベルで出題し、回答を集計して結果を表示する', ({
  domain, level, expression, answer, category, score,
}) => {
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const fetchRanking = vi.fn()
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('計算道場')
  click(domain)
  if (domain === '四則演算') click('足し算')
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^Lv\\.${level}\\s`) }))
  click('30秒')
  click('START')
  advance(3_000)

  if (typeof expression === 'string') {
    expect(screen.getByText(expression + ' =')).toBeTruthy()
  } else {
    expect([...document.querySelectorAll('.game-expression annotation')].map((node) => node.textContent))
      .toEqual(expression)
  }
  for (const key of answer) fireEvent.keyDown(window, { key })
  fireEvent.keyDown(window, { key: 'Enter' })
  finish()

  expect(screen.getByRole('heading', { name: 'TIME UP!' })).toBeTruthy()
  expect(screen.getByText('1 問')).toBeTruthy()
  expect(screen.getByText(`${score} pt`)).toBeTruthy()
  const saved = localStorage.getItem(`ke-sangame:personal-best:${category}:${level}:30`)
  expect(JSON.parse(saved!)).toMatchObject({ score })
  expect(screen.queryByRole('textbox', { name: 'ニックネーム' })).toBeNull()
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
  expect(fetchRanking).not.toHaveBeenCalled()
})

test('プレイ中に切断して再接続した場合も自己ベストのみ保存する', () => {
  const fetchRanking = vi.fn()
  vi.stubGlobal('fetch', fetchRanking)
  const online = vi.spyOn(navigator, 'onLine', 'get')
  render(<App />)
  click('計算道場')
  click('四則演算')
  click('30秒')
  click('START')
  advance(3_000)
  online.mockReturnValue(false)
  act(() => window.dispatchEvent(new Event('offline')))
  online.mockReturnValue(true)
  act(() => window.dispatchEvent(new Event('online')))
  finish()
  expect(screen.getByText('NEW RECORD!')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
  expect(JSON.parse(localStorage.getItem('ke-sangame:personal-best:mix:1:30')!)).toEqual({
    score: 0, curve: Array(31).fill(0),
  })
  expect(fetchRanking).not.toHaveBeenCalled()
})

test('未設定でもランキング画面から戻ってリプレイできる', () => {
  vi.stubEnv('VITE_SUPABASE_URL', '')
  const fetchRanking = vi.fn()
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('ランキング')
  expect(screen.getByText('ランキングは利用できません。')).toBeTruthy()
  click('モード選択に戻る')
  click('計算道場')
  click('四則演算')
  click('30秒')
  click('START')
  advance(3_000)
  finish()
  expect(screen.getByText('NEW RECORD!')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
  click('もう1回')
  expect(screen.getByRole('timer').textContent).toBe('30')
  expect(fetchRanking).not.toHaveBeenCalled()
})

test('正確の自己ベストは独立して保存し、ランキングには送らない', () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const fetchRanking = vi.fn<(url: string, options: RequestInit) => Promise<Response>>(async () =>
    Response.json([{ id: 42, nickname: '計算好き', score: 80 }]),
  )
  vi.stubGlobal('fetch', fetchRanking)
  const bestKey = 'ke-sangame:personal-best:multiply:1'
  localStorage.setItem(bestKey + ':survival', '100')
  render(<App />)
  click('計算道場')
  click('四則演算')
  click('掛け算')
  click('正確')
  expect(screen.getByText('時間無制限・ミス1回（パス含む）で終了')).toBeTruthy()
  click('START')
  advance(3_000)
  const { answer } = createQuestionGenerator()(1, 'multiplication')
  for (const key of answer) fireEvent.keyDown(window, { key })
  fireEvent.keyDown(window, { key: 'Enter' })
  click('pass')

  expect(screen.getByRole('heading', { name: 'ミスで終了' })).toBeTruthy()
  expect(screen.getByText('80 pt')).toBeTruthy()
  expect(localStorage.getItem(bestKey + ':accuracy')).toBe('80')
  expect(localStorage.getItem(bestKey + ':survival')).toBe('100')
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
  expect(fetchRanking).not.toHaveBeenCalled()
})

test('スコアアタックは登録失敗後に再試行でき、当日のジャンル・レベル別ランキングを表示する', async () => {
  vi.setSystemTime(new Date('2026-12-02T15:30:00Z'))
  const entries = [{ id: 42, nickname: '計算好き', score: 0 }]
  const fetchRanking = vi.fn<(url: string, options: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockImplementation(async () => Response.json(entries))
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('スコアアタック')
  click('図形')
  click(/^Lv\.5/)
  click('START')
  advance(3_000)
  advance(60_050)

  const replay = screen.getByRole('button', { name: 'もう1回' })
  const back = screen.getByRole('button', { name: 'モード選択に戻る' })
  const review = screen.getByRole('heading', { name: '復習リスト' })
  expect(replay.nextElementSibling).toBe(back)
  expect(screen.getByRole('button', { name: '登録' }).compareDocumentPosition(review)
    & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()

  fireEvent.change(screen.getByRole('textbox', { name: 'ニックネーム' }), { target: { value: '計算好き' } })
  await act(async () => click('登録'))
  expect(screen.getByRole('alert')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'もう1回' })).toBeTruthy()
  expect(JSON.parse(String(fetchRanking.mock.calls[0]?.[1].body))).toEqual({
    p_day: '2026-12-03', p_domain: 'geometry', p_level: 5, p_score: 0, p_nickname: '計算好き',
    p_correct_count: 0, p_miss_count: 0, p_max_combo: 0,
    p_device_id: localStorage.getItem('ke-sangame:ranking-device'),
  })
  expect(fetchRanking.mock.calls[0]?.[0]).toMatch(/\/submit_score_attack_score$/)

  await act(async () => click('登録'))
  await act(async () => click('ランキングを見る'))
  const level = screen.getByRole<HTMLSelectElement>('combobox', { name: 'レベル' })
  expect(level.value).toBe('5')
  expect(screen.getByText('2026-12-03（JST）')).toBeTruthy()
  expect(screen.getByRole('rowheader', { name: '計算好き' })).toBeTruthy()
  expect(fetchRanking.mock.calls[2]?.[0]).toMatch(/\/get_score_attack_rankings$/)
  expect(JSON.parse(String(fetchRanking.mock.calls[2]?.[1].body))).toEqual({ p_day: '2026-12-03', p_domain: 'geometry', p_level: 5 })

  await act(async () => fireEvent.change(screen.getByRole('combobox', { name: 'ジャンル' }), { target: { value: 'calculus' } }))
  expect(JSON.parse(String(fetchRanking.mock.calls[3]?.[1].body))).toEqual({ p_day: '2026-12-03', p_domain: 'calculus', p_level: 5 })
  await act(async () => fireEvent.change(level, { target: { value: '1' } }))
  expect(JSON.parse(String(fetchRanking.mock.calls[4]?.[1].body))).toEqual({ p_day: '2026-12-03', p_domain: 'calculus', p_level: 1 })
})

test('日付をまたいだプレイの結果は翌日のランキングに送らない', async () => {
  vi.setSystemTime(new Date('2026-12-02T14:59:30Z'))
  const fetchRanking = vi.fn()
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('スコアアタック')
  click('START')
  advance(3_000)
  advance(60_050)
  fireEvent.change(screen.getByRole('textbox', { name: 'ニックネーム' }), { target: { value: '計算好き' } })
  await act(async () => click('登録'))
  expect(screen.getByRole('alert').textContent).toContain('日付が変わったため')
  expect(fetchRanking).not.toHaveBeenCalled()
})

test('マイグレーション前の登録データは Lv.3 のランキングにだけ表示する', async () => {
  const fetchRanking = vi.fn(async (_url: string, options: RequestInit) => {
    const { p_level } = JSON.parse(String(options.body))
    return p_level === undefined
      ? Response.json([{ id: 42, nickname: '旧記録', score: 204 }])
      : Response.json({ code: 'PGRST202' }, { status: 404 })
  })
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  await act(async () => click('ランキング'))
  await act(async () => fireEvent.change(screen.getByRole('combobox', { name: 'ランキングのモード' }), {
    target: { value: 'scoreAttack' },
  }))
  expect(screen.getByRole('rowheader', { name: '旧記録' })).toBeTruthy()

  await act(async () => fireEvent.change(screen.getByRole('combobox', { name: 'レベル' }), {
    target: { value: '5' },
  }))
  expect(screen.queryByRole('rowheader', { name: '旧記録' })).toBeNull()
  expect(screen.getByText('この条件の登録はまだありません。')).toBeTruthy()
})

// Exercise the retained Smash flow with its card restored.
vi.mock('./lib/modeVisibility', () => ({ showSmash: true }))
