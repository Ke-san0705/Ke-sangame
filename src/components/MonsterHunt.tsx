import { useMenuNavigation } from '../lib/useMenuNavigation'
import { type CSSProperties, memo, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createHuntFlights, crowdedHuntCount, huntFlightCounters, huntFlightStrength } from '../lib/huntFlight'
import { huntPowerPerKo, type HuntEnemy } from '../lib/monsterHunt'
import type { SoundCue } from '../lib/soundEffects'
import { useReducedEffects } from '../lib/useEffectTimeline'
import './MonsterHunt.css'

const asset = (name: string) => `${import.meta.env.BASE_URL}monsters/${name}.png`

// Settled enemies keep the same coordinates across play ticks.
const HuntSprite = memo(function HuntSprite({ sprite, x, depth, moving }: Omit<HuntEnemy, 'id'> & { moving: boolean }) {
  const y = 43 + depth * 52
  const position = moving ? { '--hunt-x': `${x}cqw`, '--hunt-y': `${y}cqh` } : { left: `${x}%`, top: `${y}%` }
  return (
    <img className="hunt-enemy" src={asset(sprite)} alt="" decoding="async"
      style={{ ...position, scale: 0.45 + depth * 0.78, zIndex: Math.round(depth * 100) } as CSSProperties} />
  )
})

export const HuntField = memo(function HuntField({ enemies, filtered = false }: {
  enemies: readonly HuntEnemy[]
  filtered?: boolean
}) {
  return (
    <div className="hunt-field" aria-hidden="true" data-filtered={filtered}>
      {enemies.map(({ id, sprite, x, depth }) => (
        <HuntSprite key={id} sprite={sprite} x={x} depth={depth} moving={filtered} />
      ))}
      <img className="hunt-hero" src={asset('hero')} alt="" />
    </div>
  )
})

const chargeMs = 1_000
const climaxMs = 650
const reducedClimaxMs = 200
const resultDelayMs = 1_000
const counterTickMs = 50

export function HuntFinale({ enemies, power, lowPower, onSound, onComplete }: {
  enemies: readonly HuntEnemy[]
  power: number
  lowPower: boolean
  onSound?: (cue: SoundCue) => void
  onComplete: () => void
}) {
  const field = useRef<HTMLDivElement>(null)
  const animations = useRef<Animation[]>([])
  const skipped = useRef(false)
  const weakRelease = power < huntPowerPerKo
  const reduced = useReducedEffects() || lowPower || weakRelease
  const [elapsed, setElapsed] = useState(0)
  const [phase, setPhase] = useState<'charge' | 'flight' | 'landed' | 'skipped'>(reduced ? 'flight' : 'charge')
  const climax = phase === 'landed' || phase === 'skipped'
  const strength = huntFlightStrength(power, enemies.length)
  const flights = useMemo(() => createHuntFlights(enemies, power, reduced), [enemies, power, reduced])
  const flightMs = Math.max(0, ...flights.map(({ duration }) => duration))
  const play = useEffectEvent((cue: SoundCue) => onSound?.(cue))
  const complete = useEffectEvent(onComplete)
  const hasEnded = useEffectEvent(() => climax)

  useEffect(() => {
    const sprites = field.current!.querySelectorAll<HTMLImageElement>('.hunt-enemy')
    const active: Animation[] = []
    sprites.forEach((sprite, index) => {
      const { duration, keyframes } = flights[index]
      const animation = sprite.animate?.(keyframes, { duration, fill: 'both' })
      if (animation) {
        if (hasEnded()) animation.finish()
        else animation.pause()
        void animation.finished.catch(() => { /* Cancellation is expected on cleanup. */ })
        active.push(animation)
      }
    })
    animations.current = active
    return () => active.forEach((animation) => animation.cancel())
  }, [flights])

  useEffect(() => {
    if (phase !== 'charge') return
    if (!reduced) play('ultimateGather')
    const release = window.setTimeout(() => setPhase('flight'), reduced ? 0 : chargeMs)
    return () => {
      window.clearTimeout(release)
      play('silence')
    }
  }, [phase, reduced])

  useEffect(() => {
    if (phase !== 'flight') return
    animations.current.forEach((animation) => animation.play())
    const start = performance.now()
    if (!reduced) play('ultimateSlash')
    const interval = reduced ? undefined : window.setInterval(() => setElapsed(performance.now() - start), counterTickMs)
    const landing = window.setTimeout(() => setPhase('landed'), flightMs)
    return () => {
      window.clearTimeout(landing)
      window.clearInterval(interval)
      if (!reduced) play('silence')
    }
  }, [phase, flights, flightMs, reduced])

  useEffect(() => {
    if (!climax) return
    const climaxDuration = reduced && phase === 'landed' ? reducedClimaxMs : climaxMs
    const end = window.setTimeout(complete, climaxDuration + resultDelayMs)
    return () => window.clearTimeout(end)
  }, [climax, phase, reduced])

  function skip() {
    if (climax || skipped.current) return
    skipped.current = true
    animations.current.forEach((animation) => animation.finish())
    setPhase('skipped')
  }

  const menuRef = useMenuNavigation({ initial: '.hunt-skip' })
  const { ko, distance } = huntFlightCounters(flights, climax ? flightMs : elapsed)
  return (
    <main ref={menuRef} className="hunt-finale" aria-label="一括攻撃" data-mode="monster" data-reduced={reduced}
      data-phase={phase} data-crowded={enemies.length >= crowdedHuntCount}
      style={{
        '--hunt-charge-duration': `${chargeMs}ms`,
        '--hunt-charge-shake': `${1 + strength * 2}px`,
        '--hunt-release-shake': `${4 + strength * 20}px`,
        '--hunt-flash-opacity': 0.4 + strength * 0.55,
        '--hunt-lines-opacity': 0.35 + strength * 0.6,
      } as CSSProperties}>
      <div className="hunt-finale-stage" ref={field}>
        <HuntField enemies={enemies} />
        {!reduced && phase === 'charge' && (
          <div className="hunt-charge" aria-hidden="true">
            <div className="hunt-charge-aura" />
            {[0, 1, 2].map((wave) => (
              <div key={wave} className="hunt-charge-rays" style={{ '--hunt-wave': wave } as CSSProperties} />
            ))}
          </div>
        )}
        <div className="hunt-release" aria-hidden="true" />
        <div className="hunt-speed-lines" aria-hidden="true" />
      </div>
      {phase !== 'charge' && (
        <div className="hunt-finale-counters">
          {!reduced && <p className="hunt-distance">飛距離 {distance.toLocaleString('ja-JP')}m</p>}
          <p className="hunt-ko" role="status" aria-live={climax ? 'polite' : 'off'}>
            {ko.toLocaleString('ja-JP')}体 KO!
          </p>
        </div>
      )}
      <button type="button" className="hunt-skip" aria-label="フィナーレをスキップ"
        aria-disabled={climax} tabIndex={climax ? -1 : 0} onClick={skip} />
    </main>
  )
}
