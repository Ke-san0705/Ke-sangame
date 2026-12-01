import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { QuestionExpression } from './QuestionExpression'

afterEach(cleanup)

test('日本語を保ち、有効な数式を描画して無効な数式をテキストで表示する', () => {
  const { container } = render(<QuestionExpression expression={'式 $x^2$ と $\\invalidCommand$ の値'} />)

  const math = container.querySelector('.katex')
  expect(math?.querySelector('annotation')?.textContent).toBe('x^2')
  expect(math?.querySelector('msup')).not.toBeNull()
  expect(container.firstChild?.textContent).toBe('式 ')
  expect(container.lastChild?.textContent).toBe(' の値')
  expect(container.textContent).toContain(' と \\invalidCommand の値')
  expect(container.querySelectorAll('.katex')).toHaveLength(1)
})

test.each(['長方形 面積24cm²', '式 $x^2 の値'])('数式の区切りがそろっていない問題文をそのまま表示する (%s)', (expression) => {
  const { container } = render(<QuestionExpression expression={expression} />)

  expect(container.textContent).toBe(expression)
  expect(container.querySelector('.katex')).toBeNull()
})
