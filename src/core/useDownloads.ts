import { useEffect, useRef, useState } from 'react'
import type { Download, DownloadProgress } from '../types'

export function useDownloads() {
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

  const items = downloads.map(dl => {
    const prog = progress[dl.id]
    const percent = prog?.percent ?? (dl.total_bytes > 0 ? Math.round((dl.downloaded_bytes / dl.total_bytes) * 100) : 0)
    const done = prog?.downloaded ?? dl.downloaded_bytes
    const total = prog?.total ?? dl.total_bytes
    const rate = dl.status === 'downloading' && speed[dl.id] > 0 ? speed[dl.id] : 0
    return {
      dl, title: titles[dl.game_id] || dl.file_path.split(/[/\\]/).pop(), percent, done, total, speed: rate,
      eta: rate && total > done ? (total - done) / rate : null,
      // Not while it still waits for "Yes, install it": clearing would take that choice away.
      clearable: dl.status === 'completed' && !dl.ask && !/^(Scanning|Unpacking|Running|Windows Defender)/.test(dl.note || ''),
    }
  })

  return {
    items,
    pause: (id: string) => window.api.pauseDownload(id),
    resume: (id: string) => window.api.resumeDownload(id),
    cancel: (id: string) => window.api.cancelDownload(id),
    clear: (id: string) => window.api.clearDownload(id).then(() => window.api.getDownloads()).then(setDownloads),
    install: (id: string) => window.api.installDownload(id),
    installAnyway: (id: string) => window.api.installAnyway(id),
  }
}
