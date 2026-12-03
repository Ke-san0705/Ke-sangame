import { huntPowerPerKo, type HuntEnemy } from './monsterHunt'

export const crowdedHuntCount = 48

const travelAt = (progress: number) => progress * (2 - progress)

export function createHuntFlights(enemies: readonly HuntEnemy[], power: number, reduced: boolean) {
  const strength = power / (power + huntPowerPerKo * Math.max(1, enemies.length))
  const crowded = enemies.length >= crowdedHuntCount
  const samplesPerArc = crowded ? 4 : 8
  return enemies.map((enemy) => {
    // Distribute angles and speeds consistently for the frozen end-of-round field.
    // Dense fields need different heights even for enemies spawned in the same lane.
    const variation = crowded ? (enemy.id * 53 % 101) / 100 : (enemy.id * 37 % 97) / 96
    const inward = enemy.x < 50 ? 1 : -1
    const direction = crowded ? -inward : inward
    const duration = reduced ? 200 : Math.round(1_750 + strength * 2_150 + variation * 300)
    const edgeRoom = direction < 0 ? enemy.x - 6 : 94 - enemy.x
    const travel = crowded
      ? edgeRoom * (0.30 + strength * 0.38)
      : Math.min(edgeRoom, (12 + strength * 34) * (0.65 + variation * 0.35))
    const height = (10 + strength * 28) * (crowded ? 0.40 + variation * 0.60 : 1 - variation * 0.25)
    const meters = (8 + power * 1.8) * (0.65 + variation * 0.35)
    const keyframes: Keyframe[] = [{ opacity: 1, easing: 'ease-out' }, { opacity: 0.35 }]

    if (!reduced) {
      keyframes.length = 0
      let offset = 0
      let arcDuration = 0.45
      let arcHeight = height
      const bounces = 2 + enemy.id % 3
      for (let arc = 0; arc <= bounces; arc++) {
        // Sample each parabola up front so playback only interpolates transforms.
        for (let step = 0; step <= samplesPerArc; step++) {
          if (arc > 0 && step === 0) continue
          const t = step / samplesPerArc
          const progress = offset + t * arcDuration
          const x = direction * travel * travelAt(progress)
          const y = -4 * arcHeight * t * (1 - t)
          keyframes.push({
            offset: progress,
            translate: `calc(-50% + ${x}vw) calc(-100% + ${y}dvh)`,
            rotate: `${direction * 720 * progress}deg`,
          })
        }
        offset += arcDuration
        arcDuration *= 0.55
        arcHeight *= 0.35
      }
      keyframes.push({
        offset: 1,
        translate: `calc(-50% + ${direction * travel}vw) -100%`,
        rotate: `${direction * 790}deg`,
      })
    }

    return { duration, meters, keyframes }
  })
}

export function huntFlightCounters(flights: ReturnType<typeof createHuntFlights>, elapsed: number) {
  let ko = 0
  let distance = 0
  for (const { duration, meters } of flights) {
    const progress = Math.max(0, Math.min(1, elapsed / duration))
    if (progress === 1) ko++
    distance = Math.max(distance, meters * travelAt(progress))
  }
  return { ko, distance: Math.floor(distance) }
}
