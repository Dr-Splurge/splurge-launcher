// Your own cover, banner, logo and icon for a library app.
import { useState } from 'react'
import { errorText, recomps } from '../api'
import { ask, Sheet } from '../actions'
import { portName } from '../format'
import { useStore } from '../store'
import { CropPicture, OtherArt } from './ArtTools'
import { field, Toggle } from './menus'
import { Logo, Picture, useHero } from './Picture'
import { Button, Spinner } from './ui'
import type { ArtSlot, Entry } from '../types'

const slots: Record<ArtSlot, { label: string; box: string }> = {
  cover: { label: 'Cover', box: 'h-48 w-32' }, hero: { label: 'Banner', box: 'h-36 w-80' },
  logo: { label: 'Logo', box: 'h-24 w-64' }, icon: { label: 'Icon', box: 'h-24 w-24' },
}

function Current({ entry, slot }: { entry: Entry; slot: ArtSlot }) {
  const hero = useHero(entry)
  const box = `${slots[slot].box} rounded-lg`
  if (slot === 'logo') return <div className={`${box} flex items-center justify-center bg-black/30`}><Logo entry={entry} className="max-h-full max-w-full" /></div>
  if (slot === 'hero') return hero ? <img src={hero} alt="" className={`${box} object-cover`} /> : <div className={`${box} bg-black/30`} />
  return <Picture entry={entry} kind={slot === 'icon' ? 'icon' : 'box'} name="" className={box} />
}

function Artwork({ entryKey, done }: { entryKey: string; done: () => void }) {
  const entry = useStore(s => s.library.find(e => e.key === entryKey))
  const [slot, setSlot] = useState<ArtSlot>('cover')
  const [url, setUrl] = useState('')
  const [preview, setPreview] = useState('')
  const [search, setSearch] = useState(entry ? entry.app?.games?.[0]?.title ?? portName(entry) : '')
  const [found, setFound] = useState<{ url: string; from: string }[]>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [tool, setTool] = useState<'crop' | 'other'>()
  if (!entry) return null
  const work = async (job: () => Promise<unknown>) => {
    setBusy(true); setError('')
    try { await job() } catch (e) { setError(errorText(e)) }
    setBusy(false)
  }
  const use = (from: Parameters<typeof recomps.setArt>[2]) => work(async () => { await recomps.setArt(entry.key, slot, from); setPreview('') })
  const choose = () => work(async () => { const file = await recomps.pickImage(); if (file) await recomps.setArt(entry.key, slot, { file }) })
  const doSearch = () => work(async () => setFound(await recomps.artSearch(search, slot)))
  const show = () => { setError(''); if (/^https:\/\//i.test(url.trim())) setPreview(url.trim()); else setError('The address must start with https://') }
  const onEnter = (go: () => void) => (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); go() } }
  return (
    <Sheet title={`Artwork for ${portName(entry)}`} actions={<Button kind="primary" onClick={done}>Done</Button>}>
      <div className="flex gap-1.5">
        {(Object.keys(slots) as ArtSlot[]).map(s => <Toggle key={s} on={slot === s} onClick={() => { setSlot(s); setTool(undefined); setPreview(''); setFound(undefined); setError('') }}>{slots[s].label}</Toggle>)}
      </div>
      <div className="flex min-h-[13rem] flex-wrap items-start gap-4">
        <figure><Current entry={entry} slot={slot} /><figcaption className="mt-1 text-xs text-muted">Now{entry.art?.[slot] ? ' (your picture)' : ''}</figcaption></figure>
        {preview && <figure>
          <img src={preview} alt="Preview" className={`${slots[slot].box} rounded-lg bg-black/30 object-contain`} onError={() => setError('That address did not show a picture.')} />
          <Button kind="go" className="mt-1 !py-1 !text-xs" onClick={() => use({ url: preview })}>Use this picture</Button>
        </figure>}
      </div>
      <div className="flex gap-2">
        <Button onClick={choose}>Choose a file…</Button>
        <Button disabled={!entry.art?.[slot]} title={entry.art?.[slot] ? undefined : 'Choose a picture of your own first'} aria-expanded={tool === 'crop'} onClick={() => setTool(tool === 'crop' ? undefined : 'crop')}>Crop…</Button>
        <Button aria-expanded={tool === 'other'} onClick={() => setTool(tool === 'other' ? undefined : 'other')}>From another app…</Button>
        <Button disabled={!entry.art?.[slot]} onClick={() => use(null)}>Reset</Button>
      </div>
      {tool === 'crop' && entry.art?.[slot] && <CropPicture entry={entry} slot={slot} use={data => use({ data }).then(() => setTool(undefined))} />}
      {tool === 'other' && <OtherArt entry={entry} slot={slot} use={from => use(from).then(() => setTool(undefined))} />}
      <div className="flex gap-2">
        <input value={url} onChange={e => setUrl(e.target.value)} onKeyDown={onEnter(show)} placeholder="https://… picture address" aria-label="Picture address" className={`${field} min-w-0 flex-1`} />
        <Button onClick={show}>Preview</Button>
      </div>
      <div className="flex gap-2">
        <input value={search} onChange={e => setSearch(e.target.value)} onKeyDown={onEnter(doSearch)} aria-label="Search for pictures" className={`${field} min-w-0 flex-1`} />
        <Button onClick={doSearch}>Search</Button>
      </div>
      {error && <p role="alert" className="text-red-300">{error}</p>}
      {busy && <Spinner />}
      {found && !busy && !found.length && <p>No pictures found.</p>}
      {found && found.length > 0 && <div className="flex flex-wrap gap-2">
        {found.map(f => (
          <button key={f.url} onClick={() => setPreview(f.url)} title={`From ${f.from}`} className="rounded-lg bg-black/30 p-1 hover:bg-accent/30">
            <img src={f.url} alt={`From ${f.from}`} loading="lazy" className="h-24 max-w-[12rem] rounded object-contain" onError={e => { e.currentTarget.parentElement!.hidden = true }} />
          </button>
        ))}
      </div>}
    </Sheet>
  )
}
export const artwork = (key: string) => ask(done => <Artwork entryKey={key} done={() => done()} />)
