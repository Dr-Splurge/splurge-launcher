// Choosing a file or folder with a controller, where the system's chooser can't be used.
import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { errorText, recomps, setChooser } from '../../recomps/api'
import { Button, Badge } from '../../ui'
import { Toggle } from './menus'
import { getState } from '../../recomps/store'
import { isTv } from '../../recomps/tv/entry'

interface Want { folder: boolean; extensions?: string[]; title: string; done: (path: string | null) => void }
let want: Want | null = null
const listeners = new Set<() => void>()
const set = (next: Want | null) => { want = next; listeners.forEach(l => l()) }

const browseFor = (folder: boolean, title: string, extensions?: string[]) => new Promise<string | null>(resolve => {
  const from = document.activeElement as HTMLElement | null
  want?.done(null)
  set({ folder, title, extensions, done: path => { set(null); setTimeout(() => from?.focus()); resolve(path) } })
})

// TV mode, a controller in use, or the Deck: our own browser instead of the system's.
setChooser(async (method, args) => {
  if (!isTv(location.hash.slice(1)) && !document.documentElement.dataset.gamepad && !window.api?.deck) return true
  let folder = method === 'pickFolder' || method === 'pickSavePlace' || method === 'pickSyncPlace', title = 'Choose a folder', extensions: string[] | undefined
  if (method === 'pickImage') { title = 'Choose a picture'; extensions = ['png', 'jpg', 'jpeg', 'webp', 'gif'] }
  if (method === 'pickProgram') { title = 'Choose a program'; extensions = /Linux/.test(navigator.userAgent) ? undefined : ['exe'] }
  if (method === 'setupPick') {
    const slot = (await recomps.setup(args[0] as string)).slots.find(s => s.id === args[1])
    folder = slot?.kind === 'folder'
    title = slot?.label ?? title
    extensions = folder ? undefined : slot?.extensions
  }
  if (method === 'relocate') {
    folder = getState().library.find(e => e.key === args[0])?.kind !== 'local'
    title = folder ? "Where is the app's folder now?" : 'Where is the program now?'
  }
  const path = await browseFor(folder, title, extensions)
  if (path === null) return false
  await recomps.browsePick(path)
  return true
})

let showHidden = false // kept while the app is open
let lastFolder: string | null = null // where the last choice was made
type Listing = Awaited<ReturnType<typeof recomps.browse>>

function Browser({ folder, title, extensions, done }: Want) {
  const [at, setAt] = useState(lastFolder)
  const [list, setList] = useState<Listing>()
  const [error, setError] = useState('')
  const [hidden, setHidden] = useState(showHidden)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true
    recomps.browse(at, extensions, hidden).then(l => { if (live) { setList(l); setError('') } }, e => { if (live) { if (at !== null && at === lastFolder) { lastFolder = null; setAt(null) } else setError(errorText(e)) } })
    return () => { live = false }
  }, [at, hidden]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { box.current?.querySelector<HTMLElement>('[data-row], button')?.focus() }, [list, error])

  const top = at === null
  const full = (name: string) => top ? name : `${list!.path.replace(/[\\/]$/, '')}${list!.path.includes('\\') ? '\\' : '/'}${name}`
  const up = () => (top ? done(null) : setAt(error ? null : list?.parent ?? null))
  const choose = (path: string) => { lastFolder = at; done(path) }
  const row = (key: string, label: string, mark: string, onClick: () => void) => (
    <button key={key} data-row onClick={onClick} className="flex w-full items-center gap-3 rounded-lg ui-row px-4 py-2 text-left [scroll-margin:1rem]">
      <span className="w-16 shrink-0 text-xs uppercase ui-row-note">{mark}</span><span className="min-w-0 flex-1 break-all">{label}</span>
    </button>
  )

  return (
    <div data-gamepad-trap className="p-browser ui-backdrop fixed inset-0 z-[55] flex items-center justify-center p-6"
      onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); up() } }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} data-wide className="ui-dialog !outline-none flex max-h-full w-full flex-col p-5">
        <h2 className="text-lg font-bold">{title}</h2>
        <p className="mb-3 break-all text-sm ui-row-note">{top ? 'Places' : list?.path}</p>
        {error && <p role="alert" className="mb-2"><Badge tone="bad" className="!inline !whitespace-normal">{error}</Badge></p>}
        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto p-1">
          {!top && row('..', 'Up one folder', 'Back', up)}
          {!error && list?.dirs.map(name => row(name, name, top ? 'Place' : 'Folder', () => setAt(full(name))))}
          {!error && !folder && list?.files.map(name => row(name, name, 'File', () => choose(full(name))))}
          {!error && list && !top && !list.dirs.length && (folder || !list.files.length) && <p className="px-4 py-2 text-sm ui-row-note">{folder ? 'No folders in here.' : 'Nothing fitting in here.'}</p>}
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Toggle on={hidden} onClick={() => setHidden(showHidden = !hidden)}>Show hidden folders</Toggle>
          <span className="flex-1" />
          <Button onClick={() => done(null)}>Cancel</Button>
          {folder && !top && !error && list && <Button kind="main" onClick={() => choose(list.path)}>Use this folder</Button>}
        </div>
      </div>
    </div>
  )
}

export function BrowserHost() {
  const open = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => want)
  // Last in the page, so it is drawn over, and holds the pad for, the popup that asked (welcome, game files).
  return open && createPortal(<Browser {...open} />, document.body)
}
