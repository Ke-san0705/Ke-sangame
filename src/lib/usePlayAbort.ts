import { useEffect, useEffectEvent } from 'react'

export type PlayAbortReason = 'hidden' | 'blur'

export function usePlayAbort(onAbort: (reason: PlayAbortReason) => void) {
  const abort = useEffectEvent(onAbort)

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) abort('hidden')
    }
    const handleBlur = () => abort('blur')
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('blur', handleBlur)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('blur', handleBlur)
    }
  }, [])
}
