import { useEffect, useState } from 'react'

type State = 'idle' | 'available' | 'downloading' | 'ready' | 'error'

export function useUpdate() {
  const [state, setState] = useState<State>('idle')
  const [version, setVersion] = useState('')
  const [percent, setPercent] = useState(0)
  const [error, setError] = useState('')
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    if (!window.api?.onUpdateAvailable) return
    const unsubs = [
      window.api.onUpdateAvailable(({ version }) => { setVersion(version); setState('available') }),
      window.api.onUpdateProgress(p => { setPercent(p); setState('downloading') }),
      window.api.onUpdateReady(() => setState('ready')),
      // A failed check (offline, GitHub busy) isn't worth a banner; a failed download is.
      window.api.onUpdateError(msg => { setError(msg.split('\n')[0].slice(0, 120)); setState(s => s === 'downloading' ? 'error' : s) }),
    ]
    // Asked for here rather than at startup, so the answer can't come before this is listening.
    window.api.checkForUpdate()
    return () => unsubs.forEach(u => u())
  }, [])

  return {
    state: dismissed ? 'idle' as const : state, version, percent, error,
    download: () => { setState('downloading'); window.api.downloadUpdate() },
    restart: () => window.api.installUpdate(),
    dismiss: () => setDismissed(true),
  }
}
