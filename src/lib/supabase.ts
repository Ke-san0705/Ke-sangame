const deviceKey = 'ke-sangame:ranking-device'

export function supabaseConfig() {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim().replace(/\/+$/, '')
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
  return url && key ? { url, key } : null
}

export function getDeviceId() {
  let deviceId = localStorage.getItem(deviceKey)
  if (!deviceId) {
    deviceId = crypto.randomUUID()
    localStorage.setItem(deviceKey, deviceId)
  }
  return deviceId
}
