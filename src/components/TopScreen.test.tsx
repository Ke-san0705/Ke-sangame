import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from '../App'
import { createQuestionGenerator } from '../lib/question-generator'

vi.mock('../lib/dojoQuestions', async (importOriginal) => {
  const original = await importOriginal<typeof import('../lib/dojoQuestions')>()
  return {
    ...original,
    dojoQuestionGenerators: { arithmetic: original.dojoQuestionGenerators.arithmetic },
  }
})

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test('トップの4枚のカードから各モードの設定を開ける', () => {
  render(<App />)

  const names = ['計算道場', 'スマッシュモード', '刹那の見切り', 'スコアアタック']
  const cards = within(screen.getByRole('group', { name: 'ゲームモード' }))
  expect(cards.getAllByRole('button')).toEqual(names.map((name) => cards.getByRole('button', { name })))
  expect(cards.getByRole('button', { name: 'スマッシュモード', description: '計算でパワーを溜め、モンスターを吹っ飛ばせ!' })).toBeTruthy()
  expect(cards.getByRole('button', { name: '刹那の見切り', description: '合図を待って、早打ち計算' })).toBeTruthy()
  expect(screen.getByRole('main').hasAttribute('data-mode')).toBe(false)
  expect(screen.queryByRole('button', { name: 'START' })).toBeNull()
  expect(screen.getByRole('button', { name: 'ミュート' })).toBeTruthy()
  expect(screen.getByRole('slider', { name: '音量' })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'ランキング' })).toBeTruthy()

  for (const name of names) {
    const card = screen.getByRole('button', { name })
    expect(card.getAttribute('aria-describedby')).toBeTruthy()
    fireEvent.click(card)
    expect(screen.getByRole('main').dataset.mode).toBe(card.dataset.mode)
    expect(screen.getByRole('heading', { level: 1, name })).toBeTruthy()
    if (name === '計算道場' || name === 'スマッシュモード') {
      expect(screen.queryByRole('button', { name: 'START' })).toBeNull()
    } else {
      expect(screen.getByRole('button', { name: 'START' })).toBeTruthy()
    }
    expect(Boolean(screen.queryByRole('button', { name: '難易度表' }))).toBe(name === '計算道場')
    const back = name === '刹那の見切り' ? 'モード選択に戻る' : '1つ戻る'
    fireEvent.click(screen.getByRole('button', { name: back }))
  }
})

test('既定のミックス・初級・60秒で開始できる', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  render(<App />)

  expect(screen.getByRole('heading', { level: 1, name: '計算無双' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  fireEvent.click(screen.getByRole('button', { name: '四則演算' }))
  expect(screen.getByRole('button', { name: 'ミックス', pressed: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'START' }))
  act(() => vi.advanceTimersByTime(3_000))

  const { expression } = createQuestionGenerator(() => 0.5)(1, 'mix')
  expect(screen.getByText(expression + ' =')).toBeTruthy()
  expect(screen.getByLabelText('残り時間').textContent).toBe('60')
})

test('選んだ演算・レベル・時間でゲームが始まる', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  fireEvent.click(screen.getByRole('button', { name: '四則演算' }))
  fireEvent.click(screen.getByRole('button', { name: '掛け算' }))
  fireEvent.click(screen.getByRole('button', { name: /Lv\.4/ }))
  fireEvent.click(screen.getByRole('button', { name: '30秒' }))
  expect(screen.getByRole('button', { name: '30秒' }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: 'START' }))
  act(() => vi.advanceTimersByTime(3_000))

  const { expression } = createQuestionGenerator(() => 0.5)(4, 'multiplication')
  expect(screen.getByText(expression + ' =')).toBeTruthy()
  expect(screen.getByLabelText('残り時間').textContent).toBe('30')
})

test('ランキング画面を開いてモード選択に戻れる', () => {
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: 'ランキング' }))
  expect(screen.getByRole('heading', { name: 'ランキング' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'モード選択に戻る' }))
  expect(screen.getByRole('group', { name: 'ゲームモード' })).toBeTruthy()
})

test('難易度設定の？からスコア計算と選択中のレベルの出題範囲を確認できる', () => {
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  fireEvent.click(screen.getByRole('button', { name: '四則演算' }))
  const level = screen.getByRole('button', { name: /Lv\.4/ })
  const info = screen.getByRole('button', { name: '遊び方・出題範囲' })
  fireEvent.click(level)
  fireEvent.click(info)

  const dialog = within(screen.getByRole('dialog', { name: '遊び方・出題範囲' }))
  for (const label of ['基本点', '正確率係数', 'コンボ係数', 'ミス減点']) {
    expect(dialog.getByText(label, { selector: 'dt' })).toBeTruthy()
  }
  expect(dialog.getByRole('heading', { name: '四則演算 Lv.4 超級' })).toBeTruthy()
  const range = dialog.getByText(/1000〜2000＋1000〜2000/)
  expect(range.textContent).toContain('3桁×2桁まで')
  expect(range.textContent).toContain('小数も出題')
  expect(range.textContent).not.toContain('負の数も出題')
  expect(dialog.queryByRole('heading', { name: /Lv\.5/ })).toBeNull()

  fireEvent.click(dialog.getByRole('button', { name: '閉じる' }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(level.getAttribute('aria-pressed')).toBe('true')
})

test.each(['図形', '文字式', '微積分'])('%sは演算を選ばずに設定でき、出題が未登録なら開始できない', (domain) => {
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  fireEvent.click(screen.getByRole('button', { name: '四則演算' }))
  const domains = within(screen.getByRole('group', { name: '分野' }))
  expect(domains.getByRole('button', { name: '四則演算', pressed: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '掛け算' }))
  fireEvent.click(domains.getByRole('button', { name: domain }))
  expect(domains.getByRole('button', { name: domain, pressed: true })).toBeTruthy()
  expect(screen.queryByRole('group', { name: '演算' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /Lv\.3/ }))
  fireEvent.click(screen.getByRole('button', { name: '30秒' }))
  expect(screen.getByRole('button', { name: /Lv\.3/, pressed: true })).toBeTruthy()
  expect(screen.getByRole('button', { name: '30秒', pressed: true })).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'START' }).disabled).toBe(true)
  expect(screen.getByRole('status').textContent).toContain('問題が未登録')

  fireEvent.click(screen.getByRole('button', { name: '1つ戻る' }))
  fireEvent.click(screen.getByRole('button', { name: '1つ戻る' }))
  fireEvent.click(screen.getByRole('button', { name: 'スマッシュモード' }))
  fireEvent.click(screen.getByRole('button', { name: '四則演算' }))
  expect(screen.getByRole('button', { name: '四則演算', pressed: true })).toBeTruthy()
  expect(screen.getByRole('button', { name: '掛け算', pressed: true })).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'START' }).disabled).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: '1つ戻る' }))
  fireEvent.click(screen.getByRole('button', { name: '1つ戻る' }))
  fireEvent.click(screen.getByRole('button', { name: '刹那の見切り' }))
  expect(screen.queryByRole('group', { name: '分野' })).toBeNull()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'START' }).disabled).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: 'モード選択に戻る' }))
  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  fireEvent.click(screen.getByRole('button', { name: '四則演算' }))
  expect(screen.getByRole('button', { name: '掛け算', pressed: true })).toBeTruthy()
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'START' }).disabled).toBe(false)
})

test('道場はホバーで問題例を表示し、クリックで設定へ進み、一段ずつ戻れる', () => {
  render(<App />)

  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  expect(screen.queryByRole('button', { name: 'START' })).toBeNull()
  expect(screen.queryByRole('group', { name: 'レベル' })).toBeNull()
  const geometry = screen.getByRole('button', { name: '図形' })
  fireEvent.pointerEnter(geometry, { pointerType: 'mouse' })
  expect(screen.getByText(/底辺6 cm/)).toBeTruthy()
  fireEvent.click(geometry)

  expect(screen.getByRole('button', { name: '図形', pressed: true })).toBeTruthy()
  expect(screen.getByRole('group', { name: '図形の出題範囲' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: '1つ戻る' }))
  expect(screen.getByRole('button', { name: '図形' })).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'START' })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '1つ戻る' }))
  expect(screen.getByRole('group', { name: 'ゲームモード' })).toBeTruthy()
})

test('道場のジャンル選択から全分野の難易度表を開閉できる', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  const trigger = screen.getByRole('button', { name: '難易度表' })
  expect(trigger.previousElementSibling).toBe(screen.getByRole('button', { name: '1つ戻る' }))
  fireEvent.click(trigger)

  const dialog = within(screen.getByRole('dialog', { name: '難易度表' }))
  for (const [name, count] of [['四則演算', 5], ['図形', 4], ['文字式', 4], ['微積分', 3]] as const) {
    const table = within(dialog.getByRole('table', { name }))
    expect(table.getAllByRole('rowheader').map((header) => header.textContent)).toEqual(
      ['Lv.1', 'Lv.2', 'Lv.3', 'Lv.4', 'Lv.5'],
    )
    expect(table.getAllByRole('cell')).toHaveLength(count * 5)
  }
  expect(dialog.getByText('100〜999＋100〜999。')).toBeTruthy()
  expect(dialog.getByText('底面が2つの三角形からなる角柱・三角錐の体積')).toBeTruthy()
  expect(dialog.getByText('接線の傾き、曲線とx軸で囲まれた面積')).toBeTruthy()

  fireEvent.click(dialog.getByRole('button', { name: '閉じる' }))
  expect(screen.queryByRole('dialog', { name: '難易度表' })).toBeNull()
  expect(screen.getByRole('button', { name: '難易度表' })).toBe(trigger)
})

test('タッチでは同じジャンルを続けてタップすると難易度設定に進む', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: '計算道場' }))
  const tap = (name: string) => {
    const button = screen.getByRole('button', { name })
    fireEvent.pointerDown(button, { pointerType: 'touch' })
    fireEvent.click(button, { detail: 1 })
  }

  tap('図形')
  expect(screen.getByText(/底辺6 cm/)).toBeTruthy()
  tap('文字式')
  expect(screen.getByText(/2x ＋ 3/)).toBeTruthy()
  tap('図形')
  expect(screen.queryByRole('group', { name: 'レベル' })).toBeNull()
  tap('図形')
  expect(screen.getByRole('group', { name: 'レベル' })).toBeTruthy()
})

test('出題範囲は分野・細分化・レベルの選択に連動する', () => {
  render(<App />)
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  click('計算道場')
  click('微積分')
  click('積分のみ')
  click(/^Lv\.3/)
  click('遊び方・出題範囲')
  const dialog = within(screen.getByRole('dialog'))
  expect(dialog.getByRole('heading', { name: '微積分 Lv.3 上級' })).toBeTruthy()
  expect(dialog.getByText('曲線とx軸で囲まれた面積')).toBeTruthy()
  click('閉じる')
  click('微分のみ')
  click('遊び方・出題範囲')
  expect(dialog.getByText('接線の傾き')).toBeTruthy()
})

test('スコアアタックでもタッチでプレビューしてから分野を選択できる', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'スコアアタック' }))
  const geometry = screen.getByRole('button', { name: '図形' })
  const tap = () => {
    fireEvent.pointerDown(geometry, { pointerType: 'touch' })
    fireEvent.click(geometry, { detail: 1 })
  }

  tap()
  expect(screen.getByText(/底辺6 cm/)).toBeTruthy()
  expect(geometry.getAttribute('aria-pressed')).toBe('false')
  tap()
  expect(geometry.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText(/60秒・MIX 固定/)).toBeTruthy()
  expect(screen.getAllByRole('button', { name: /^Lv\.[1-5]/ })).toHaveLength(5)
})

test.each(['mouse', 'touch'])('スマッシュモードは %s でプレビューから難易度設定へ進み、一段ずつ戻れる', (pointerType) => {
  render(<App />)
  const button = (name: string | RegExp) => screen.getByRole('button', { name })
  const click = (name: string | RegExp) => fireEvent.click(button(name))

  click('計算道場')
  click('図形')
  click('1つ戻る')
  click('1つ戻る')
  click('スマッシュモード')

  const list = within(screen.getByRole('group', { name: '分野' }))
  expect(list.getAllByRole('button')).toHaveLength(1)
  const arithmetic = list.getByRole('button', { name: '四則演算' })
  fireEvent.pointerEnter(arithmetic, { pointerType })
  expect(screen.getByText('12 ＋ 7 はいくつ？')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'START' })).toBeNull()
  if (pointerType === 'touch') {
    fireEvent.pointerDown(arithmetic, { pointerType })
    fireEvent.click(arithmetic, { detail: 1 })
    expect(screen.getByText('同じ分野をもう一度タップして選択')).toBeTruthy()
    expect(screen.queryByRole('group', { name: 'レベル' })).toBeNull()
    fireEvent.pointerDown(arithmetic, { pointerType })
  }
  fireEvent.click(arithmetic, { detail: 1 })

  expect(screen.getByRole('button', { name: '四則演算', pressed: true })).toBeTruthy()
  expect(screen.getByRole('group', { name: '演算' })).toBeTruthy()
  click(/^Lv\.3/)
  click('正確')
  click('遊び方・出題範囲')
  expect(screen.getByRole('dialog', { name: '遊び方・出題範囲' })).toBeTruthy()
  expect(screen.getByRole('heading', { name: /^四則演算 Lv\.3/ })).toBeTruthy()
  click('閉じる')

  click('1つ戻る')
  click('四則演算')
  expect(screen.getByRole('button', { name: /^Lv\.3/, pressed: true })).toBeTruthy()
  expect(screen.getByRole('button', { name: '正確', pressed: true })).toBeTruthy()
  click('1つ戻る')
  click('1つ戻る')
  click('計算道場')
  expect(screen.getByRole('button', { name: '図形', pressed: true })).toBeTruthy()
})
