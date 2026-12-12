import { useEffect, useState } from 'react'

type State = 'idle' | 'available' | 'downloading' | 'ready' | 'error'

export function UpdateBanner() {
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

  if (dismissed || state === 'idle') return null

  return (
    <div className="mx-4 mb-2 px-4 py-2.5 rounded-lg bg-accent/15 border border-accent/30 flex items-center gap-3 text-sm">
      <svg className="w-4 h-4 text-accent flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
      </svg>

      {state === 'available' && (
        <>
          <span className="flex-1">Version <strong>{version}</strong> is available!</span>
          <button onClick={() => { setState('downloading'); window.api.downloadUpdate() }}
            className="px-3 py-1 bg-accent hover:bg-accent-hover rounded text-xs font-medium transition-colors">
            Update
          </button>
          <button onClick={() => setDismissed(true)} className="text-muted hover:text-white text-xs">Later</button>
        </>
      )}

      {state === 'downloading' && (
        <>
          <span className="flex-1">Downloading update... {percent}%</span>
          <div className="w-32 h-1.5 bg-surface rounded-full overflow-hidden">
            <div className="h-full bg-accent transition-all" style={{ width: `${percent}%` }} />
          </div>
        </>
      )}

      {state === 'ready' && (
        <>
          <span className="flex-1">Update ready! Restart to install.</span>
          <button onClick={() => window.api.installUpdate()}
            className="px-3 py-1 bg-go hover:bg-go-hover rounded text-xs font-medium transition-colors">
            Restart Now
          </button>
          <button onClick={() => setDismissed(true)} className="text-muted hover:text-white text-xs">Later</button>
        </>
      )}

      {state === 'error' && (
        <>
          <span className="flex-1 text-muted">Update failed{error ? `: ${error}` : ''}</span>
          <button onClick={() => setDismissed(true)} className="text-muted hover:text-white text-xs">Dismiss</button>
        </>
      )}
    </div>
  )
}
