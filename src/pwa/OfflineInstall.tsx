import { useEffect, useState } from 'react'

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function OfflineInstall() {
  const [ready, setReady] = useState(false)
  const [failed, setFailed] = useState(false)
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null)
  const [installed, setInstalled] = useState(
    () => window.matchMedia('(display-mode: standalone)').matches,
  )

  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    let active = true
    const onPrompt = (event: Event) => {
      event.preventDefault()
      setPrompt(event as InstallPrompt)
    }
    const onInstalled = () => {
      setInstalled(true)
      setPrompt(null)
    }
    window.addEventListener('beforeinstallprompt', onPrompt)
    window.addEventListener('appinstalled', onInstalled)
    navigator.serviceWorker
      .register(import.meta.env.BASE_URL + 'sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => {
        if (active) setReady(true)
      })
      .catch(() => {
        if (active) setFailed(true)
      })
    return () => {
      active = false
      window.removeEventListener('beforeinstallprompt', onPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return null

  return (
    <div className="mx-2.5 my-3 space-y-2 rounded-xl border border-ink-700 bg-pastel-mint p-3">
      <h2 className="text-xs font-semibold text-vector-500">Offline access</h2>
      <p role="status" className="text-xs leading-relaxed text-ink-300">
        {failed
          ? 'Offline setup failed. Reload while online to try again.'
          : ready
            ? 'Ready to use offline.'
            : 'Preparing files for offline use…'}
        {ready &&
          !prompt &&
          !installed &&
          ' To install, look for Install or Add to Home Screen in your browser menu.'}
      </p>
      {prompt && !installed && (
        <button
          type="button"
          className="min-h-10 rounded-lg bg-laser-500 px-3 text-xs font-semibold text-white"
          onClick={async () => {
            setPrompt(null)
            try {
              const result = await prompt.prompt()
              if (result.outcome === 'accepted') setInstalled(true)
            } catch {
              // The browser menu remains available if a prompt expires.
            }
          }}
        >
          Install LaserSlicer
        </button>
      )}
    </div>
  )
}
