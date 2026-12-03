import { huntPowerPerKo, type HuntEnemy } from './monsterHunt'

const travelAt = (progress: number) => progress * (2 - progress)

export function createHuntFlights(enemies: readonly HuntEnemy[], power: number, reduced: boolean) {
  const strength = power / (power + huntPowerPerKo * Math.max(1, enemies.length))
  return enemies.map((enemy) => {
    // Distribute angles and speeds consistently for the frozen end-of-round field.
    const variation = (enemy.id * 37 % 97) / 96
    const direction = enemy.x < 50 ? 1 : -1
    const duration = reduced ? 240 : Math.round(1_750 + strength * 2_150 + variation * 300)
    const travel = (12 + strength * 34) * (0.65 + variation * 0.35)
    const height = (10 + strength * 28) * (0.75 + (1 - variation) * 0.25)
    const meters = (8 + power * 1.8) * (0.65 + variation * 0.35)
    const keyframes: Keyframe[] = [{ opacity: 1 }, { opacity: 0.35 }]

    if (!reduced) {
      keyframes.length = 0
      let offset = 0
      let arcDuration = 0.45
      let arcHeight = height
      const bounces = 2 + enemy.id % 3
      for (let arc = 0; arc <= bounces; arc++) {
        // Sample each parabola once so the browser only interpolates transforms during playback.
        for (let step = 0; step <= 8; step++) {
          if (arc > 0 && step === 0) continue
          const t = step / 8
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
