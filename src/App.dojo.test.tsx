import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from './App'

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

test('ジェネレータの登録で開始でき、新分野の記録は四則演算と分かれランキング登録は表示されない', () => {
  vi.useFakeTimers()
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  const arithmeticKey = 'ke-sangame:personal-best:mix:2:30'
  localStorage.setItem(arithmeticKey, '9999')
  render(<App />)

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  click('計算道場')
  click('図形')
  click(/^Lv\.2/)
  click('30秒')
  click('START')
  advance(3_000)
  const prompt = /^(?:平行四辺形|台形).*面積/
  const expression = screen.getByText(prompt).textContent!
  const dimensions = [...expression.matchAll(/(\d+)cm/g)].map((match) => Number(match[1]))
  const [first, second, height] = dimensions
  const answer = dimensions.length === 2 ? first * second : (first + second) * height / 2
  for (const key of String(answer)) fireEvent.keyDown(window, { key })
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(screen.getByText('正解 1')).toBeTruthy()
  expect(screen.getByText(prompt)).toBeTruthy()
  advance(30_050)

  expect(screen.getByText('NEW RECORD!')).toBeTruthy()
  expect(screen.getByText('この分野は自己ベストのみ対象です。')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
  expect(localStorage.getItem(arithmeticKey)).toBe('9999')
  const record = localStorage.getItem('ke-sangame:personal-best:geometry:2:30')
  expect(record).not.toBeNull()
  expect(JSON.parse(record!).curve).toHaveLength(31)

  click('もう1回')
  expect(screen.getByText(prompt)).toBeTruthy()
})

test('文字式を選んで開始し、方程式の解を入力できる', () => {
  vi.useFakeTimers()
  render(<App />)

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  click('計算道場')
  click('文字式')
  click(/^Lv\.1/)
  click('30秒')
  click('START')
  act(() => vi.advanceTimersByTime(3_000))

  const formulas = () => [...document.querySelectorAll('.game-expression annotation')].map((node) => node.textContent)
  const [equation, variable] = formulas()
  const [, operator, a, b] = equation!.match(/^x ([+-]) (\d+) = (-?\d+)$/)!
  expect(variable).toBe('x')
  const answer = Number(b) + (operator === '-' ? Number(a) : -Number(a))
  for (const key of String(answer)) fireEvent.keyDown(window, { key })
  fireEvent.keyDown(window, { key: 'Enter' })
  expect(screen.getByText('正解 1')).toBeTruthy()
  expect(formulas()).toHaveLength(2)
})

test.each(['キーボード', '画面テンキー'])('微積分の Lv.1 で負の解を %s から入力できる', (input) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  render(<App />)

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  click('計算道場')
  click('微積分')
  click(/^Lv\.1/)
  click('30秒')
  click('START')
  act(() => vi.advanceTimersByTime(3_000))

  expect([...document.querySelectorAll('.game-expression annotation')].map((node) => node.textContent))
    .toEqual(['f(x) = x^2', "f'(-3)"])
  const answer = -6
  for (const key of [...String(answer), 'Enter']) {
    if (input === 'キーボード') fireEvent.keyDown(window, { key })
    else click(key === '-' ? '−' : key)
  }
  expect(screen.getByText('正解 1')).toBeTruthy()
})

test('微積分の細分化を選ぶと出題と自己ベストが切り替わり、再戦に引き継がれる', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  const legacyKey = 'ke-sangame:personal-best:calculus:1:30'
  localStorage.setItem(legacyKey, '9999')
  render(<App />)

  const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  click('計算道場')
  expect(screen.queryByRole('group', { name: '微積分の出題範囲' })).toBeNull()
  click('微積分')
  expect(screen.getByRole('button', { name: 'MIX', pressed: true })).toBeTruthy()
  expect(screen.queryByRole('group', { name: '演算' })).toBeNull()
  for (const name of ['図形', '文字式', '四則演算']) {
    click(name)
    expect(screen.queryByRole('group', { name: '微積分の出題範囲' })).toBeNull()
  }
  click('1つ戻る')
  click('1つ戻る')
  for (const name of ['スマッシュモード', '刹那の見切り']) {
    click(name)
    if (name === 'スマッシュモード') click('四則演算')
    expect(screen.queryByRole('group', { name: '微積分の出題範囲' })).toBeNull()
    if (name === 'スマッシュモード') {
      click('1つ戻る')
      click('1つ戻る')
    } else click('モード選択に戻る')
  }
  click('計算道場')
  click('微積分')
  click('30秒')
  const choices = [
    ['微分のみ', /^f\(x\) = x\^2$/, 'calculus:derivative'],
    ['積分のみ', /^\\int_/, 'calculus:integral'],
  ] as const
  for (const [label, prompt, category] of choices) {
    click(label)
    expect(screen.getByRole('button', { name: label, pressed: true })).toBeTruthy()
    click('START')
    advance(3_000)
    expect(document.querySelector('.game-expression annotation')?.textContent).toMatch(prompt)
    advance(30_050)
    expect(screen.getByText('NEW RECORD!')).toBeTruthy()
    expect(screen.getByText('この分野は自己ベストのみ対象です。')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
    expect(localStorage.getItem(`ke-sangame:personal-best:${category}:1:30`)).not.toBeNull()
    click('もう1回')
    expect(document.querySelector('.game-expression annotation')?.textContent).toMatch(prompt)
    advance(30_050)
    click('モード選択に戻る')
    click('計算道場')
    click('微積分')
  }
  click('MIX')
  click('START')
  advance(33_050)
  expect(screen.queryByText('NEW RECORD!')).toBeNull()
  expect(localStorage.getItem(legacyKey)).toBe('9999')
})

test('文字式の出題範囲と自己ベストが切り替わり、MIX は従来の記録を使う', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  const legacyKey = 'ke-sangame:personal-best:algebra:1:30'
  const legacy = JSON.stringify({ score: 9999, curve: Array(31).fill(1) })
  localStorage.setItem(legacyKey, legacy)
  render(<App />)

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  click('計算道場')
  const scope = '文字式の出題範囲'
  for (const name of ['図形', '微積分', '四則演算']) {
    click(name)
    expect(screen.queryByRole('group', { name: scope })).toBeNull()
  }
  click('1つ戻る')
  click('1つ戻る')
  for (const name of ['スマッシュモード', '刹那の見切り']) {
    click(name)
    if (name === 'スマッシュモード') click('四則演算')
    expect(screen.queryByRole('group', { name: scope })).toBeNull()
    if (name === 'スマッシュモード') {
      click('1つ戻る')
      click('1つ戻る')
    } else click('モード選択に戻る')
  }
  click('計算道場')
  click('文字式')
  expect(screen.getByRole('group', { name: scope })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'MIX', pressed: true })).toBeTruthy()
  click('30秒')

  const choices = [
    ['1次方程式', /^x \+/, 'linear'],
    ['2次方程式', /^x\^2/, 'quadratic'],
    ['連立方程式', /^1x \+ 1y/, 'system'],
  ] as const
  for (const [label, prompt, category] of choices) {
    click(label)
    expect(screen.getByRole('button', { name: label, pressed: true })).toBeTruthy()
    click('START')
    advance(3_000)
    expect(document.querySelector('.game-expression annotation')?.textContent).toMatch(prompt)
    advance(30_050)
    expect(screen.getByText('NEW RECORD!')).toBeTruthy()
    expect(screen.getByText('この分野は自己ベストのみ対象です。')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
    expect(localStorage.getItem(`ke-sangame:personal-best:algebra:${category}:1:30`)).not.toBeNull()
    click('もう1回')
    expect(document.querySelector('.game-expression annotation')?.textContent).toMatch(prompt)
    advance(30_050)
    click('モード選択に戻る')
    click('計算道場')
    click('文字式')
  }
  click('MIX')
  click('START')
  advance(33_050)
  expect(screen.queryByText('NEW RECORD!')).toBeNull()
  expect(localStorage.getItem(legacyKey)).toBe(legacy)
})

test('図形の出題範囲と自己ベストが切り替わり、MIX は従来の記録を使う', () => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
  vi.stubEnv('VITE_SUPABASE_URL', 'https://ranking.example')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'public-key')
  const legacyKey = 'ke-sangame:personal-best:geometry:1:30'
  const legacy = JSON.stringify({ score: 9999, curve: Array(31).fill(1) })
  localStorage.setItem(legacyKey, legacy)
  render(<App />)

  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
  click('計算道場')
  const scope = '図形の出題範囲'
  for (const name of ['文字式', '微積分', '四則演算']) {
    click(name)
    expect(screen.queryByRole('group', { name: scope })).toBeNull()
  }
  click('1つ戻る')
  click('1つ戻る')
  for (const name of ['スマッシュモード', '刹那の見切り']) {
    click(name)
    if (name === 'スマッシュモード') click('四則演算')
    expect(screen.queryByRole('group', { name: scope })).toBeNull()
    if (name === 'スマッシュモード') {
      click('1つ戻る')
      click('1つ戻る')
    } else click('モード選択に戻る')
  }
  click('計算道場')
  click('図形')
  expect(screen.getByRole('group', { name: scope })).toBeTruthy()
  expect(screen.getByRole('button', { name: 'MIX', pressed: true })).toBeTruthy()
  click('30秒')

  const choices = [
    ['三角形', /^三角形 .*面積/, 'triangle'],
    ['四角形', /^長方形 .*面積/, 'quadrilateral'],
    ['円', /^円 .*面積/, 'circle'],
  ] as const
  for (const [label, prompt, category] of choices) {
    click(label)
    expect(screen.getByRole('button', { name: label, pressed: true })).toBeTruthy()
    click('START')
    advance(3_000)
    expect(document.querySelector('.game-expression')?.textContent).toMatch(prompt)
    advance(30_050)
    expect(screen.getByText('NEW RECORD!')).toBeTruthy()
    expect(screen.getByText('この分野は自己ベストのみ対象です。')).toBeTruthy()
    expect(screen.queryByRole('button', { name: '登録' })).toBeNull()
    expect(localStorage.getItem(`ke-sangame:personal-best:geometry:${category}:1:30`)).not.toBeNull()
    click('もう1回')
    expect(document.querySelector('.game-expression')?.textContent).toMatch(prompt)
    advance(30_050)
    click('モード選択に戻る')
    click('計算道場')
    click('図形')
  }
  click('MIX')
  click('START')
  advance(33_050)
  expect(screen.queryByText('NEW RECORD!')).toBeNull()
  expect(localStorage.getItem(legacyKey)).toBe(legacy)
})

test.each(['キーボード', '画面テンキー'])('2次方程式の Lv.2 で負の解を %s から入力できる', (input) => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  render(<App />)
  const click = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
  click('計算道場')
  click('文字式')
  click('2次方程式')
  click(/^Lv\.2/)
  click('START')
  act(() => vi.advanceTimersByTime(3_000))
  expect(document.querySelector('.game-expression annotation')?.textContent).toBe('x^2 - 1x - 2 = 0')
  for (const key of ['-', '1', 'Enter']) {
    if (input === 'キーボード') fireEvent.keyDown(window, { key })
    else click(key === '-' ? '−' : key)
  }
  expect(screen.getByText('正解 1')).toBeTruthy()
})
