// One app in TV mode: the big button, and a column of options. Some options open their part of the app page here.
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { errorText, recomps } from '../api'
import { chooseProgram, hide, remove, run, showError } from '../actions'
import { AppState } from '../components/AppState'
import { appPlaylists, hideApp } from '../components/menus'
import { useConsoleName } from '../components/Filters'
import { Logo, Picture, useHero } from '../components/Picture'
import { Button, Failed, Spinner } from '../components/ui'
import { ago, bytes, gameName, playtime, portName, verdict } from '../format'
import { hasMods } from '../mods'
import { entryFor, jobFor, useStore } from '../store'
import { Mods } from '../pages/app/Mods'
import { Releases } from '../pages/app/Releases'
import { Saves } from '../pages/app/Saves'
import { Setup } from '../pages/app/Setup'
import { useActions } from './actions'
import { tvUi } from './entry'
import { togglePin } from './pages'
import type { AppDetail, Entry } from '../types'

const padA = () => [...navigator.getGamepads()].some(p => p?.connected && p.buttons[0]?.pressed)

// Only does it after being held for a second and a half, with A, Enter or the mouse.
function Hold({ onDone, label }: { onDone: () => void; label: string }) {
  const [at, setAt] = useState(0)
  const own = useRef(false), frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const start = (held: () => boolean) => {
    cancelAnimationFrame(frame.current)
    const since = performance.now()
    const tick = () => {
      const part = (performance.now() - since) / 1500
      if (!held()) return setAt(0)
      if (part >= 1) { setAt(0); own.current = false; return onDone() }
      setAt(part)
      frame.current = requestAnimationFrame(tick)
    }
    tick()
  }
  const press = () => { own.current = true; start(() => own.current) }
  const release = () => { own.current = false }
  return (
    <button onPointerDown={press} onPointerUp={release} onPointerLeave={release} onBlur={release}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) press() } }} onKeyUp={release}
      onClick={e => { const el = e.currentTarget; if (padA()) start(() => padA() && document.activeElement === el) }}
      className="relative overflow-hidden rounded-lg bg-red-600/60 px-6 py-3 text-base font-bold">
      <span className="absolute inset-y-0 left-0 bg-red-500" style={{ width: `${at * 100}%` }} />
      <span className="relative">{label}</span>
    </button>
  )
}

function Uninstall({ entry, done }: { entry: Entry; done: () => void }) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof recomps.uninstallInfo>>>()
  const [error, setError] = useState('')
  const [going, setGoing] = useState(false)
  useEffect(() => { recomps.uninstallInfo(entry.key).then(setInfo, e => setError(errorText(e))) }, [entry.key])
  if (error) return <p role="alert">{error}</p>
  if (!info || going) return <Spinner />
  return (
    <div className="space-y-3 text-base">
      <h2 className="text-2xl font-black">Uninstall {portName(entry)}?</h2>
      <p>This removes <span className="break-all">{info.dir}</span> ({bytes(info.bytes)}). It stays in your library.</p>
      {info.saves.length > 0 ? <>
        <p>These files are kept:</p>
        <ul className="max-h-40 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-sm">{info.saves.map(s => <li key={s} className="break-all">{s}</li>)}</ul>
      </> : <p>No save files were found in that folder.</p>}
      {!!entry.mods?.length && <p>Its mods are kept too.</p>}
      <div className="flex gap-3">
        <Button data-autofocus className="py-3 text-base" onClick={done}>Cancel</Button>
        <Hold label="Hold to uninstall" onDone={async () => { setGoing(true); await run(recomps.uninstall(entry.key)); done() }} />
      </div>
    </div>
  )
}

type View = 'main' | 'versions' | 'saves' | 'mods' | 'setup' | 'uninstall'

export function AppScreen() {
  const slug = useParams().slug!
  const navigate = useNavigate()
  const library = useStore(s => s.library)
  const pinned = useStore(s => s.window.tv?.pinned) ?? []
  const consoleName = useConsoleName()
  const own = library.find(e => e.app?.slug === slug || e.key === slug)
  const [detail, setDetail] = useState<AppDetail>()
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('main')
  const box = useRef<HTMLDivElement>(null)
  const catalog = !own || own.kind === 'catalog'
  const load = useCallback(() => { if (catalog) { setError(''); recomps.app(slug).then(d => setDetail(d.data), e => setError(errorText(e))) } }, [slug, catalog])
  useEffect(load, [load])
  const app = detail?.entry ?? own?.app
  const entry = own ?? (app && entryFor(library, app))
  const hero = useHero(entry, app)

  // After Get: on to Downloads, if that is the setting.
  const job = useStore(s => jobFor(s.jobs, entry?.key ?? app?.catalogId))
  const had = useRef(job?.id)
  useEffect(() => {
    if (job && job.id !== had.current && job.kind === 'install' && tvUi().afterGet === 'downloads') navigate('/recomps/tv/downloads', { replace: true })
    had.current = job?.id
  }, [job, navigate])

  // Into a part: its first control. Back out: the option it was opened from.
  const from = useRef('')
  const open = (v: View) => { from.current = v; setView(v) }
  useEffect(() => {
    const el = box.current
    if (!el) return
    if (view === 'main') return void el.querySelector<HTMLElement>(`[data-focus-id="${from.current}"]`)?.focus()
    const first = () => el.querySelector<HTMLElement>('[data-part] [data-autofocus]') ?? el.querySelector<HTMLElement>('[data-part] button:not([disabled])')
    const timer = setInterval(() => {
      if (!el.querySelector('[data-part]')?.contains(document.activeElement) && first()) first()!.focus()
      clearInterval(timer)
    }, 150)
    return () => clearInterval(timer)
  }, [view])

  useActions({
    back: () => (view === 'main' ? false : (setView('main'), true)),
    x: entry && view === 'main' ? [pinned.includes(entry.key) ? 'Unpin' : 'Pin', () => togglePin(entry.key)] : undefined,
  })

  // Arrows between the big buttons and the options: they aren't level, so the usual moving can't cross over.
  const arrows = (e: KeyboardEvent) => {
    if (!e.key.startsWith('Arrow')) return
    const all = (area: string) => [...box.current!.querySelectorAll<HTMLElement>(`${area} button:not([disabled])`)]
    const main = all('[data-tv-main]'), side = all('[data-tv-options]'), here = e.target as HTMLElement
    const i = main.indexOf(here), j = side.indexOf(here)
    const to = e.key === 'ArrowRight' ? (i >= 0 ? main[i + 1] ?? side[0] : undefined)
      : e.key === 'ArrowLeft' ? (i >= 0 ? main[i - 1] : main[0])
      : e.key === 'ArrowDown' ? side[j + 1]
      : j > 0 ? side[j - 1] : document.querySelector<HTMLElement>('[data-tab][aria-current]')
    e.preventDefault()
    to?.focus()
  }

  if (!app && !entry) return error ? <div className="p-10"><Failed message={error} retry={load} /></div> : <Spinner />
  const name = entry ? portName(entry) : app!.projectName
  const theirs = entry && (entry.kind === 'local' || entry.kind === 'folder')
  const option = (id: string, label: string, onClick: () => void, ...when: unknown[]) => when.every(Boolean) && (
    <button key={id} data-focus-id={id} onClick={onClick} className="w-full shrink-0 rounded-lg bg-white/10 px-4 py-2 text-left text-base font-semibold hover:bg-white/20">{label}</button>
  )
  const withEntry = async (work: (e: Entry) => unknown) => {
    try { await work(entry ?? await recomps.add(slug)) } catch (e) { await showError(errorText(e)) }
  }

  return (
    <div ref={box} className="relative flex min-h-0 flex-1">
      {hero && <img src={hero} alt="" className="absolute inset-0 h-full w-full object-cover opacity-40" />}
      <div className="absolute inset-0 bg-gradient-to-t from-surface-dark via-surface-dark/70 to-surface-dark/30" />
      {view === 'main' ? (
        <div className="relative flex min-h-0 w-full items-center gap-8 px-10">
          <Logo entry={entry} app={app} className="absolute right-[20rem] top-4 max-h-28 max-w-[22rem]" />
          <Picture entry={entry} app={app} name={name} className="h-[17rem] w-[11.3rem] shrink-0 rounded-xl border border-white/15 shadow-2xl" />
          <div className="min-w-0 flex-1">
            <h1 className="text-4xl font-black">{name}</h1>
            <p className="text-lg text-gray-200">{[entry ? gameName(entry) : app?.games?.[0]?.title, app?.consoles?.map(consoleName).join(', ')].filter(Boolean).join(' · ')}</p>
            <p className="text-sm text-gray-300">{[app && verdict(app).text, entry?.installed?.version && `Installed ${entry.installed.version}`, entry && playtime(entry.playMs), entry?.lastPlayed && `Played ${ago(entry.lastPlayed)}`].filter(Boolean).join(' · ')}</p>
            {entry?.withdrawn && <p role="alert" className="text-sm text-red-300">The installed version was withdrawn: {entry.withdrawn}</p>}
            {app?.description && <p className="mt-2 line-clamp-3 max-w-2xl text-base text-gray-200">{app.description}</p>}
            <div data-tv-main data-gamepad-keys onKeyDown={arrows} className="mt-4 flex flex-wrap items-center gap-3 [&_button]:!py-3 [&_button]:!text-lg">
              <AppState app={app} entry={entry} slug={slug} full />
            </div>
          </div>
          <div data-tv-options data-gamepad-keys onKeyDown={arrows} className="flex max-h-full w-64 shrink-0 flex-col gap-1.5 overflow-y-auto p-2">
            {option('versions', 'Choose version', () => open('versions'), app || entry?.source)}
            {option('playlists', 'Playlists', () => withEntry(e => appPlaylists([e])))}
            {option('saves', 'Saves', () => open('saves'), entry)}
            {option('mods', 'Mods', () => open('mods'), hasMods(app?.launcher) || entry?.mods?.length)}
            {option('setup', 'Setup', () => open('setup'), entry?.kind === 'catalog' && (app?.launcher?.setupFiles?.length || entry.installed))}
            {option('program', 'Launch program', () => run(chooseProgram(entry!.key)), entry?.installed && entry.kind !== 'local')}
            {option('pin', entry && pinned.includes(entry.key) ? 'Unpin from Home' : 'Pin to Home', () => withEntry(e => togglePin(e.key)))}
            {option('hide', entry ? (entry.hidden ? 'Unhide' : 'Hide') : 'Hide from Discover', () => (entry ? (entry.hidden ? run(recomps.setMeta(entry.key, { hidden: false })) : hide([entry])) : hideApp([app!])))}
            {option('uninstall', 'Uninstall', () => open('uninstall'), entry?.installed && !entry.running && !theirs)}
            {option('remove', 'Remove from library', () => remove(entry!), entry && (!entry.installed || theirs))}
          </div>
        </div>
      ) : (
        <div data-part className="tv-reuse relative min-h-0 w-full overflow-y-auto px-10 py-4">
          {view === 'versions' && <Releases slug={slug} entry={entry} app={(app ?? { slug }) as AppDetail['entry']} />}
          {view === 'saves' && <Saves entry={entry!} />}
          {view === 'mods' && <Mods slug={slug} entry={entry} launcher={app?.launcher} />}
          {view === 'setup' && <><Setup entry={entry!} /><p className="hidden text-base text-muted only:block">This app needs no setup.</p></>}
          {view === 'uninstall' && <Uninstall entry={entry!} done={() => { from.current = 'versions'; setView('main') }} />}
        </div>
      )}
    </div>
  )
}
