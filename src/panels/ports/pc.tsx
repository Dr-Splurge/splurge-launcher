// What an app can be added to on this computer (Steam, the desktop), and the Linux choices.
import { useEffect, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { ask, install, run, Sheet, showError, showToast } from '../../recomps/actions'
import { thisOs } from '../../recomps/format'
import { setWindow, useStore } from '../../recomps/store'
import { type MenuItem } from './menus'
import { Button } from '../../ui'
import type { Entry } from '../../recomps/types'

const done = (title: string, message: string) =>
  ask(close => <div className="p-pc contents"><Sheet title={title} actions={<Button onClick={() => close()}>OK</Button>}><p className="whitespace-pre-wrap break-words">{message}</p></Sheet></div>)

export async function addToSteam(entries: Entry[]) {
  const how = await ask<'launcher' | 'direct'>(close => (
    <div className="p-pc contents"><Sheet title={entries.length === 1 ? 'Add to Steam' : `Add ${entries.length} apps to Steam`} actions={<>
      <Button onClick={() => close()}>Cancel</Button>
      <Button onClick={() => close('direct')}>Directly</Button>
      <Button data-autofocus kind="main" onClick={() => close('launcher')}>Through Splurge</Button>
    </>}>
      <p>Through Splurge: Steam starts Splurge, which backs up the saves and starts the app.</p>
      <p>Directly: Steam starts the app by itself. No backups or sync.</p>
    </Sheet></div>
  ))
  if (!how) return
  try {
    const r = await recomps.steamAdd(entries.map(e => e.key), how)
    if (!r.added) return void await showError(r.message ?? 'Nothing was added.', 'Not added to Steam')
    await done('Added to Steam', [
      r.waiting ? 'Steam is open, so this is written once Steam closes. Start Steam again to see it.' : 'Restart Steam to see it.',
      r.message,
    ].filter(Boolean).join('\n'))
  } catch (e) { await showError(errorText(e), 'Not added to Steam') }
}
export async function removeFromSteam(entries: Entry[]) {
  if (await run(recomps.steamRemove(entries.map(e => e.key)))) await done('Removed from Steam', 'If Steam is open, this happens once it closes. Restart Steam to see the change.')
}
export async function desktopShortcut(entry: Entry) {
  try { showToast({ text: `Shortcut made: ${await recomps.desktopShortcut(entry.key)}` }) }
  catch (e) { await showError(errorText(e), 'No shortcut was made') }
}

export const pcItems = (entry: Entry): MenuItem[] => [
  ['Add to Steam…', !!entry.installed && (() => addToSteam([entry]))],
  ['Remove from Steam', !!entry.inSteam && (() => removeFromSteam([entry]))],
  ['Desktop shortcut', !!entry.installed && (() => desktopShortcut(entry))],
]

// Linux: a Linux build now exists for an app installed as its Windows build.
export function NativeOffer({ entry }: { entry: Entry }) {
  const [version, setVersion] = useState('')
  const putAway = useStore(s => s.window.notNow)
  const windows = thisOs() === 'linux' && entry.installed?.assetOs === 'windows'
  useEffect(() => {
    setVersion('')
    if (windows) recomps.nativeBuild(entry.key).then(r => setVersion(r?.version ?? ''), () => {})
  }, [entry.key, windows])
  const tag = `${entry.key}:${version}`
  if (!version || putAway.includes(tag)) return null
  return (
    <div className="p-pc ui-row mt-3 flex flex-wrap items-center gap-3 px-4 py-2 text-sm">
      <p className="min-w-0 flex-1">A Linux build is now available ({version}). You have the Windows build.</p>
      <Button kind="main" className="!py-1 !text-xs" onClick={() => install(entry.app!.slug)}>Install the Linux build</Button>
      <Button kind="quiet" className="!py-1 !text-xs" onClick={() => setWindow({ notNow: [...putAway, tag].slice(-100) })}>Not now</Button>
    </div>
  )
}

export function useRunners() {
  const [list, setList] = useState<{ path: string; name: string }[]>([])
  useEffect(() => { if (thisOs() === 'linux') recomps.runners().then(setList, () => {}) }, [])
  return list
}

// Linux, under Manage: which Proton or Wine, and the user's own prefix.
export function RunnerRows({ entry }: { entry: Entry }) {
  const runners = useRunners()
  const pickPrefix = async () => { const dir = await recomps.pickFolder(); if (dir) await run(recomps.setRunner(entry.key, { prefix: dir })) }
  return (
    <>
      <div className="p-pc flex flex-wrap items-center gap-3 border-b py-3 text-sm">
        <span className="w-32 shrink-0 ui-row-note">Proton or Wine</span>
        <span className="ui-choice"><select value={entry.proton ?? ''} onChange={e => run(recomps.setRunner(entry.key, { proton: e.target.value || null }))} aria-label="Proton or Wine">
          <option value="">Automatic (the setting)</option>
          {runners.map(r => <option key={r.path} value={r.path}>{r.name}</option>)}
        </select></span>
        {!runners.length && <span className="ui-row-note">None found.</span>}
      </div>
      <div className="flex flex-wrap items-center gap-3 border-b py-3 text-sm">
        <span className="w-32 shrink-0 ui-row-note">Prefix folder</span>
        <span className="min-w-0 flex-1 break-all">{entry.prefix || 'Its own, made by Splurge'}</span>
        <Button onClick={pickPrefix}>Choose…</Button>
        {entry.prefix && <Button onClick={() => run(recomps.setRunner(entry.key, { prefix: null }))}>Use its own</Button>}
      </div>
    </>
  )
}
