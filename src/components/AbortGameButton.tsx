import './AbortGameButton.css'

export function AbortGameButton({ onAbort }: { onAbort: () => void }) {
  return <button type="button" className="abort-game" onClick={onAbort}>中断</button>
}
