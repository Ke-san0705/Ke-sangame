import { useState } from 'react'
import { presentations, type GamePresentation } from '../lib/gameMode'

const url = 'https://ke-san0705.github.io/Ke-sangame/'

export function ShareResultButton({ mode, score }: { mode: GamePresentation | 'daily', score: string }) {
  const [status, setStatus] = useState('')
  const text = `計算無双「${mode === 'daily' ? 'デイリー' : presentations[mode]}」${score}`

  async function share() {
    setStatus('')
    try {
      if (navigator.share && (navigator.canShare?.({ text, url }) ?? true)) {
        await navigator.share({ text, url })
        return
      }
    } catch (error) {
      // Cancelling the share sheet should leave the clipboard untouched.
      if (error instanceof Error && error.name === 'AbortError') return
    }

    try {
      await navigator.clipboard.writeText(`${text} ${url}`)
      setStatus('コピーしました')
    } catch {
      setStatus('コピーできませんでした')
    }
  }

  return (
    <button type="button" className="result-back result-share" onClick={share} aria-label="結果を共有" aria-live="polite">
      結果を共有{status && `（${status}）`}
    </button>
  )
}
