import { assess, questions, readCourse, saveCourse, stages } from './lib/education'
import { readLearning } from './lib/learning'
import { saveAutoConfirm } from './lib/autoConfirm'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from './App'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
  localStorage.clear()
})

function launch() {
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { standalone: true }))
  render(<App />)
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })

const pathHint = '星を押してレッスンを選択'
const diagnosisHint = '速さと正確さを見ます'

test('初回の診断案内と教育パスだけに各ヒントを表示する', () => {
  launch()
  screen.getByText(diagnosisHint)
  expect(screen.queryByText(pathHint)).toBeNull()
  fireEvent.click(button('あとで'))
  screen.getByText(pathHint)
  expect(screen.queryByText(diagnosisHint)).toBeNull()
  fireEvent.click(button('四則演算 型を覚える'))
  fireEvent.click(button('開始 +10 XP'))
  expect(screen.queryByText(pathHint)).toBeNull()
})

test('アプリのパスは全ステージを選択でき、開始後に戻れる', () => {
  launch()
  const names = ['四則演算', '図形の面積', '角度と三角比', '文字式・方程式', '微分', '積分']
  expect(document.activeElement).toBe(button('診断を始める'))
  fireEvent.keyDown(document.body, { key: 'Enter' })
  screen.getByText('1/12')
  fireEvent.keyDown(document.body, { key: 'Escape' })
  names.forEach((name, i) => {
    const node = button(name + ' 型を覚える')
    expect(node.querySelector('svg')).toBeTruthy()
    fireEvent.click(node)
    expect(node.getAttribute('aria-expanded')).toBe('true')
    screen.getByText('型を覚える')
    fireEvent.click(button('開始 +10 XP'))
    screen.getByText('1/20')
    if (i === 1) expect(document.querySelector('.geometry-figure')).toBeTruthy()
    fireEvent.click(button('ホームに戻る'))
  })
})

test('アプリの5タブから各モードの設定と記録に移動できる', () => {
  launch()
  const nav = within(screen.getByRole('navigation', { name: 'メイン' }))
  const tabs = nav.getAllByRole('button')
  expect(tabs.map(tab => tab.textContent)).toEqual(['ホーム', '道場', '刹那', 'スコア', '記録'])
  for (const index of [1, 2, 3, 4, 0]) {
    fireEvent.click(tabs[index])
    expect(nav.getByRole('button', { current: 'page' })).toBe(tabs[index])
    if (index === 4) screen.getByRole('heading', { name: '記録' })
    else if (index === 0) screen.getByRole('main', { name: '教育パス' })
    else button('START')
  }
})

test('診断は3分以内で終了し、結果を保存して再実施できる', () => {
  vi.useFakeTimers()
  launch()
  fireEvent.click(button('診断を始める'))
  for (let i = 0; i < 12; i++) act(() => { vi.advanceTimersByTime(15000) })
  screen.getByText('穴の地図')
  expect(readCourse().diagnosis).toEqual(Array(12).fill({ correct: false, ms: 15000 }))
  fireEvent.click(button('ホームに戻る'))
  fireEvent.click(button('再診断'))
  screen.getByText('1/12')
})

test('正誤と時間を区別し、最初の穴を推奨する', () => {
  const attempts = Array.from({ length: 12 }, () => ({ correct: true, ms: 4000 }))
  attempts[3].ms++
  attempts[5].correct = false
  const { map, recommended } = assess(attempts)
  expect(map.slice(0, 3)).toEqual(['自動化済み', '自動化不足', '理解不足'])
  expect(recommended).toBe(1)
})

test('テンキーで手動確定し、20問後に次のレッスンと復習に進む', () => {
  launch()
  fireEvent.click(button('あとで'))
  fireEvent.click(button('四則演算 型を覚える'))
  fireEvent.click(button('開始 +10 XP'))
  expect(document.querySelector('input')).toBeNull()
  const zero = button('0')
  const confirm = button('確定')
  for (let i = 0; i < 20; i++) {
    fireEvent.click(zero)
    screen.getByText(`${i + 1}/20`)
    fireEvent.click(confirm)
  }
  expect(readCourse().steps[0]).toBe(1)
  expect(questions(0, 1)[6]).toMatchObject(readLearning().mistakes[0])
  fireEvent.click(button('ホームに戻る'))
  expect(button('四則演算 速くする').getAttribute('aria-current')).toBe('step')
  expect(screen.queryByText(pathHint)).toBeNull()
  cleanup()
  launch()
  screen.getByRole('main', { name: '教育パス' })
  expect(screen.queryByText(pathHint)).toBeNull()
  expect(screen.queryByText(diagnosisHint)).toBeNull()
})

test('自動確定時は桁数が合うと進む', () => {
  saveAutoConfirm(true)
  launch()
  fireEvent.click(button('診断を始める'))
  fireEvent.click(button('1'))
  screen.getByText('1/12')
  fireEvent.keyDown(document.body, { key: '2' })
  screen.getByText('2/12')
})

test('全18レッスンは20問で、診断には各ステージから2問ずつ出る', () => {
  const diagnostic = questions(null)
  stages.forEach((_, stage) => {
    expect(diagnostic.filter(q => q.educationStage === stage)).toHaveLength(2)
    for (const step of [0, 1, 2]) {
      const tasks = questions(stage, step)
      expect(tasks).toHaveLength(20)
      expect(tasks.every(q => /^-?\d+(\.\d+)?$/.test(q.answer))).toBe(true)
      if (stage === 1) expect(tasks.every(q => q.figure && q.expression.includes('面積'))).toBe(true)
      if (stage === 5) expect(tasks.every(q => q.expression.includes('\\int'))).toBe(true)
    }
  })
})

test('完了済みステージの最初のレッスンを再プレイ・再挑戦しても進捗は3のまま', () => {
  const course = readCourse()
  course.steps[0] = 3
  saveCourse(course)
  launch()

  fireEvent.click(button('四則演算 型を覚える 完了'))
  for (const action of ['開始 +10 XP', '再挑戦']) {
    fireEvent.click(button(action))
    const zero = button('0')
    const confirm = button('確定')
    for (let i = 0; i < 20; i++) {
      fireEvent.click(zero)
      fireEvent.click(confirm)
    }
    expect(readCourse().steps[0]).toBe(3)
    expect(readCourse().stage).toBe(0)
  }
})

test('日付と範囲を保存し、対策と記録から直接開始できる', () => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date(2026, 10, 30, 12))
  launch()
  fireEvent.click(button('あとで'))
  fireEvent.click(button('10分'))
  fireEvent.click(screen.getByText('定期テスト'))
  fireEvent.change(screen.getByLabelText('テスト日'), { target: { value: '2026-12-02' } })
  fireEvent.change(screen.getByLabelText('範囲'), { target: { value: '4' } })
  expect(readCourse().study).toMatchObject({ goal: 10, exam: '2026-12-02', focus: 4 })
  screen.getByText(/テストまで 2日 · 1日2レッスン/)
  fireEvent.click(button('対策 · 微分'))
  screen.getByText('1/20')
  fireEvent.click(button('ホームに戻る'))
  fireEvent.click(button('記録'))
  screen.getByText('学習記録')
  fireEvent.click(button('再診断'))
  screen.getByText('1/12')
})

test('集計RPC未適用でも診断とレッスンが動き、送信項目は匿名の数値と端末IDのみ', () => {
  vi.stubEnv('VITE_SUPABASE_URL', 'https://example.test')
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'test')
  const request = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 404 }))
  vi.stubGlobal('fetch', request)
  const id = crypto.randomUUID()
  localStorage.setItem('ke-sangame:ranking-device', id)
  launch()
  screen.getByText(/端末ID・累計レッスン完了数・連続日数/)
  fireEvent.click(button('診断を始める'))
  fireEvent.keyDown(document.body, { key: 'Escape' })
  fireEvent.click(button('四則演算 型を覚える'))
  fireEvent.click(button('開始 +10 XP'))
  const zero = button('0')
  const confirm = button('確定')
  for (let i = 0; i < 20; i++) {
    fireEvent.click(zero)
    fireEvent.click(confirm)
  }
  expect(readCourse().study.days[0].count).toBe(1)
  const bodies = (rpc: string) => request.mock.calls
    .filter(([url]) => String(url).endsWith('/' + rpc))
    .map(([, options]) => JSON.parse(String(options?.body)))
  expect(bodies('record_diagnosis_start')).toEqual([{ p_device_id: id }])
  expect(bodies('record_education_day')).toEqual([
    { p_device_id: id, p_lessons: 0, p_streak: 0 },
    { p_device_id: id, p_lessons: 1, p_streak: 0 },
  ])
})

test('先のレッスンだけを完了しても、旧進捗を残し未着手分を完了にしない', () => {
  const course = readCourse()
  course.steps[0] = 1
  saveCourse(course)
  launch()
  button('四則演算 型を覚える 完了')
  fireEvent.click(button('積分 混ぜる'))
  fireEvent.click(button('開始 +10 XP'))
  for (let i = 0; i < 20; i++) {
    fireEvent.keyDown(document.body, { key: '0' })
    fireEvent.keyDown(document.body, { key: 'Enter' })
  }
  expect(readCourse().finished).toEqual([0, 17])
  cleanup()
  launch()
  button('積分 混ぜる 完了')
  expect(button('積分 型を覚える').getAttribute('aria-current')).toBe('step')
  button('積分 速くする')
})
