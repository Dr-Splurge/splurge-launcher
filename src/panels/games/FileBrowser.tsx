import { useEffect, useRef, useState } from 'react'
import { Button, Dialog, Icon, type IconName } from '../../ui'
import { useReturnFocus } from '../shared/useReturnFocus'

interface Entry { name: string; isDir: boolean; size: number | null }

const formatSize = (b: number | null) => {
  if (b == null) return ''
  if (b < 1024) return `${b} B`
  if (b < 1024 ** 2) return `${(b / 1024).toFixed(1)} KB`
  if (b < 1024 ** 3) return `${(b / 1024 ** 2).toFixed(1)} MB`
  return `${(b / 1024 ** 3).toFixed(1)} GB`
}

const icon = (e: Entry): IconName => e.isDir ? 'folder' : /\.(exe|bat|sh|cmd)$/i.test(e.name) ? 'terminal' : /\.(zip|rar|7z|tar|gz)$/i.test(e.name) ? 'storage' : 'file'

export function FileBrowser({ root, onClose }: { root: string; onClose: () => void }) {
  const [cwd, setCwd] = useState(root)
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  useReturnFocus()

  useEffect(() => {
    setLoading(true)
    window.api.listFolder(cwd).then(e => { setEntries(e); setLoading(false) })
  }, [cwd])
  // Each folder starts on its first row.
  useEffect(() => { if (!loading) (box.current?.querySelector<HTMLElement>('[data-row]') ?? box.current?.querySelector('button'))?.focus() }, [loading, cwd])

  const sep = root.includes('\\') ? '\\' : '/'
  const parent = cwd !== root ? cwd.slice(0, Math.max(cwd.lastIndexOf('/'), cwd.lastIndexOf('\\'))) || root : null

  return (
    <Dialog wide label="Files" onClose={onClose}>
      {/* Escape and B go up a folder first. */}
      <div ref={box} className="p-file-browser flex flex-col gap-2"
        onKeyDown={e => { if (e.key === 'Escape' && parent) { e.stopPropagation(); setCwd(parent) } }}>
        <div className="flex items-center gap-3">
          <h2 className="min-w-0 flex-1 truncate">{cwd}</h2>
          <Button size="small" onClick={() => window.api.openFolder(cwd)}>Open in File Manager</Button>
          <Button size="small" onClick={onClose}>Close</Button>
        </div>
        <div className="flex flex-col">
          {parent && (
            <button type="button" data-row onClick={() => setCwd(parent)} className="ui-row p-file w-full text-left">
              <Icon name="chevronUp" /><span className="flex-1">..</span>
            </button>
          )}
          {loading ? <p>Loading…</p> : entries.length === 0 ? <p>Empty folder</p> : entries.map(e => (
            <button key={e.name} type="button" data-row aria-disabled={!e.isDir || undefined} onClick={() => { if (e.isDir) setCwd(cwd + sep + e.name) }} className="ui-row p-file w-full text-left">
              <Icon name={icon(e)} />
              <span className="min-w-0 flex-1 truncate">{e.name}</span>
              {e.size != null && <span>{formatSize(e.size)}</span>}
            </button>
          ))}
        </div>
      </div>
    </Dialog>
  )
}
