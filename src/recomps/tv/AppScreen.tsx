// One app in TV mode: the big button, and a column of options. Some options open their part of the app page here.
import { type KeyboardEvent } from 'react'
import { useParams } from 'react-router-dom'
import { AppState } from '../../panels/ports/AppState'
import { Logo, Picture } from '../../panels/ports/Picture'
import { Button, Failed, Spinner } from '../components/ui'
import { ago, bytes, gameName, playtime, portName, verdict } from '../format'
import { Mods } from '../../panels/ports/Mods'
import { Releases } from '../../panels/ports/Releases'
import { Saves } from '../../panels/ports/Saves'
import { Setup } from '../../panels/ports/Setup'
import type { AppDetail, Entry } from '../types'
import { useHold, useTvApp, useUninstall } from '../../core/tv/app'

// Only does it after being held for a second and a half, with A, Enter or the mouse.
function Hold({ onDone, label }: { onDone: () => void; label: string }) {
  const { at, press, release, padStart } = useHold(onDone)
  return (
    <button onPointerDown={press} onPointerUp={release} onPointerLeave={release} onBlur={release}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!e.repeat) press() } }} onKeyUp={release}
      onClick={e => padStart(e.currentTarget)}
      className="relative overflow-hidden rounded-lg bg-red-600/60 px-6 py-3 text-base font-bold">
      <span className="absolute inset-y-0 left-0 bg-red-500" style={{ width: `${at * 100}%` }} />
      <span className="relative">{label}</span>
    </button>
  )
}

function Uninstall({ entry, done }: { entry: Entry; done: () => void }) {
  const { info, error, going, uninstall } = useUninstall(entry, done)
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
        <Hold label="Hold to uninstall" onDone={uninstall} />
      </div>
    </div>
  )
}

export function AppScreen() {
  const slug = useParams().slug!
  const { library, own, app, entry, hero, view, box, error, load, consoleName, options, afterUninstall } = useTvApp(slug)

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
            {options.map(o => (
              <button key={o.id} data-focus-id={o.id} onClick={o.onClick} className="w-full shrink-0 rounded-lg bg-white/10 px-4 py-2 text-left text-base font-semibold hover:bg-white/20">{o.label}</button>
            ))}
          </div>
        </div>
      ) : (
        <div data-part className="tv-reuse relative min-h-0 w-full overflow-y-auto px-10 py-4">
          {view === 'versions' && <Releases slug={slug} entry={entry} app={(app ?? { slug }) as AppDetail['entry']} />}
          {view === 'saves' && <Saves entry={entry!} />}
          {view === 'mods' && <Mods slug={slug} entry={entry} launcher={app?.launcher} />}
          {view === 'setup' && <><Setup entry={entry!} /><p className="hidden text-base text-muted only:block">This app needs no setup.</p></>}
          {view === 'uninstall' && <Uninstall entry={entry!} done={afterUninstall} />}
        </div>
      )}
    </div>
  )
}
