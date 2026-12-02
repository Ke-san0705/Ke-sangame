import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { HuntEnemy } from '../lib/monsterHunt'
import type { SoundCue } from '../lib/soundEffects'
import { useReducedEffects } from '../lib/useEffectTimeline'
import './MonsterHunt.css'

const asset = (name: string) => `${import.meta.env.BASE_URL}monsters/${name}.png`

export function HuntField({ enemies, koCount = 0, striking = false, filtered = false }: {
  enemies: readonly HuntEnemy[]
  koCount?: number
  striking?: boolean
  filtered?: boolean
}) {
  return (
    <div className="hunt-field" aria-hidden="true" data-filtered={filtered} data-striking={striking}>
      {enemies.map(({ id, sprite, x, depth }, index) => (
        <img key={id} className="hunt-enemy" src={asset(sprite)} alt="" decoding="async"
          data-defeated={index < koCount}
          style={{ left: `${x}%`, top: `${43 + depth * 52}%`, scale: 0.45 + depth * 0.78, zIndex: Math.round(depth * 100) }} />
      ))}
      <img className="hunt-hero" src={asset('hero')} alt="" />
      {striking && <div className="hunt-shockwave" />}
    </div>
  )
}

const gatherMs = 600
const strikeMs = 1_400
const aftermathMs = 850
const counterTickMs = 50

export function HuntFinale({ enemies, koCount, lowPower, onSound, onComplete }: {
  enemies: readonly HuntEnemy[]
  koCount: number
  lowPower: boolean
  onSound?: (cue: SoundCue) => void
  onComplete: () => void
}) {
  const [elapsed, setElapsed] = useState(0)
  const completed = useRef(false)
  const reduced = useReducedEffects() || lowPower
  const play = useEffectEvent((cue: SoundCue) => onSound?.(cue))

  function finish() {
    if (completed.current) return
    completed.current = true
    onComplete()
  }

  const complete = useEffectEvent(finish)

  useEffect(() => {
    const start = performance.now()
    play('ultimateGather')
    const impact = window.setTimeout(() => {
      if (koCount > 0) play('ultimateSlash')
    }, gatherMs)
    const interval = window.setInterval(() => setElapsed(performance.now() - start), counterTickMs)
    const end = window.setTimeout(complete, gatherMs + strikeMs + aftermathMs)
    return () => {
      window.clearTimeout(impact)
      window.clearTimeout(end)
      window.clearInterval(interval)
      play('silence')
    }
  }, [koCount])

  const progress = Math.min(1, Math.max(0, (elapsed - gatherMs) / strikeMs))
  const count = Math.min(koCount, Math.ceil(koCount * progress))
  const striking = koCount > 0 && elapsed >= gatherMs
  return (
    <main className="hunt-finale" aria-label="一括攻撃" data-reduced={reduced}
      data-phase={elapsed < gatherMs ? 'gather' : 'strike'}>
      <HuntField enemies={enemies} koCount={count} striking={striking} />
      <p className="hunt-ko" role="status" aria-live={progress === 1 ? 'polite' : 'off'}>
        {count.toLocaleString('ja-JP')} K.O.
      </p>
      <button type="button" className="hunt-skip" onClick={finish}>スキップ</button>
    </main>
  )
}
