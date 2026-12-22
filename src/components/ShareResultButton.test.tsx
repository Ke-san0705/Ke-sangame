import { readFileSync } from 'node:fs'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ShareResultButton } from './ShareResultButton'

const url = 'https://ke-san0705.github.io/Ke-sangame/'
const text = '計算無双「スコアアタック」123 pt'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function clickShare(apis: Record<string, unknown>) {
  vi.stubGlobal('navigator', apis)
  render(<ShareResultButton mode="scoreAttack" score="123 pt" />)
  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: '結果を共有' }))
  })
}

test('shares only the result and canonical URL', async () => {
  const share = vi.fn()
  await clickShare({ share })
  expect(share).toHaveBeenCalledWith({ text, url })
})

test.each([
  {},
  { share: vi.fn(), canShare: () => false },
  { share: vi.fn().mockRejectedValue(new Error('blocked')) },
])('copies when native sharing is unavailable %#', async (apis) => {
  const writeText = vi.fn()
  await clickShare({ ...apis, clipboard: { writeText } })
  expect(writeText).toHaveBeenCalledWith(`${text} ${url}`)
  expect(screen.getByRole('button').textContent).toContain('コピーしました')
})

test('cancelling leaves the clipboard untouched', async () => {
  const share = vi.fn().mockRejectedValue(new DOMException('', 'AbortError'))
  const writeText = vi.fn()
  await clickShare({ share, clipboard: { writeText } })
  expect(writeText).not.toHaveBeenCalled()
})

test('reports unavailable clipboard', async () => {
  await clickShare({})
  expect(screen.getByRole('button').textContent).toContain('コピーできませんでした')
})

test('metadata and crawler files use the shared project URL', () => {
  const doc = new DOMParser().parseFromString(readFileSync('index.html', 'utf8'), 'text/html')
  expect(doc.querySelector('link[rel=canonical]')?.getAttribute('href')).toBe(url)
  expect(doc.querySelector('meta[name=description]')?.getAttribute('content')).toBeTruthy()
  expect(doc.querySelector('meta[property="og:url"]')?.getAttribute('content')).toBe(url)
  expect(doc.querySelector('meta[name="twitter:card"]')?.getAttribute('content')).toBe('summary')
  expect(JSON.parse(doc.querySelector('script[type="application/ld+json"]')!.textContent!))
    .toMatchObject({ '@type': 'WebApplication', url })
  expect(readFileSync('public/robots.txt', 'utf8')).toContain(`Sitemap: ${url}sitemap.xml`)
  expect(readFileSync('public/sitemap.xml', 'utf8')).toContain(`<loc>${url}</loc>`)
})
