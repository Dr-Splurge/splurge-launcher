// Popups about library apps: the card menu, tags, playlists an app is in.
import { useState } from 'react'
import { errorText, recomps } from '../api'
import { ask, askText, confirm, hide, install, play, remove, rename, run, Sheet, showError, showToast, uninstall } from '../actions'
import { canInstall, catalogUrl, portName, projectUrl } from '../format'
import { members } from '../match'
import { getState, hasUpdate, setDiscover, useStore } from '../store'
import { artwork } from './Artwork'
import { newPlaylist } from './Playlists'
import { pcItems } from '../pc'
import { appTabs } from '../nav'
import { Button } from './ui'
import type { CatalogApp, Entry, Playlist } from '../types'

export const field = 'rounded-lg border border-white/10 bg-surface-dark px-3 py-2 text-sm text-white focus:border-accent'
export const Toggle = ({ on, ...props }: { on: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) =>
  <button type="button" aria-pressed={on} {...props} className={`rounded-full px-3 py-1 text-xs font-semibold ${on ? 'bg-accent text-white' : 'bg-white/10 text-gray-300 hover:bg-white/15'}`} />

export type MenuItem = [string, (() => unknown) | false | undefined]
export async function menu(title: string, items: MenuItem[]) {
  const shown = items.filter(i => i[1]) as [string, () => unknown][]
  const chosen = await ask<() => unknown>(done => (
    <Sheet title={title} actions={<Button onClick={() => done()}>Close</Button>}>
      <div className="grid grid-cols-2 gap-1.5">
        {shown.map(([label, action]) => <Button key={label} className="!justify-start" onClick={() => done(action)}>{label}</Button>)}
      </div>
    </Sheet>
  ))
  if (chosen) setTimeout(chosen) // after the menu has given the focus back
}

export function appMenu(entry: Entry, extra: MenuItem[] = [], openPage?: () => void) {
  const slug = entry.app?.slug
  return menu(portName(entry), [
    ['Play', !!entry.installed && !entry.running && (() => play(entry.key))],
    ['Stop', entry.running && (() => confirm(`Stop ${portName(entry)}?`, 'Anything it has not saved is lost.', 'Stop', true).then(yes => yes && run(recomps.stopApp(entry.key))))],
    ['Update', hasUpdate(entry) && !!slug && (() => install(slug, { releaseId: entry.update!.releaseId }))],
    ['App page', openPage],
    ['README', !!slug && openPage && (() => { appTabs.set(slug, 'About'); openPage() })],
    ['Player reports', !!slug && openPage && (() => { appTabs.set(slug, 'Player reports'); openPage() })],
    ['Project page', (!!slug || !!entry.source) && (() => openProject(entry.source, slug))],
    ['Open folder', !!entry.installed && (() => run(recomps.openFolder(entry.key)))],
    ['Playlists…', () => appPlaylists([entry])],
    ['Tags…', () => editTags([entry])],
    ['Artwork…', () => artwork(entry.key)],
    ['Rename…', () => rename(entry)],
    ['File filter…', !!entry.source && (() => fileFilter(entry))],
    ['Set version…', (entry.kind === 'folder' || entry.kind === 'local') && (async () => {
      const v = await askText('Which version is this?', 'Version', entry.installed?.version)
      if (v !== undefined) await run(recomps.setVersion(entry.key, v))
    })],
    ...pcItems(entry),
    ...extra,
    ['Hide', !entry.hidden && (() => hide([entry]))],
    ['Unhide', entry.hidden && (() => run(recomps.setMeta(entry.key, { hidden: false })))],
    ['Uninstall…', !!entry.installed && entry.kind !== 'local' && entry.kind !== 'folder' && (() => uninstall(entry))],
    ['Remove from library…', (!entry.installed || entry.kind === 'local' || entry.kind === 'folder') && (() => remove(entry))],
  ])
}

export const allTags = (library: Entry[]) => [...new Set(library.flatMap(e => e.tags ?? []))].sort((a, b) => a.localeCompare(b))

function Tags({ keys, done }: { keys: string[]; done: () => void }) {
  const library = useStore(s => s.library)
  const [value, setValue] = useState('')
  const entries = library.filter(e => keys.includes(e.key))
  const have = allTags(entries)
  const others = allTags(library).filter(t => !have.includes(t) && t.toLowerCase().includes(value.trim().toLowerCase()))
  const change = async (next: (tags: string[]) => string[]) => {
    for (const e of entries) if (!(await run(recomps.setMeta(e.key, { tags: next(e.tags ?? []) })))) return
  }
  const add = (tag: string) => { if (tag.trim()) { change(t => [...t, tag.trim()]); setValue('') } }
  return (
    <Sheet title={entries.length === 1 ? `Tags for ${portName(entries[0])}` : `Tags for ${entries.length} apps`} actions={<Button onClick={done}>Done</Button>}>
      <div className="flex min-h-[1.75rem] flex-wrap gap-1.5">
        {have.map(t => <Toggle key={t} on aria-label={`Remove tag ${t}`} onClick={() => change(all => all.filter(x => x !== t))}>{t} ×</Toggle>)}
        {!have.length && <span className="text-muted">No tags yet.</span>}
      </div>
      <form className="flex gap-2" onSubmit={e => { e.preventDefault(); add(value) }}>
        <input value={value} maxLength={50} onChange={e => setValue(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(value) } }} placeholder="New tag" aria-label="New tag" className={`${field} min-w-0 flex-1`} />
        <Button type="submit" kind="primary">Add</Button>
      </form>
      {others.length > 0 && <div className="flex flex-wrap gap-1.5">{others.slice(0, 30).map(t => <Toggle key={t} on={false} onClick={() => add(t)}>+ {t}</Toggle>)}</div>}
    </Sheet>
  )
}
export const editTags = (entries: Entry[]) => ask(done => <Tags keys={entries.map(e => e.key)} done={() => done()} />)

function ManageTags({ done }: { done: () => void }) {
  const library = useStore(s => s.library)
  const [editing, setEditing] = useState<{ tag: string; name?: string }>() // no name: asking to delete
  const rename = async (from: string, to: string | null) => { if (await run(recomps.renameTag(from, to))) setEditing(undefined) }
  return (
    <Sheet title="Your tags" actions={<Button onClick={done}>Done</Button>}>
      {!allTags(library).length && <p>No tags yet. Add them from an app's menu.</p>}
      {allTags(library).map(tag => (
        <div key={tag} className="flex items-center gap-2">
          {editing?.tag === tag && editing.name !== undefined ? <>
            <input autoFocus value={editing.name} maxLength={50} aria-label="Tag name" onChange={e => setEditing({ tag, name: e.target.value })}
              onKeyDown={e => { if (e.key === 'Enter' && editing.name!.trim()) rename(tag, editing.name!.trim()) }} className={`${field} min-w-0 flex-1`} />
            <Button kind="primary" onClick={() => editing.name!.trim() && rename(tag, editing.name!.trim())}>Save</Button>
          </> : <>
            <span className="min-w-0 flex-1 truncate text-white">{tag} <span className="text-xs text-muted">{library.filter(e => e.tags?.includes(tag)).length}</span></span>
            <Button onClick={() => setEditing({ tag, name: tag })}>Rename</Button>
            <Button kind={editing?.tag === tag ? 'danger' : 'plain'} onClick={() => (editing?.tag === tag ? rename(tag, null) : setEditing({ tag }))}>
              {editing?.tag === tag ? 'Delete everywhere?' : 'Delete'}
            </Button>
          </>}
        </div>
      ))}
    </Sheet>
  )
}
export const manageTags = () => ask(done => <ManageTags done={() => done()} />)

function InPlaylists({ keys, done }: { keys: string[]; done: (make?: boolean) => void }) {
  const playlists = useStore(s => s.playlists).filter(p => p.kind !== 'followed')
  const library = useStore(s => s.library)
  const toggle = (p: Playlist, all: boolean) => run(recomps.savePlaylist({ ...p, keys: all ? p.keys.filter(k => !keys.includes(k)) : [...new Set([...p.keys, ...keys])] }))
  return (
    <Sheet title="Playlists" actions={<><Button onClick={() => done(true)}>New playlist…</Button><Button kind="primary" onClick={() => done()}>Done</Button></>}>
      {!playlists.length && <p>You have no playlists yet.</p>}
      {playlists.map(p => {
        const all = keys.every(k => p.keys.includes(k))
        // In a smart playlist by its rules, not picked by hand: nothing to untick.
        const auto = !all && p.kind === 'smart' && members(p, library).filter(e => keys.includes(e.key)).length === keys.length
        return (
          <button key={p.id} role="checkbox" aria-checked={all || auto} onClick={() => toggle(p, all)}
            className="flex w-full items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5 text-left hover:bg-accent/25">
            <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${all || auto ? 'border-accent bg-accent' : 'border-white/30'}`}>{(all || auto) && '✓'}</span>
            <span className="min-w-0 flex-1 truncate text-white">{p.name}</span>
            {p.kind === 'smart' && <span className="text-xs text-muted">{auto ? 'by its rules' : 'smart'}</span>}
          </button>
        )
      })}
    </Sheet>
  )
}
export async function appPlaylists(entries: Entry[]) {
  const keys = entries.map(e => e.key)
  if (await ask<boolean>(done => <InPlaylists keys={keys} done={done} />)) setTimeout(() => newPlaylist('manual', keys))
}

async function openProject(source: Entry['source'], slug?: string) {
  if (source) return run(recomps.openLink(source.web))
  try {
    const { data } = await recomps.app(slug!)
    await recomps.openLink(projectUrl(data.project) ?? catalogUrl(slug!))
  } catch (e) { await showError(errorText(e)) }
}
export async function fileFilter(entry: Entry) {
  const filter = await askText('Which files?', 'File name contains', entry.source!.assetFilter, 'Only files whose name contains this are installed. Leave empty for all.')
  if (filter !== undefined) await run(recomps.setSource(entry.key, filter || null))
}

// Hiding from Discover is separate from hiding in the library; Settings has the list.
export function hideApp(apps: Pick<CatalogApp, 'slug' | 'projectName'>[]) {
  const before = getState().discover!.hiddenApps
  setDiscover({ hiddenApps: [...before, ...apps.filter(a => !before.some(b => b.slug === a.slug)).map(a => ({ slug: a.slug, name: a.projectName }))] })
  showToast({ text: apps.length === 1 ? `${apps[0].projectName} is hidden from Discover` : `${apps.length} apps are hidden from Discover`, undo: () => setDiscover({ hiddenApps: before }) })
}
export function hideDeveloper(dev: NonNullable<CatalogApp['developer']>) {
  const before = getState().discover!.hiddenDevs
  if (before.some(d => d.key === dev.key)) return
  if (before.length >= 50) return void showError('50 developers can be hidden at most. Bring one back in Settings first.')
  setDiscover({ hiddenDevs: [...before, dev] })
  showToast({ text: `Apps by ${dev.name} are hidden from Discover`, undo: () => setDiscover({ hiddenDevs: before }) })
}

// The menu of a catalog card outside the library.
export function catalogMenu(app: CatalogApp, entry: Entry | undefined, open: () => void, extra: MenuItem[] = []) {
  const add = () => run(recomps.add(app.slug))
  return menu(app.projectName, [
    ['App page', open],
    ['README', () => { appTabs.set(app.slug, 'About'); open() }],
    ['Player reports', () => { appTabs.set(app.slug, 'Player reports'); open() }],
    ['Project page', () => openProject(entry?.source, app.slug)],
    ['Get', !entry?.installed && canInstall(app) && (() => install(app.slug))],
    ['Add to library', !entry && add],
    ['Add to playlist…', async () => { try { await appPlaylists([entry ?? await recomps.add(app.slug)]) } catch (e) { await showError(errorText(e)) } }],
    ...extra,
    getState().discover!.hiddenApps.some(a => a.slug === app.slug)
      ? ['Show in Discover again', () => setDiscover({ hiddenApps: getState().discover!.hiddenApps.filter(a => a.slug !== app.slug) })]
      : ['Hide from Discover', () => hideApp([app])],
    [`Hide all by ${app.developer?.name.slice(0, 20)}`, !!app.developer && (() => hideDeveloper(app.developer!))],
  ])
}
