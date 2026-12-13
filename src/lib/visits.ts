import { getScoreAttackDay } from './scoreAttack'
import { getDeviceId, supabaseConfig } from './supabase'

const recordedDayKey = 'ke-sangame:visit-recorded-day'

export async function recordVisitAndGetToday(): Promise<number | null> {
  try {
    const config = supabaseConfig()
    if (!config || !navigator.onLine) return null

    const rpc = (name: string, params: Record<string, string>) =>
      fetch(`${config.url}/rest/v1/rpc/${name}`, {
        method: 'POST',
        headers: {
          apikey: config.key,
          Authorization: `Bearer ${config.key}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(params),
        signal: AbortSignal.timeout(10_000),
      })

    const day = getScoreAttackDay()
    if (localStorage.getItem(recordedDayKey) !== day) {
      const result = await rpc('record_visit', { p_device_id: getDeviceId() })
      if (!result.ok) return null
      localStorage.setItem(recordedDayKey, day)
    }

    const stats = await rpc('get_visit_stats', {})
    if (!stats.ok) return null
    const { today } = await stats.json()
    return Number.isSafeInteger(today) && today >= 0 ? today : null
  } catch {
    // Storage and the analytics RPCs are optional.
    return null
  }
}
