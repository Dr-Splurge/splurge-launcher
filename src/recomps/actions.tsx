import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { errorText, recomps } from './api'
import { bytes, portName } from './format'
import { Button } from './components/ui'
import type { Entry, InstallOptions } from './types'

// One question at a time, shown inside the app (never alert/confirm/prompt).
type Render = (done: (value?: any) => void) => ReactNode
let current: { render: Render; done: (value?: any) => void } | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(l => l())

let toast: { text: string; undo: () => void } | null = null
let toastTimer: ReturnType<typeof setTimeout>
export function showToast(next: typeof toast) {
  clearTimeout(toastTimer)
  toast = next
  emit()
  if (next) toastTimer = setTimeout(() => showToast(null), 8000)
}

export function ask<T>(render: Render): Promise<T | undefined> {
  current?.done()
  const from = document.activeElement as HTMLElement | null
  return new Promise(resolve => {
    current = { render, done: value => { current = null; emit(); setTimeout(() => from?.focus()); resolve(value) } }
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
  const note = useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => toast)
  const undo = note && (
    <div className="fixed bottom-16 left-1/2 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border border-white/15 bg-surface px-4 py-2 text-sm shadow-2xl" role="status">
      {note.text}<Button onClick={() => { showToast(null); note.undo() }}>Undo</Button>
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
      <div ref={box} role="dialog" aria-modal="true" className="w-full max-w-xl max-h-full overflow-y-auto rounded-2xl border border-white/10 bg-surface p-6 shadow-2xl">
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

export async function install(slug: string, opts: InstallOptions = {}): Promise<boolean> {
  try {
    const r = await recomps.install(slug, opts)
    if (r.ok) return true
    if (r.reason === 'choose') {
      const assetId = await pick('Which file should be installed?', r.assets.map(a => ({ id: a.id, label: a.filename, note: `${a.os} · ${a.architecture} · ${bytes(a.size)}` })))
      return assetId ? install(slug, { ...opts, assetId }) : false
    }
    if (r.reason === 'confirm') {
      return (await confirm('Install this anyway?', <p className="whitespace-pre-wrap">{r.message}</p>, 'Install anyway'))
        ? install(slug, { ...opts, releaseId: r.releaseId, assetId: r.assetId, confirmed: true }) : false
    }
    await showError(r.message, 'Could not install')
  } catch (e) { await showError(errorText(e), 'Could not install') }
  return false
}

export async function chooseProgram(key: string, programs?: string[]) {
  const exe = await pick('Which program starts it?', (programs ?? await recomps.programs(key)).map(p => ({ id: p, label: p })))
  if (!exe) return false
  return run(recomps.setProgram(key, exe))
}

export async function play(key: string): Promise<void> {
  try {
    const r = await recomps.play(key)
    if (r.ok) return
    if (r.reason === 'choose-program') { if (await chooseProgram(key, r.programs)) await play(key) }
    else await showError('message' in r ? r.message : 'This needs a game file first.', 'Could not start')
  } catch (e) { await showError(errorText(e), 'Could not start') }
}

export async function uninstall(entry: Entry) {
  try {
    const info = await recomps.uninstallInfo(entry.key)
    const yes = await confirm(`Uninstall ${portName(entry)}?`, <>
      <p>This removes <span className="break-all text-white">{info.dir}</span> ({bytes(info.bytes)}). It stays in your library.</p>
      {info.saves.length > 0 ? <>
        <p>These files are kept:</p>
        <ul className="max-h-40 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">{info.saves.map(s => <li key={s} className="break-all">{s}</li>)}</ul>
      </> : <p>No save files were found in that folder.</p>}
    </>, 'Uninstall', true)
    if (yes) await recomps.uninstall(entry.key)
  } catch (e) { await showError(errorText(e), 'Could not uninstall') }
}

export async function remove(entry: Entry) {
  if (await confirm(`Remove ${portName(entry)}?`, <p>It is taken off your library list. No files are deleted.</p>, 'Remove', true)) await run(recomps.remove(entry.key))
}

function RenameForm({ initial, done }: { initial: string; done: (v?: string) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <form onSubmit={e => { e.preventDefault(); if (value.trim()) done(value.trim()) }}>
      <Sheet title="Rename" actions={<><Button type="button" onClick={() => done()}>Cancel</Button><Button type="submit" kind="primary">Save</Button></>}>
        <input value={value} onChange={e => setValue(e.target.value)} aria-label="Name"
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (value.trim()) done(value.trim()) } }}
          className="w-full rounded-lg border border-white/10 bg-surface-dark px-3 py-2 text-white focus:border-accent" />
      </Sheet>
    </form>
  )
}
// Hidden apps stay in the library; the toast takes it back.
export async function hide(entries: Entry[]) {
  const set = async (hidden: boolean) => { for (const e of entries) await recomps.setMeta(e.key, { hidden }) }
  if (await run(set(true))) showToast({ text: entries.length === 1 ? `${portName(entries[0])} is hidden` : `${entries.length} apps are hidden`, undo: () => run(set(false)) })
}

export async function rename(entry: Entry) {
  const name = await ask<string>(done => <RenameForm initial={portName(entry)} done={done} />)
  if (name) await run(recomps.rename(entry.key, name))
}
