// The guided popup for the game files an app needs from the user's own copy. One slot after another.
import { useCallback, useEffect, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { ask, Sheet } from '../../recomps/actions'
import { Badge, Button, Spinner } from '../../ui'
import type { Candidate, SetupSlot } from '../../recomps/types'

export async function addRomFolder(console?: string) {
  const path = await recomps.pickFolder()
  if (!path) return false
  const { romFolders } = await recomps.settings()
  await recomps.setSettings({ romFolders: [...romFolders.filter(f => f.path !== path), { path, console }] })
  return true
}

// `only`: change that one file. Resolves true when every slot was filled or skipped.
function Guide({ app, only, done }: { app: string; only?: string; done: (ok: boolean) => void }) {
  const [slots, setSlots] = useState<SetupSlot[]>()
  const [at, setAt] = useState(0)
  const [found, setFound] = useState<Candidate[]>()
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const slot = slots?.[at]

  useEffect(() => {
    recomps.setup(app).then(s => {
      const list = s.slots.filter(x => (only ? x.id === only : x.state === 'missing')).sort((a, b) => Number(b.required) - Number(a.required))
      if (!list.length) done(true)
      else setSlots(list)
    }, e => setProblem(errorText(e)))
  }, [app, only]) // eslint-disable-line react-hooks/exhaustive-deps

  const search = useCallback((id: string) => {
    setFound(undefined)
    recomps.setupFind(app, id).then(setFound, e => { setFound([]); setProblem(errorText(e)) })
  }, [app])
  useEffect(() => { if (slot) { setProblem(''); search(slot.id) } }, [slot, search])

  const next = () => (at + 1 < slots!.length ? setAt(at + 1) : done(true))
  const work = async (job: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try { await job() } catch (e) { setProblem(errorText(e)) }
    setBusy(false)
  }
  const use = async (path: string) => {
    setProblem('')
    const r = await recomps.setupUse(app, slot!.id, path)
    if (r.ok) next()
    else setProblem(r.message)
  }

  if (!slot) return <div className="p-game-files contents"><Sheet title="Your game file" actions={<Button onClick={() => done(false)}>Close</Button>}>{problem ? <p>{problem}</p> : <Spinner />}</Sheet></div>
  const folder = slot.kind === 'folder'
  const ranked = [...(found ?? [])].sort((a, b) => Number(b.match === 'exact') - Number(a.match === 'exact'))
  return (
    <div className="p-game-files contents"><Sheet title={`${slot.label}${slots!.length > 1 ? ` (${at + 1} of ${slots!.length})` : ''}`} actions={<>
      <Button onClick={() => done(false)}>Cancel</Button>
      {only ? null : <Button onClick={() => work(async () => { for (const s of slots!.slice(at)) await recomps.setupSkip(app, s.id, true); done(true) })}>I've already set it up</Button>}
      {only ? null : <Button onClick={() => work(async () => { await recomps.setupSkip(app, slot.id, true); next() })}>{slot.required ? 'Play without it' : 'Skip'}</Button>}
    </>}>
      <p>{slot.prompt ?? `This app needs a ${folder ? 'folder' : 'file'} from your own copy of the game.`}</p>
      {slot.using && <p className="text-xs ui-row-note">Now using <span className="break-all">{slot.using}</span></p>}
      {problem && <p role="alert"><Badge tone="bad" className="!inline !whitespace-normal">{problem}</Badge></p>}
      {!found ? <><p className="text-center text-xs ui-row-note">Looking in your game file folders…</p><Spinner /></>
        : !ranked.length ? <p className="ui-row-note">Nothing fitting was found. Choose {folder ? 'the folder' : 'the file'}, or add the folder where you keep your games.</p>
        : <div className="max-h-48 space-y-1 overflow-y-auto">
          {ranked.map((c, i) => (
            <button key={c.path} data-autofocus={i === 0 || undefined} disabled={busy} onClick={() => work(() => use(c.path))} className="flex w-full items-center gap-3 rounded-lg ui-row px-3 py-2 text-left">
              <span className="min-w-0 flex-1 break-all">{c.path}{c.label && <span className="block text-xs ui-row-note">{c.label}</span>}</span>
              <Badge tone={c.match === 'exact' ? 'good' : 'info'} className="shrink-0">{c.match === 'exact' ? 'Exact match' : 'Likely'}</Badge>
            </button>
          ))}
        </div>}
      <div className="flex flex-wrap gap-2 pt-1">
        <Button kind="main" disabled={busy} onClick={() => work(async () => { const p = await recomps.setupPick(app, slot.id); if (p) await use(p) })}>Choose a {folder ? 'folder' : 'file'}…</Button>
        <Button disabled={busy || !found} onClick={() => work(async () => { if (await addRomFolder()) search(slot.id) })}>Add a game file folder…</Button>
      </div>
      {!slot.required && slot.extensions.length > 0 && <p className="text-xs ui-row-note">Optional · {slot.extensions.join(', ')}</p>}
    </Sheet></div>
  )
}

export const gameFiles = async (key: string, only?: string) => !!await ask<boolean>(done => <Guide app={key} only={only} done={done} />)
