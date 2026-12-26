import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { errorText, recomps } from './api'
import { entryFor, getState, hasUpdate, waitForJob } from './store'
import { gameFiles } from './components/GameFiles'
import { bytes, computerName, portName } from './format'
import { Button, Spinner } from './components/ui'
import type { Entry, InstallOptions, SaveBackup } from './types'

// One question at a time, shown inside the app (never alert/confirm/prompt).
type Render = (done: (value?: any) => void) => ReactNode
let current: { render: Render; done: (value?: any) => void; wide?: boolean; from?: HTMLElement | null } | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

let toast: { text: string; undo?: () => void } | null = null
let toastTimer: ReturnType<typeof setTimeout>
export function showToast(next: typeof toast) {
  clearTimeout(toastTimer)
  toast = next
  emit()
  if (next) toastTimer = setTimeout(() => showToast(null), 8000)
}

export function ask<T>(render: Render, wide?: boolean): Promise<T | undefined> {
  // A replacing question returns the focus to where the first one was asked from.
  const from = current?.from ?? document.activeElement as HTMLElement | null
  current?.done()
  return new Promise(resolve => {
    const mine: NonNullable<typeof current> = {
      render, wide, from, done: value => {
        resolve(value)
        if (current !== mine) return // already replaced
        current = null
        emit()
        setTimeout(() => { if (!current) from?.focus() })
      },
    }
    current = mine
    emit()
  })
}

export function Dialogs() {
  const dialog = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => current)
  const { pathname } = useLocation()
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => () => current?.done(), [pathname])
  useEffect(() => {
    const el = box.current
    ;(el?.querySelector<HTMLElement>('[data-autofocus]') ?? el?.querySelector<HTMLElement>('input, button'))?.focus()
  }, [dialog])
  // A popup that changes step loses the focused button: give the focus to the new content.
  useEffect(() => {
    const el = box.current
    if (!el) return
    const seen = new MutationObserver(() => {
      if (document.activeElement === document.body) (el.querySelector<HTMLElement>('[data-autofocus]') ?? el.querySelector<HTMLElement>('button:not([disabled]), input, select'))?.focus()
    })
    seen.observe(el, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
    return () => seen.disconnect()
  }, [dialog])
  const note = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => toast)
  const undo = note && (
    <div className="fixed bottom-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/15 bg-surface px-4 py-2 text-sm shadow-2xl" role="status">
      {note.text}{note.undo && <Button onClick={() => { showToast(null); note.undo!() }}>Undo</Button>}
    </div>
  )
  if (!dialog) return undo || null
  return (
    <div data-gamepad-trap className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-6"
      onKeyDown={e => {
        if (e.key === 'Escape') { e.stopPropagation(); dialog.done() }
        if (e.key === 'Tab') { // keep Tab inside the popup
          const items = [...box.current!.querySelectorAll<HTMLElement>('button:not([disabled]), input, select, textarea, [tabindex="0"]')]
          const edge = e.shiftKey ? items[0] : items[items.length - 1]
          if (document.activeElement === edge) { e.preventDefault(); (e.shiftKey ? items[items.length - 1] : items[0])?.focus() }
        }
      }}
      onMouseDown={e => { if (e.target === e.currentTarget) dialog.done() }}>
      <div ref={box} role="dialog" aria-modal="true" className={`w-full ${dialog.wide ? 'max-w-4xl' : 'max-w-xl'} max-h-full overflow-y-auto rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl`}>
        {dialog.render(dialog.done)}
      </div>
    </div>
  )
}

export function Sheet({ title, children, actions }: { title: string; children?: ReactNode; actions: ReactNode }) {
  return (
    <>
      <h2 className="text-lg font-bold break-words">{title}</h2>
      {children && <div className="mt-2 space-y-2 text-sm text-gray-300 break-words">{children}</div>}
      <div className="mt-5 flex flex-wrap justify-end gap-2">{actions}</div>
    </>
  )
}

export const showError = (message: string, title = 'That did not work') =>
  ask(done => <Sheet title={title} actions={<Button onClick={() => done()}>OK</Button>}><p className="whitespace-pre-wrap">{message}</p></Sheet>)

export const confirm = (title: string, message: ReactNode, yes: string, danger = false) =>
  ask<boolean>(done => (
    <Sheet title={title} actions={<>
      <Button data-autofocus onClick={() => done(false)}>Cancel</Button>
      <Button kind={danger ? 'danger' : 'primary'} onClick={() => done(true)}>{yes}</Button>
    </>}>{message}</Sheet>
  ))

export const pick = (title: string, items: { id: string; label: string; note?: string }[], empty = 'No programs were found in this folder.') =>
  ask<string>(done => (
    <Sheet title={title} actions={<Button onClick={() => done()}>Cancel</Button>}>
      {items.length === 0 && <p>{empty}</p>}
      {items.map(i => (
        <button key={i.id} onClick={() => done(i.id)} className="flex w-full items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5 text-left hover:bg-accent/25">
          <span className="min-w-0 flex-1 break-all text-white">{i.label}</span>
          {i.note && <span className="shrink-0 text-xs text-muted">{i.note}</span>}
        </button>
      ))}
    </Sheet>
  ))

// Runs a call and shows what went wrong, if anything did.
export async function run(work: Promise<unknown>): Promise<boolean> {
  try { await work; return true } catch (e) { await showError(errorText(e)); return false }
}

// The job id once the download is queued; false when nothing was started.
export async function install(slug: string, opts: InstallOptions = {}): Promise<string | false> {
  try {
    // With several apps folders, a first install asks which.
    if (!opts.dir && !entryFor(getState().library, { slug, catalogId: slug })?.installed) {
      const { appsDir, extraAppsDirs } = await recomps.settings()
      if (extraAppsDirs.length) {
        const dir = await pick('Install to', [...new Set([appsDir, ...extraAppsDirs])].map(d => ({ id: d, label: d, note: d === appsDir ? 'default' : undefined })))
        if (!dir) return false
        opts = { ...opts, dir }
      }
    }
    const r = await recomps.install(slug, opts)
    if (r.ok) return r.jobId
    if (r.reason === 'choose') {
      const assetId = await pick('Which file should be installed?', r.assets.map(a => ({ id: a.id, label: a.filename, note: `${a.os} · ${a.architecture} · ${bytes(a.size)}` })))
      return assetId ? install(slug, { ...opts, assetId }) : false
    }
    if (r.reason === 'confirm') {
      return (await confirm('Install this anyway?', <p className="whitespace-pre-wrap">{r.message}</p>, 'Install anyway'))
        ? install(slug, { ...opts, releaseId: r.releaseId, assetId: r.assetId, confirmed: true }) : false
    }
    if (r.reason === 'installer') await installerQuestion(entryFor(getState().library, { slug, catalogId: slug })?.key ?? slug, r)
    else await showError(r.message, 'Could not install')
  } catch (e) { await showError(errorText(e), 'Could not install') }
  return false
}

// A download that is only an installer. It runs on this click or not at all.
async function installerQuestion(key: string, { canRun, file }: { canRun: boolean; file: string }) {
  const choice = await ask<'run' | 'keep'>(done => (
    <Sheet title={canRun ? 'Run the installer?' : 'Keep the installer?'} actions={<>
      <Button data-autofocus onClick={() => done()}>Cancel</Button>
      <Button onClick={() => done('keep')}>Keep the file instead</Button>
      {canRun && <Button kind="primary" onClick={() => done('run')}>Run installer</Button>}
    </>}>
      <p>{canRun ? "This runs the project's own installer. It may put files outside the apps folder and Splurge can't undo that."
        : 'This version only comes as an installer. Splurge never runs an installer for an update: keep the file and run it yourself.'}</p>
      <p className="break-all text-white">{file}</p>
    </Sheet>
  ))
  if (choice === 'keep') await run(recomps.keepInstaller(key))
  if (choice !== 'run') return
  const busy = working('The installer is running…')
  const result = await recomps.runInstaller(key).finally(busy.close)
  if (result.declined) return
  const chosen = await pick('Which program was installed?', [
    ...result.programs.map(p => ({ id: p.path, label: p.label, note: p.path })),
    { id: '?', label: 'Choose the program myself…' }, { id: '', label: "It wasn't installed" },
  ])
  const program = chosen === '?' ? await recomps.pickProgram() : chosen
  if (program) await run(recomps.finishInstaller(key, program))
}

// Several games in one install: asked by name. `askKeep`: offer to remember the answer.
function GameList({ games, askKeep, done }: { games: NonNullable<Entry['games']>; askKeep?: boolean; done: (v?: { exe: string; keep: boolean }) => void }) {
  const [keep, setKeep] = useState(!askKeep)
  return (
    <Sheet title="Which game do you want?" actions={<Button onClick={() => done()}>Cancel</Button>}>
      {games.map(g => (
        <button key={g.exe} onClick={() => done({ exe: g.exe, keep })} className="flex w-full items-center gap-3 rounded-lg bg-white/5 px-3 py-2.5 text-left hover:bg-accent/25">
          <span className="min-w-0 flex-1 break-words text-white">{g.name}</span>
          <span className="shrink-0 text-xs text-muted">{g.exe.split('/').pop()}</span>
        </button>
      ))}
      {askKeep && <button role="checkbox" aria-checked={keep} onClick={() => setKeep(!keep)} className="flex items-center gap-2 rounded px-1 py-1">
        <span className={`flex h-5 w-5 items-center justify-center rounded border ${keep ? 'border-accent bg-accent' : 'border-white/30'}`}>{keep && '✓'}</span>Remember this one
      </button>}
    </Sheet>
  )
}

// False when nothing was chosen. 'once': set for this start only.
export async function chooseProgram(key: string, programs?: string[], askKeep?: boolean): Promise<boolean | 'once'> {
  try {
    let found = programs ?? await recomps.programs(key)
    // No program was found: any file of the app's own folder that could start it.
    const none = !found.length
    if (none) found = await recomps.appFiles(key)
    const games = getState().library.find(e => e.key === key)?.games?.filter(g => found.includes(g.exe)) ?? []
    let exe: string | undefined, keep = true
    if (games.length > 1) {
      const choice = await ask<{ exe: string; keep: boolean }>(done => <GameList games={games} askKeep={askKeep} done={done} />)
      if (choice) ({ exe, keep } = choice)
    } else exe = await pick(none ? 'No program was found. Which file starts it?' : 'Which program starts it?', found.map(p => ({ id: p, label: p })), "There is no file in this app's folder that can be started.")
    if (!exe || !await run(recomps.setProgram(key, exe))) return false
    return keep || 'once'
  } catch (e) { await showError(errorText(e)); return false }
}

// An update is waiting: ask before starting the old version. False: don't start.
async function offerUpdate(entry: Entry): Promise<boolean> {
  const slug = entry.app?.slug ?? entry.key, { version, releaseId } = entry.update!
  const choice = await ask<'update' | 'only' | 'now' | 'skip'>(done => (
    <Sheet title={`${portName(entry)} has an update`} actions={<>
      <Button onClick={() => done()}>Cancel</Button>
      <Button onClick={() => done('skip')}>Skip this version</Button>
      <Button onClick={() => done('now')}>Play now</Button>
      <Button onClick={() => done('only')}>Update only</Button>
      <Button data-autofocus kind="go" onClick={() => done('update')}>Update and play</Button>
    </>}><p>Version {version} is ready. You have {entry.installed!.version}.</p></Sheet>
  ))
  if (!choice) return false
  if (choice === 'skip') await run(recomps.setEntry(entry.key, { skipVersion: version }))
  if (choice === 'only') { await install(slug, { releaseId }); return false }
  if (choice !== 'update') return true
  const id = await install(slug, { releaseId })
  if (!id) return false
  const job = await waitForJob(id)
  if (job?.state === 'done') return true
  if (job?.state === 'cancelled') return false
  return !!await confirm('The update did not finish', <p>{job?.error ?? 'Something went wrong.'} Your installed version is still there.</p>, 'Play installed version')
}

// The synced saves need a yes, or a folder: show what is on each side and let the user choose. False: don't start.
async function resolveSaves(key: string): Promise<boolean> {
  const state = await recomps.saves(key)
  if (state.sync !== 'conflict' && !state.asks) return true
  const both = state.sync === 'conflict'
  const side = (title: string, b?: SaveBackup) => (
    <div className="min-w-0 flex-1 rounded-lg bg-black/30 p-3">
      <p className="font-bold text-white">{title}</p>
      {b ? <>
        <p>{new Date(b.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</p>
        <p>{computerName(b)}</p>
        <p>{b.version ? `Version ${b.version}` : 'Version unknown'} · {bytes(b.bytes)} · {b.files} file{b.files === 1 ? '' : 's'}</p>
      </> : <p>No details.</p>}
    </div>
  )
  const take = await ask<'ours' | 'theirs' | 'later' | { pick: string }>(done => (
    <Sheet title={both ? 'Which saves do you want to keep?' : 'Use the synced saves?'} actions={<>
      <Button data-autofocus onClick={() => done()}>Cancel</Button>
      <Button onClick={() => done(both ? 'ours' : 'later')}>{both ? 'Use the ones here' : 'Play without them'}</Button>
      {!state.unknown && <Button kind="primary" onClick={() => done('theirs')}>Use the synced ones</Button>}
    </>}>
      <p>{both ? 'The saves on this computer and in the sync folder have both changed. Both are kept as backups.' : 'The sync folder has saves from another computer.'}</p>
      <div className="flex gap-2">{both && side('Here', state.backups.find(b => b.from === 'here'))}{side('Synced', state.theirs)}</div>
      {state.warning && <p className="text-amber-200">{state.warning}</p>}
      {state.unknown?.map(u => <Button key={u.label} className="w-full" onClick={() => done({ pick: u.label })}>Pick the folder for {u.name}…</Button>)}
    </Sheet>
  ))
  if (!take) return false
  if (typeof take === 'object') return await run(recomps.pickSyncPlace(key, take.pick)) && resolveSaves(key)
  try {
    const left = await recomps.resolveSync(key, take)
    if (left) await showError(left, 'About your saves')
    return true
  } catch (e) {
    await showError(errorText(e))
    return false
  }
}

export async function play(key: string, asked = false, admin = false): Promise<void> {
  try {
    const entry = getState().library.find(e => e.key === key)
    // Asked only when the app's updates are "Ask me", or an automatic update of it failed.
    if (!asked && entry && hasUpdate(entry) && (getState().jobs.some(j => j.key === key && j.state === 'error')
      || (entry.updateMode ?? (await recomps.settings()).updateMode) === 'ask') && !await offerUpdate(entry)) return
    const r = await recomps.play(key, admin)
    if (r.ok) return
    if (r.reason === 'needs-admin') {
      if (await confirm('Run as administrator?', <>
        <p>Windows wouldn't start this program. It may need administrator rights; Windows will ask you first.</p>
        <p>Splurge can't tell when it closes, so time played and the save backup after playing are skipped.</p>
        {r.note && <p className="text-amber-200">{r.note}</p>}
      </>, 'Run as administrator')) await play(key, true, true)
    }
    else if (r.reason === 'choose-program') {
      const chosen = await chooseProgram(key, r.programs, true)
      if (chosen) await play(key, true)
      if (chosen === 'once') await run(recomps.setProgram(key, null))
    }
    else if (r.reason === 'needs-file') { if (await gameFiles(key)) await play(key, true) }
    else if (r.reason === 'saves-differ') { if (await resolveSaves(key)) await play(key, true) }
    else await showError(r.message, 'Could not start')
  } catch (e) { await showError(errorText(e), 'Could not start') }
}

const uninstalling = new Set<string>()
// Up at once while the files are looked at or removed. `closed`: the person dismissed it, or another question replaced it.
function working(title: string) {
  let close = () => {}
  const closed = ask(done => { close = () => done(); return <Sheet title={title} actions={<Button onClick={() => done()}>Close</Button>}><Spinner /></Sheet> })
  return { close: () => close(), closed }
}

export async function uninstall(entry: Entry) {
  if (entry.program && entry.kind !== 'local') {
    await showError('Its own installer set it up. Uninstall it in Windows Settings (Apps), then remove it from your library.', `Uninstall ${portName(entry)}`)
    return
  }
  if (uninstalling.has(entry.key)) return
  uninstalling.add(entry.key)
  try {
    const look = working(`Checking ${portName(entry)}…`)
    let info: Awaited<ReturnType<typeof recomps.uninstallInfo>> | undefined, gone = false
    void look.closed.then(() => { gone = !info })
    info = await recomps.uninstallInfo(entry.key).catch(e => { look.close(); throw e })
    if (gone) return
    const answer = await ask<'remove' | 'keep'>(done => <Sheet title={`Uninstall ${portName(entry)}?`} actions={<>
      <Button data-autofocus onClick={() => done()}>Cancel</Button>
      <Button onClick={() => done('keep')}>Keep all files</Button>
      <Button kind="danger" onClick={() => done('remove')}>Uninstall</Button>
    </>}>
      <p>This removes <span className="break-all text-white">{info.dir}</span> ({bytes(info.bytes)}). It stays in your library.</p>
      {info.saves.length > 0 ? <>
        <p>These files are kept:</p>
        <ul className="max-h-40 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">{info.saves.map(s => <li key={s} className="break-all">{s}</li>)}</ul>
      </> : <p>No save files were found in that folder.</p>}
      {!!entry.mods?.length && <p>Its mods are kept too.</p>}
      {(entry.games?.length ?? 0) > 1 && <p className="text-amber-200">This install holds several games: {entry.games!.map(g => g.name).join(', ')}. All of them are removed.</p>}
      <p className="text-muted">Keep all files only forgets the install: the folder then shows under Add an app, Found on this PC.</p>
    </Sheet>)
    if (!answer) return
    const busy = working(`Uninstalling ${portName(entry)}…`)
    await recomps.uninstall(entry.key, answer === 'keep').finally(busy.close)
  } catch (e) { await showError(errorText(e), 'Could not uninstall') }
  finally { uninstalling.delete(entry.key) }
}

export async function remove(entry: Entry) {
  if (await confirm(`Remove ${portName(entry)}?`, <p>It is taken off your library list. No files are deleted.</p>, 'Remove', true)) await run(recomps.remove(entry.key))
}

// Hidden apps stay in the library; the toast takes it back.
export async function hide(entries: Entry[]) {
  const set = async (hidden: boolean) => { for (const e of entries) await recomps.setMeta(e.key, { hidden }) }
  if (await run(set(true))) showToast({ text: entries.length === 1 ? `${portName(entries[0])} is hidden` : `${entries.length} apps are hidden`, undo: () => run(set(false)) })
}

export async function rename(entry: Entry) {
  const name = await askText('Rename', 'Name', portName(entry))
  if (name) await run(recomps.rename(entry.key, name))
}

function TextForm({ title, label, initial, note, done }: { title: string; label: string; initial: string; note?: string; done: (v?: string) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <form onSubmit={e => { e.preventDefault(); done(value.trim()) }}>
      <Sheet title={title} actions={<><Button type="button" onClick={() => done()}>Cancel</Button><Button type="submit" kind="primary">Save</Button></>}>
        {note && <p>{note}</p>}
        <input data-autofocus value={value} onChange={e => setValue(e.target.value)} aria-label={label} placeholder={label}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); done(value.trim()) } }}
          className="w-full rounded-lg border border-white/10 bg-surface-dark px-3 py-2 text-white focus:border-accent" />
      </Sheet>
    </form>
  )
}
export const askText = (title: string, label: string, initial = '', note?: string) =>
  ask<string>(done => <TextForm title={title} label={label} initial={initial} note={note} done={done} />)

export async function locate(entry: Entry) { await run(recomps.relocate(entry.key)) }
