import { useEffect, useRef, useState } from 'react'
import type { Download, DownloadProgress } from '../types'

export function Downloads() {
  const [downloads, setDownloads] = useState<Download[]>([])
  const [titles, setTitles] = useState<Record<string, string>>({})
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({})
  const [speed, setSpeed] = useState<Record<string, number>>({})
  const samples = useRef<Record<string, { t: number; bytes: number }>>({})

  useEffect(() => {
    if (!window.api) return
    const refresh = () => {
      window.api.getDownloads().then(setDownloads)
      window.api.getGames().then(games => setTitles(Object.fromEntries(games.map(g => [g.id, g.title]))))
    }
    refresh()

    const unsub1 = window.api.onDownloadProgress(data => {
      setProgress(p => ({ ...p, [data.downloadId]: data }))
      // Speed from the bytes gained over each second or so, smoothed so it doesn't jump around.
      const now = Date.now()
      const last = samples.current[data.downloadId]
      if (!last) samples.current[data.downloadId] = { t: now, bytes: data.downloaded }
      else if (now - last.t >= 1000) {
        const rate = Math.max(0, (data.downloaded - last.bytes) / ((now - last.t) / 1000))
        setSpeed(s => ({ ...s, [data.downloadId]: s[data.downloadId] ? s[data.downloadId] * 0.7 + rate * 0.3 : rate }))
        samples.current[data.downloadId] = { t: now, bytes: data.downloaded }
      }
    })
    const unsub2 = window.api.onDownloadComplete(refresh)
    const unsub3 = window.api.onDownloadError(refresh)
    const unsub4 = window.api.onDownloadStarted(refresh)

    return () => { unsub1?.(); unsub2?.(); unsub3?.(); unsub4?.() }
  }, [])

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B'
    const units = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(1024))
    return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
  }

  if (downloads.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-center">
        <svg className="w-16 h-16 text-muted/30 mb-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1">
          <path strokeLinecap="round" strokeLinejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
        </svg>
        <h2 className="text-xl font-semibold mb-2">No downloads</h2>
        <p className="text-muted">Search for games and start downloading</p>
      </div>
    )
  }

  return (
    <div>
      <h1 className="text-3xl font-bold mb-6">Downloads</h1>
      <div className="space-y-3">
        {downloads.map(dl => {
          const prog = progress[dl.id]
          const percent = prog?.percent ?? (dl.total_bytes > 0 ? Math.round((dl.downloaded_bytes / dl.total_bytes) * 100) : 0)
          const downloaded = prog?.downloaded ?? dl.downloaded_bytes
          const total = prog?.total ?? dl.total_bytes

          return (
            <div key={dl.id} className="bg-surface/80 backdrop-blur rounded-lg p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-medium truncate mr-4">{titles[dl.game_id] || dl.file_path.split(/[/\\]/).pop()}</span>
                <div className="flex items-center gap-2">
                  <StatusBadge status={dl.status} />
                  {dl.status === 'downloading' && (
                    <button onClick={() => window.api.pauseDownload(dl.id)}
                      className="text-sm px-4 py-2 bg-yellow-500/10 text-yellow-400 rounded hover:bg-yellow-500/20 transition-colors">
                      Pause
                    </button>
                  )}
                  {(dl.status === 'paused' || dl.status === 'error') && (
                    <button onClick={() => window.api.resumeDownload(dl.id)}
                      className="text-sm px-4 py-2 bg-green-500/10 text-green-400 rounded hover:bg-green-500/20 transition-colors">
                      Resume
                    </button>
                  )}
                  {dl.status !== 'completed' && (
                    <button onClick={() => window.api.cancelDownload(dl.id)}
                      className="text-sm px-4 py-2 bg-red-500/10 text-red-400 rounded hover:bg-red-500/20 transition-colors">
                      Cancel
                    </button>
                  )}
                  {/* Not while it still waits for "Yes, install it": clearing would take that choice away. */}
                  {dl.status === 'completed' && !dl.ask && !/^(Scanning|Unpacking|Running|Windows Defender)/.test(dl.note || '') && (
                    <button onClick={() => window.api.clearDownload(dl.id).then(() => window.api.getDownloads()).then(setDownloads)}
                      className="text-sm px-4 py-2 bg-surface-light text-muted rounded hover:text-white transition-colors">
                      Clear
                    </button>
                  )}
                </div>
              </div>
              <div className="w-full h-2 bg-surface-dark rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    dl.status === 'completed' ? 'bg-green-500' :
                    dl.status === 'error' ? 'bg-red-500' : 'bg-accent'
                  }`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-muted mt-1">
                <span>{formatBytes(downloaded)} / {formatBytes(total)}</span>
                <span>
                  {dl.status === 'downloading' && speed[dl.id] > 0 && (
                    <>{formatBytes(speed[dl.id])}/s{total > downloaded && <> · {timeLeft((total - downloaded) / speed[dl.id])} left</>} · </>
                  )}
                  {percent}%
                </span>
              </div>
              {dl.error && <p className={`text-xs mt-1 ${dl.status === 'error' ? 'text-red-400' : 'text-muted'}`}>{dl.error}</p>}
              {dl.note && <p className={`text-sm mt-1 ${/^Installed/.test(dl.note) ? 'text-go-hover' : /^Windows Defender/.test(dl.note) ? 'text-red-400' : 'text-muted'}`}>{dl.note}</p>}
              {dl.ask && dl.status === 'completed' && (
                <div className="mt-2 flex gap-2">
                  <button onClick={() => window.api.installDownload(dl.id)}
                    className="text-sm px-4 py-2 bg-go hover:bg-go-hover text-white rounded transition-colors">
                    Yes, install it
                  </button>
                  <button onClick={() => window.api.cancelDownload(dl.id)}
                    className="text-sm px-4 py-2 bg-red-500/10 text-red-400 rounded hover:bg-red-500/20 transition-colors">
                    Delete it
                  </button>
                </div>
              )}
              {dl.note?.startsWith('Windows Defender flagged') && (
                <button onClick={() => window.api.installAnyway(dl.id)}
                  className="mt-2 text-sm px-4 py-2 bg-surface-light hover:bg-red-500/20 text-white rounded transition-colors">
                  Install anyway
                </button>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    downloading: 'bg-accent/10 text-accent',
    paused: 'bg-yellow-500/10 text-yellow-400',
    completed: 'bg-green-500/10 text-green-400',
    error: 'bg-red-500/10 text-red-400',
    pending: 'bg-muted/10 text-muted',
  }
  return (
    <span className={`text-xs px-2 py-0.5 rounded ${colors[status] || colors.pending}`}>
      {status === 'pending' ? 'queued' : status}
    </span>
  )
}

function timeLeft(seconds: number) {
  if (seconds < 90) return `${Math.ceil(seconds)} sec`
  if (seconds < 5400) return `${Math.round(seconds / 60)} min`
  return `${Math.floor(seconds / 3600)} hr ${Math.round((seconds % 3600) / 60)} min`
}
