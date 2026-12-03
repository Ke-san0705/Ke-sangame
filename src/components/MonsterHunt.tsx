import { memo, useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createHuntFlights, huntFlightCounters } from '../lib/huntFlight'
import type { HuntEnemy } from '../lib/monsterHunt'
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
  const reduced = useReducedEffects() || lowPower
  const flights = useMemo(() => createHuntFlights(enemies, power, reduced), [enemies, power, reduced])
  const flightMs = Math.max(0, ...flights.map(({ duration }) => duration))
  const play = useEffectEvent((cue: SoundCue) => onSound?.(cue))
  const complete = useEffectEvent(onComplete)

  useEffect(() => {
    const sprites = field.current!.querySelectorAll<HTMLImageElement>('.hunt-enemy')
    const active: Animation[] = []
    sprites.forEach((sprite, index) => {
      const { duration, keyframes } = flights[index]
      const animation = sprite.animate?.(keyframes, { duration, delay: releaseMs, fill: 'both' })
      if (animation) {
        void animation.finished.catch(() => { /* Cancellation is expected on cleanup. */ })
        active.push(animation)
      }
    })
    animations.current = active
    return () => active.forEach((animation) => animation.cancel())
  }, [flights])

  useEffect(() => {
    if (climax) return
    const start = performance.now()
    play('ultimateGather')
    const impact = window.setTimeout(() => {
      if (flights.length > 0) play('ultimateSlash')
    }, releaseMs)
    const interval = window.setInterval(() => setElapsed(performance.now() - start), counterTickMs)
    const landing = window.setTimeout(() => {
      window.clearInterval(interval)
      setPhase('landed')
    }, releaseMs + flightMs)
    return () => {
      window.clearTimeout(impact)
      window.clearTimeout(landing)
      window.clearInterval(interval)
      play('silence')
    }
  }, [climax, flightMs, flights])

  useEffect(() => {
    if (!climax) return
    const end = window.setTimeout(complete, climaxMs)
    return () => window.clearTimeout(end)
  }, [climax])

  function skip() {
    if (climax || skipped.current) return
    skipped.current = true
    animations.current.forEach((animation) => animation.finish())
    setPhase('skipped')
  }

  const { ko, distance } = huntFlightCounters(flights, climax ? flightMs : elapsed - releaseMs)
  return (
    <main className="hunt-finale" aria-label="一括攻撃" data-mode="monster" data-reduced={reduced}
      data-phase={phase}>
      <div className="hunt-finale-stage" ref={field}>
        <HuntField enemies={enemies} />
        <div className="hunt-release" aria-hidden="true" />
        <div className="hunt-speed-lines" aria-hidden="true" />
      </div>
      <div className="hunt-finale-counters">
        <p className="hunt-distance">飛距離 {distance.toLocaleString('ja-JP')}m</p>
        <p className="hunt-ko" role="status" aria-live={climax ? 'polite' : 'off'}>
          {ko.toLocaleString('ja-JP')}体 KO!
        </p>
      </div>
      {!climax && <button type="button" className="hunt-skip" aria-label="フィナーレをスキップ" onClick={skip} />}
    </main>
  )
}
