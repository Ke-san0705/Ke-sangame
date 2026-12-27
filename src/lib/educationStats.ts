import { getDeviceId, supabaseConfig } from './supabase'

// #251 と同じく日付はサーバーで JST に固定する。
export async function recordEducation(progress?: { lessons: number; streak: number }) {
  try {
    const config = supabaseConfig()
    if (!config || !navigator.onLine) return
    const rpc = progress ? 'record_education_day' : 'record_diagnosis_start'
    await fetch(`${config.url}/rest/v1/rpc/${rpc}`, {
      method: 'POST',
      headers: {
        apikey: config.key,
        Authorization: `Bearer ${config.key}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        p_device_id: getDeviceId(),
        p_lessons: progress?.lessons,
        p_streak: progress?.streak,
      }),
      signal: AbortSignal.timeout(10_000),
    })
  } catch {
    // 集計は任意。通信やストレージの失敗で学習を止めない。
  }
}
