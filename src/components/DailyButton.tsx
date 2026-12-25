import { useEffect, useState } from 'react'
import { dailyStatus } from '../lib/daily'
import { getScoreAttackDay } from '../lib/scoreAttack'

function currentStatus() {
  return dailyStatus(getScoreAttackDay())
}

export function DailyButton({ onStart }: { onStart: () => void }) {
  const [{ score, streak }, setStatus] = useState(currentStatus)
  useEffect(() => {
    let timer: number
    function refresh() {
      setStatus(currentStatus())
      window.clearTimeout(timer)
      const midnight = Date.parse(getScoreAttackDay() + 'T00:00:00+09:00') + 86_400_000
      timer = window.setTimeout(refresh, midnight - Date.now())
    }
    refresh()
    window.addEventListener('storage', refresh)
    window.addEventListener('focus', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('focus', refresh)
    }
  }, [])
  return (
    <button type="button" className="daily-button" onClick={onStart}>
      <strong>デイリーチャレンジ</strong> 連続{streak}日
      <span>四則 Lv.3・60秒 {score === undefined ? '初回のみ記録' : score + ' pt・練習する'}</span>
    </button>
  )
}
