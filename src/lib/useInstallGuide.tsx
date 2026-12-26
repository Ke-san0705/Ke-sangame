import { useEffect, useState } from 'react'

interface InstallPrompt extends Event {
  prompt(): Promise<void>
}

export function standalone() {
  return window.matchMedia?.('(display-mode: standalone)').matches ||
    ('standalone' in navigator && navigator.standalone === true)
}

export function useInstallGuide() {
  const [installed, setInstalled] = useState(standalone)
  const [offer, setOffer] = useState<InstallPrompt | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const capture = (event: Event) => {
      event.preventDefault()
      setOffer(event as InstallPrompt)
      setFailed(false)
    }
    const finish = () => {
      setInstalled(true)
      setOffer(null)
    }
    window.addEventListener('beforeinstallprompt', capture)
    window.addEventListener('appinstalled', finish)
    return () => {
      window.removeEventListener('beforeinstallprompt', capture)
      window.removeEventListener('appinstalled', finish)
    }
  }, [])

  if (installed) return null
  if (offer) {
    const install = async () => {
      setOffer(null)
      try {
        await offer.prompt()
      } catch {
        setFailed(true)
      }
    }
    return <button className="install-guide" type="button" onClick={install}>インストール</button>
  }
  if (failed) return <p className="install-guide" role="status">インストールできませんでした</p>
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) {
    return (
      <details className="install-guide">
        <summary>ホーム画面に追加</summary>
        Safariの共有 →「ホーム画面に追加」→「追加」
      </details>
    )
  }
  return null
}
