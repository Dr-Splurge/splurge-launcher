import { useEffect, useRef, useState } from 'react'

interface Entry { name: string; isDir: boolean; size: number | null }

const formatSize = (b: number | null) => {
  if (b == null) return ''
  if (b < 1024) return `${b} B`
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`
  return `${(b / 1024 ** 3).toFixed(1)} GB`
}

const icon = (e: Entry) => e.isDir ? '📁' : /\.(exe|bat|sh|cmd)$/i.test(e.name) ? '⚙️' : /\.(zip|rar|7z|tar|gz)$/i.test(e.name) ? '📦' : '📄'

export function FileBrowser({ root, onClose }: { root: string; onClose: () => void }) {
  const [cwd, setCwd] = useState(root)
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    setLoading(true)
    window.api.listFolder(cwd).then(e => { setEntries(e); setLoading(false) })
  }, [cwd])
  // Keeps a controller inside this window: each folder starts on its first row.
  useEffect(() => { if (!loading) (box.current?.querySelector<HTMLElement>('[data-row]') ?? box.current?.querySelector('button'))?.focus() }, [loading, cwd])

  const sep = root.includes('\\') ? '\\' : '/'
  const parent = cwd !== root ? cwd.slice(0, Math.max(cwd.lastIndexOf('/'), cwd.lastIndexOf('\\'))) || root : null

  const navigate = (name: string) => setCwd(cwd + sep + name)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" data-gamepad-trap ref={box}
      onKeyDown={e => { if (e.key === 'Escape') parent ? setCwd(parent) : onClose() }}>
      <div className="bg-surface-dark border border-white/10 rounded-xl w-full max-w-2xl max-h-[80vh] flex flex-col m-4">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 shrink-0">
          <h2 className="text-sm font-semibold truncate flex-1">{cwd}</h2>
          <button onClick={() => window.api.openFolder(cwd)}
            className="px-3 py-1.5 text-xs rounded-lg border border-white/10 hover:bg-surface-light transition-colors">
            Open in File Manager
          </button>
          <button onClick={onClose}
            className="px-3 py-1.5 text-xs rounded-lg border border-white/10 hover:bg-red-500/20 hover:text-red-300 transition-colors">
            Close
          </button>
        </div>

        {/* File list */}
        <div className="flex-1 overflow-y-auto p-2 space-y-0.5">
          {parent && (
            <button data-row onClick={() => setCwd(parent)}
              className="flex items-center gap-3 w-full px-3 py-2 rounded-lg text-left hover:bg-white/5 transition-colors">
              <span className="text-base w-6 text-center">⬆️</span>
              <span className="text-sm text-muted">..</span>
            </button>
          )}
          {loading ? (
            <p className="text-sm text-muted px-3 py-4 text-center">Loading…</p>
          ) : entries.length === 0 ? (
            <p className="text-sm text-muted px-3 py-4 text-center">Empty folder</p>
          ) : entries.map(e => (
            <button key={e.name} data-row
              onClick={() => e.isDir ? navigate(e.name) : undefined}
              className={`flex items-center gap-3 w-full px-3 py-2 rounded-lg text-left transition-colors ${e.isDir ? 'hover:bg-white/5 cursor-pointer' : 'opacity-70 cursor-default'}`}>
              <span className="text-base w-6 text-center">{icon(e)}</span>
              <span className="text-sm truncate flex-1">{e.name}</span>
              {e.size != null && <span className="text-xs text-muted shrink-0">{formatSize(e.size)}</span>}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
