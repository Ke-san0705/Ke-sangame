import { Fragment, memo } from 'react'
import katex from 'katex'

export const QuestionExpression = memo(function QuestionExpression({ expression }: { expression: string }) {
  const parts = expression.split('$')
  if (parts.length === 1 || parts.length % 2 === 0) return expression

  return parts.map((part, index) => {
    if (index % 2 === 0) return <Fragment key={index}>{part}</Fragment>

    try {
      const html = katex.renderToString(part, { throwOnError: true, trust: false })
      return <span key={index} dangerouslySetInnerHTML={{ __html: html }} />
    } catch {
      return <Fragment key={index}>{part}</Fragment>
    }
  })
})
