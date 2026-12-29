// Playlists: the side panel or top row, and the popups that make, edit, share and import them.
import { useState, type DragEvent, type ReactNode } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { ask, confirm, run, Sheet, showError } from '../../recomps/actions'
import { useStore } from '../../recomps/store'
import { FilterFields } from './Filters'
import { menu } from './menus'
import { Badge, Button, Field } from '../../ui'
import type { LibraryFilter, Playlist } from '../../recomps/types'

export const move = <T,>(list: T[], item: T, to: number) => {
  const rest = list.filter(x => x !== item)
  rest.splice(Math.max(0, Math.min(to, rest.length)), 0, item)
  return rest
}
// Drag to reorder; the menus have the same as commands.
export const dragSort = (id: string, ids: string[], save: (next: string[]) => void) => ({
  draggable: true,
  onDragStart: (e: DragEvent) => e.dataTransfer.setData('text/recomps', id),
  onDragOver: (e: DragEvent) => { if (e.dataTransfer.types.includes('text/recomps')) e.preventDefault() },
  onDrop: (e: DragEvent) => {
    const from = e.dataTransfer.getData('text/recomps')
    if (from !== id && ids.includes(from)) { e.preventDefault(); save(move(ids, from, ids.indexOf(id))) }
  },
})

function PlaylistForm({ playlist, kind, keys, filter, done }: { playlist?: Playlist; kind: 'manual' | 'smart'; keys: string[]; filter?: LibraryFilter; done: (p?: Playlist) => void }) {
  const library = useStore(s => s.library)
  const [name, setName] = useState(playlist?.name ?? '')
  const [rules, setRules] = useState<LibraryFilter>(playlist?.filter ?? filter ?? {})
  const smart = (playlist?.kind ?? kind) === 'smart'
  const save = async () => {
    if (!name.trim()) return
    try { done(await recomps.savePlaylist({ ...(playlist ?? { kind, keys }), name, filter: smart ? rules : undefined })) }
    catch (e) { await showError(errorText(e)) }
  }
  return (
    <div className="p-playlists contents"><Sheet title={playlist ? `Edit ${playlist.name}` : smart ? 'New smart playlist' : 'New playlist'}
      actions={<><Button onClick={() => done()}>Cancel</Button><Button kind="main" onClick={save}>Save</Button></>}>
      <Field data-autofocus value={name} maxLength={100} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); save() } }}
        placeholder="Name" aria-label="Name" className="w-full" />
      {smart && <>
        <p>Apps that match all of these are in it. You can also add apps by hand.</p>
        <Field value={rules.text ?? ''} onChange={e => setRules({ ...rules, text: e.target.value || undefined })} placeholder="Name contains" aria-label="Name contains" className="w-full" />
        <FilterFields value={rules} library={library} onChange={setRules} />
      </>}
    </Sheet></div>
  )
}
export const newPlaylist = (kind: 'manual' | 'smart', keys: string[] = [], filter?: LibraryFilter) =>
  ask<Playlist>(done => <PlaylistForm kind={kind} keys={keys} filter={filter} done={done} />)
export const editPlaylist = (p: Playlist) => ask<Playlist>(done => <PlaylistForm playlist={p} kind="manual" keys={[]} done={done} />)

function Paste({ title, label, submit, work, done }: { title: string; label: string; submit: string; work: (text: string) => Promise<ReactNode | void>; done: () => void }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<ReactNode>()
  const go = async () => {
    if (!text.trim() || busy) return
    setBusy(true); setNote(undefined)
    try { const result = await work(text.trim()); if (result) setNote(result); else done() }
    catch (e) { setNote(<span><Badge tone="bad" className="!inline !whitespace-normal">{errorText(e)}</Badge></span>) }
    setBusy(false)
  }
  return (
    <div className="p-playlists contents"><Sheet title={title} actions={<><Button onClick={done}>Close</Button><Button kind="main" onClick={go}>{busy ? 'Working…' : submit}</Button></>}>
      <Field data-autofocus value={text} onChange={e => setText(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); go() } }}
        placeholder={label} aria-label={label} className="w-full" />
      <div role="status">{note}</div>
    </Sheet></div>
  )
}
const follow = () => ask(done => <Paste title="Follow a list" label="List link or short name" submit="Follow" done={() => done()} work={async t => { await recomps.followList(t) }} />)
const importCode = () => ask(done => <Paste title="Import a playlist" label="Paste a playlist code" submit="Import" done={() => done()} work={async t => {
  const { playlist, missing } = await recomps.importPlaylist(t)
  return `Imported "${playlist.name}".${missing ? ` ${missing} app${missing > 1 ? 's' : ''} could not be added.` : ''}`
}} />)

export const addPlaylist = () => menu('Add a playlist', [
  ['New playlist…', () => newPlaylist('manual')],
  ['New smart playlist…', () => newPlaylist('smart')],
  ['Follow a list link…', follow],
  ['Import a code…', importCode],
])

function Share({ code, done }: { code: string; done: () => void }) {
  const [status, setStatus] = useState('Copying…')
  const copy = () => navigator.clipboard.writeText(code).then(() => setStatus('Copied. Paste it to a friend.'), () => setStatus('Could not copy: select the code and copy it yourself.'))
  useState(copy)
  return (
    <div className="p-playlists contents"><Sheet title="Share this playlist" actions={<><Button onClick={copy}>Copy</Button><Button kind="main" data-autofocus onClick={done}>Done</Button></>}>
      <span className="ui-field w-full break-all"><textarea readOnly value={code} rows={4} aria-label="Playlist code" onFocus={e => e.currentTarget.select()} className="w-full" /></span>
      <p role="status">{status}</p>
    </Sheet></div>
  )
}
export async function sharePlaylist(p: Playlist) {
  try {
    const code = await recomps.sharePlaylist(p.id)
    await ask(done => <Share code={code} done={() => done()} />)
  } catch (e) { await showError(errorText(e)) }
}

export async function deletePlaylist(p: Playlist) {
  if (await confirm(`Delete ${p.name}?`, <p>{p.kind === 'followed' ? 'You stop following this list.' : 'The playlist is deleted.'} The apps stay in your library.</p>, 'Delete', true))
    await run(recomps.deletePlaylist(p.id))
}

export function playlistMenu(p: Playlist, playlists: Playlist[]) {
  const ids = playlists.map(x => x.id), at = ids.indexOf(p.id)
  const to = (i: number) => () => run(recomps.orderPlaylists(move(ids, p.id, i)))
  return menu(p.name, [
    [p.kind === 'smart' ? 'Edit rules…' : 'Rename…', p.kind !== 'followed' && (() => editPlaylist(p))],
    ['Share…', () => sharePlaylist(p)],
    ['Move earlier', at > 0 && to(at - 1)],
    ['Move later', at < ids.length - 1 && to(at + 1)],
    ['Delete…', () => deletePlaylist(p)],
  ])
}

export interface View { id: string; label: string; count: number }
export function PlaylistNav({ top, views, lists, at, open }: { top: boolean; views: View[]; lists: (View & { playlist: Playlist })[]; at: string; open: (id: string) => void }) {
  const playlists = lists.map(l => l.playlist), ids = playlists.map(p => p.id)
  const item = (v: View, p?: Playlist) => (
    <button key={v.id} data-focus-id={`view:${v.id}`} onClick={() => open(v.id)} aria-pressed={at === v.id}
      {...(p && dragSort(p.id, ids, next => run(recomps.orderPlaylists(next))))}
      onContextMenu={p && (e => { e.preventDefault(); playlistMenu(p, playlists) })}
      data-state={at === v.id ? 'selected' : undefined} className={`ui-row !flex-nowrap justify-between !gap-2 ${top ? 'shrink-0 px-3 py-1.5' : 'w-full px-3 py-1.5 text-left'}`}>
      <span className="truncate">{v.label}</span><span className="text-xs ui-row-note tabular-nums">{v.count}</span>
    </button>
  )
  const plus = <Button kind="quiet" className="shrink-0 !px-2 !py-1" aria-label="Add a playlist" onClick={addPlaylist}>+{top ? ' Playlist' : ''}</Button>
  if (top) return <div className="p-playlists scrollbar-hide -mx-1 mb-2 flex items-center gap-1 overflow-x-auto p-1">{views.map(v => item(v))}<span aria-hidden="true" className="ui-row-note mx-1 shrink-0">|</span>{lists.map(l => item(l, l.playlist))}{plus}</div>
  return (
    <aside className="p-playlists w-44 shrink-0">
      <div className="sticky top-4 max-h-[calc(100vh-9rem)] space-y-0.5 overflow-y-auto p-1">
        {views.map(v => item(v))}
        <div className="!mt-4 flex items-center justify-between pl-3 text-xs font-semibold uppercase tracking-wider ui-row-note">Playlists{plus}</div>
        {lists.map(l => item(l, l.playlist))}
      </div>
    </aside>
  )
}
