import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { App } from './App'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

function launch() {
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { standalone: true }))
  render(<App />)
}

const button = (name: string | RegExp) => screen.getByRole('button', { name })

test('アプリのパスは全ステージを選択でき、開始後に戻れる', () => {
  launch()
  const names = ['繰り上がり・繰り下がり', '九九の逆算', '2桁×1桁', '分数・小数の変換', '割合の入口', '混合']
  expect(document.activeElement).toBe(button(names[1]))
  fireEvent.keyDown(document.body, { key: 'Enter' })
  screen.getByText('準備中')
  fireEvent.keyDown(document.body, { key: 'Escape' })
  names.forEach((name, i) => {
    const node = button(new RegExp('^' + (i + 1) + ' '))
    expect(node.textContent).toBe(String(i + 1))
    fireEvent.click(node)
    expect(node.getAttribute('aria-pressed')).toBe('true')
    expect(Boolean(screen.queryByText('自動化済み'))).toBe(i === 0)
    fireEvent.click(button(name))
    screen.getByRole('heading', { name })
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
