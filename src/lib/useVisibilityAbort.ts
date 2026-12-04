import { useEffect, useEffectEvent } from 'react'

export function useVisibilityAbort(onHide: () => void) {
  const handleHide = useEffectEvent(onHide)

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) handleHide()
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange)
  }, [])
}
