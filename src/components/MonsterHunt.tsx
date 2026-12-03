import { memo, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createHuntFlights, crowdedHuntCount, huntFlightCounters } from '../lib/huntFlight'
import { huntPowerPerKo, type HuntEnemy } from '../lib/monsterHunt'
import type { SoundCue } from '../lib/soundEffects'
import { useReducedEffects } from '../lib/useEffectTimeline'
import './MonsterHunt.css'

const asset = (name: string) => `${import.meta.env.BASE_URL}monsters/${name}.png`

export const HuntField = memo(function HuntField({ enemies, filtered = false }: {
  enemies: readonly HuntEnemy[]
  filtered?: boolean
}) {
  return (
    <div className="hunt-field" aria-hidden="true" data-filtered={filtered}>
      {enemies.map(({ id, sprite, x, depth }) => (
        <img key={id} className="hunt-enemy" src={asset(sprite)} alt="" decoding="async"
          style={{ left: `${x}%`, top: `${43 + depth * 52}%`, scale: 0.45 + depth * 0.78, zIndex: Math.round(depth * 100) }} />
      ))}
      <img className="hunt-hero" src={asset('hero')} alt="" />
    </div>
  )
})

const releaseMs = 240
const climaxMs = 650
const reducedClimaxMs = 200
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
  const [elapsed, setElapsed] = useState(0)
  const [phase, setPhase] = useState<'flight' | 'landed' | 'skipped'>('flight')
  const climax = phase !== 'flight'
  const weakRelease = power < huntPowerPerKo
  const reduced = useReducedEffects() || lowPower || weakRelease
  const releaseDelay = reduced ? 0 : releaseMs
  const flights = useMemo(() => createHuntFlights(enemies, power, reduced), [enemies, power, reduced])
  const flightMs = Math.max(0, ...flights.map(({ duration }) => duration))
  const play = useEffectEvent((cue: SoundCue) => onSound?.(cue))
  const complete = useEffectEvent(onComplete)

  useEffect(() => {
    const sprites = field.current!.querySelectorAll<HTMLImageElement>('.hunt-enemy')
    const active: Animation[] = []
    sprites.forEach((sprite, index) => {
      const { duration, keyframes } = flights[index]
      const animation = sprite.animate?.(keyframes, { duration, delay: releaseDelay, fill: 'both' })
      if (animation) {
        void animation.finished.catch(() => { /* Cancellation is expected on cleanup. */ })
        active.push(animation)
      }
    })
    animations.current = active
    return () => active.forEach((animation) => animation.cancel())
  }, [flights, releaseDelay])

  useEffect(() => {
    if (climax) return
    const start = performance.now()
    const impact = reduced ? undefined : window.setTimeout(() => play('ultimateSlash'), releaseDelay)
    if (!reduced) play('ultimateGather')
    const interval = reduced ? undefined : window.setInterval(() => setElapsed(performance.now() - start), counterTickMs)
    const landing = window.setTimeout(() => {
      window.clearInterval(interval)
      setPhase('landed')
    }, releaseDelay + flightMs)
    return () => {
      window.clearTimeout(impact)
      window.clearTimeout(landing)
      window.clearInterval(interval)
      if (!reduced) play('silence')
    }
  }, [climax, flightMs, reduced, releaseDelay])

  useEffect(() => {
    if (!climax) return
    const end = window.setTimeout(complete, reduced && phase === 'landed' ? reducedClimaxMs : climaxMs)
    return () => window.clearTimeout(end)
  }, [climax, phase, reduced])

  function skip() {
    if (climax || skipped.current) return
    skipped.current = true
    animations.current.forEach((animation) => animation.finish())
    setPhase('skipped')
  }

  const { ko, distance } = huntFlightCounters(flights, climax ? flightMs : elapsed - releaseDelay)
  return (
    <main className="hunt-finale" aria-label="一括攻撃" data-mode="monster" data-reduced={reduced}
      data-phase={phase} data-crowded={enemies.length >= crowdedHuntCount}>
      <div className="hunt-finale-stage" ref={field}>
        <HuntField enemies={enemies} />
        <div className="hunt-release" aria-hidden="true" />
        <div className="hunt-speed-lines" aria-hidden="true" />
      </div>
      <div className="hunt-finale-counters">
        {!reduced && <p className="hunt-distance">飛距離 {distance.toLocaleString('ja-JP')}m</p>}
        <p className="hunt-ko" role="status" aria-live={climax ? 'polite' : 'off'}>
          {ko.toLocaleString('ja-JP')}体 KO!
        </p>
      </div>
      <button type="button" className="hunt-skip" aria-label="フィナーレをスキップ"
        aria-disabled={climax} tabIndex={climax ? -1 : 0} onClick={skip} />
    </main>
  )
}
