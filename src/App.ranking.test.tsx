import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { App } from './App'
import { createQuestionGenerator } from './lib/question-generator'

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

const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const finish = () => advance(30_050)

test('トップから看板種目を表示し、ドロップダウンで条件を切り替えられる', async () => {
  const fetchRanking = vi.fn(async (_url: string, options: RequestInit) => {
    const { p_operation, p_level, p_duration_seconds } = JSON.parse(String(options.body))
    return Response.json([{ id: 1, nickname: `${p_operation}-${p_level}-${p_duration_seconds}`, score: 100 }])
  })
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('計算道場')
  click('四則演算')
  click('掛け算')
  click('30秒')

  await act(async () => click('ランキング'))
  expect(fetchRanking).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('row', { name: /1 mix-1-60 100 pt ミックス Lv\.1 60秒/ })).toBeTruthy()

  for (const [label, value, nickname] of [
    ['レベル', '2', 'mix-2-60'],
    ['演算', 'subtract', 'subtract-2-60'],
    ['制限時間', '120', 'subtract-2-120'],
  ]) {
    await act(async () => fireEvent.change(screen.getByRole('combobox', { name: label }), { target: { value } }))
    expect(screen.getByRole('rowheader', { name: nickname })).toBeTruthy()
  }
})

test('計算道場で任意の登録をRPCで行い、同じ条件のランキングを取得する', async () => {
  vi.spyOn(Math, 'random').mockReturnValue(0.25)
  const entries: { id: number; nickname: string; score: number }[] = []
  const fetchRanking = vi.fn(async (url: string, options: RequestInit) => {
    if (url.endsWith('/submit_ranking_score')) {
      const submission = JSON.parse(String(options.body))
      entries.push({ id: 42, nickname: submission.p_nickname, score: 1584 })
    }
    return Response.json(entries)
  })
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('計算道場')
  click('四則演算')
  click('掛け算')
  click('30秒')
  click('START')
  advance(3_000)
  const generate = createQuestionGenerator()
  for (let count = 0; count < 11; count++) {
    const { answer } = generate(1, 'multiplication')
    for (const key of answer) fireEvent.keyDown(window, { key })
    fireEvent.keyDown(window, { key: 'Enter' })
  }
  finish()
  expect(screen.getByText('1,584 pt')).toBeTruthy()

  const nickname = screen.getByRole('textbox', { name: 'ニックネーム' })
  fireEvent.change(nickname, { target: { value: 'ＳＨＩＴ' } })
  click('登録')
  expect(screen.getByRole('alert').textContent).toContain('使用できない')
  expect(fetchRanking).not.toHaveBeenCalled()

  fireEvent.change(nickname, { target: { value: ' 計算好き ' } })
  await act(async () => click('登録'))
  expect(fetchRanking).toHaveBeenNthCalledWith(1, 'https://ranking.example/rest/v1/rpc/submit_ranking_score', expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({
      p_operation: 'multiply', p_level: 1, p_duration_seconds: 30,
      p_nickname: '計算好き', p_correct_count: 11, p_miss_count: 0, p_max_combo: 11,
      p_device_id: localStorage.getItem('ke-sangame:ranking-device'),
    }),
  }))
  expect(screen.getByText('登録しました。')).toBeTruthy()

  await act(async () => click('ランキングを見る'))
  expect(fetchRanking).toHaveBeenNthCalledWith(2, 'https://ranking.example/rest/v1/rpc/get_rankings', expect.objectContaining({
    body: JSON.stringify({ p_operation: 'multiply', p_level: 1, p_duration_seconds: 30 }),
  }))
  const row = screen.getByRole('row', { name: /1 計算好き 1,584 pt/ })
  expect(row.textContent).toContain('掛け算')
  expect(row.textContent).toContain('30秒')
})

test('討伐の結果はスコアランキングに登録しない', () => {
  const fetchRanking = vi.fn()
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
  advance(650)
  expect(screen.getByRole('heading', { name: '23体撃破しました' })).toBeTruthy()
  expect(screen.queryByRole('textbox', { name: 'ニックネーム' })).toBeNull()
  expect(fetchRanking).not.toHaveBeenCalled()
})

test.each([
  { domain: '四則演算', level: 2, expression: '32 + 32', answer: '64', category: 'add', score: 156 },
  { domain: '図形', level: 3, expression: '直方体 縦4cm 横4cm 高さ4cm 体積(cm³)', answer: '64', category: 'geometry', score: 204 },
  { domain: '文字式', level: 3, expression: ['2x + 2y = -12', '2x - 2y = 0', 'x'], answer: '-3', category: 'algebra', score: 204 },
  { domain: '微積分', level: 1, expression: ["f(x) = x^2", "f'(-2)"], answer: '-4', category: 'calculus', score: 120 },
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
  if (domain === '四則演算') {
    expect(screen.getByRole('textbox', { name: 'ニックネーム' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '登録' })).toBeTruthy()
  } else {
    expect(screen.queryByRole('textbox', { name: 'ニックネーム' })).toBeNull()
    expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'ランキングを見る' })).toBeNull()
    expect(screen.getByText('この分野は自己ベストのみ対象です。')).toBeTruthy()
  }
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

test('正確の自己ベストとオンラインランキングはスコアを独立した種目に記録する', async () => {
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
  fireEvent.change(screen.getByRole('textbox', { name: 'ニックネーム' }), { target: { value: '計算好き' } })
  await act(async () => click('登録'))
  expect(JSON.parse(String(fetchRanking.mock.calls[0]?.[1]?.body))).toMatchObject({
    p_duration_seconds: 0, p_correct_count: 1, p_miss_count: 1, p_max_combo: 1,
  })
  await act(async () => click('ランキングを見る'))
  expect(screen.getByRole('row', { name: /計算好き.*正確/ })).toBeTruthy()
})

test('スコアアタックは登録失敗後に再試行でき、当日のジャンル別ランキングを表示する', async () => {
  vi.setSystemTime(new Date('2026-12-02T15:30:00Z'))
  const entries = [{ id: 42, nickname: '計算好き', score: 0 }]
  const fetchRanking = vi.fn<(url: string, options: RequestInit) => Promise<Response>>()
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockImplementation(async () => Response.json(entries))
  vi.stubGlobal('fetch', fetchRanking)
  render(<App />)
  click('スコアアタック')
  click('図形')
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
    p_day: '2026-12-03', p_domain: 'geometry', p_score: 0, p_nickname: '計算好き',
    p_correct_count: 0, p_miss_count: 0, p_max_combo: 0,
    p_device_id: localStorage.getItem('ke-sangame:ranking-device'),
  })
  expect(fetchRanking.mock.calls[0]?.[0]).toMatch(/\/submit_score_attack_score$/)

  await act(async () => click('登録'))
  await act(async () => click('ランキングを見る'))
  expect(screen.getByText('2026-12-03（JST）')).toBeTruthy()
  expect(screen.getByRole('rowheader', { name: '計算好き' })).toBeTruthy()
  expect(fetchRanking.mock.calls[2]?.[0]).toMatch(/\/get_score_attack_rankings$/)
  expect(JSON.parse(String(fetchRanking.mock.calls[2]?.[1].body))).toEqual({ p_day: '2026-12-03', p_domain: 'geometry' })

  await act(async () => fireEvent.change(screen.getByRole('combobox', { name: 'ジャンル' }), { target: { value: 'calculus' } }))
  expect(JSON.parse(String(fetchRanking.mock.calls[3]?.[1].body))).toEqual({ p_day: '2026-12-03', p_domain: 'calculus' })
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
