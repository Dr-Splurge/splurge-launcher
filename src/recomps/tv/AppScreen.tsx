// One app in TV mode: the big button, and a column of options. Some options open their part of the app page here.
import { type KeyboardEvent } from 'react'
import { useParams } from 'react-router-dom'
import { AppState } from '../../panels/ports/AppState'
import { Logo, Picture } from '../../panels/ports/Picture'
import { useLook } from '../../looks/look'
import { Button, Failed, Rating, Spinner } from '../../ui'
import { ago, bytes, gameName, playtime, portName } from '../format'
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
      className="tv-hold">
      <span className="tv-hold-fill" style={{ width: `${at * 100}%` }} />
      <span>{label}</span>
    </button>
  )
}

function Uninstall({ entry, done }: { entry: Entry; done: () => void }) {
  const { info, error, going, uninstall } = useUninstall(entry, done)
  if (error) return <p role="alert">{error}</p>
  if (!info || going) return <Spinner />
  return (
    <div className="tv-uninstall">
      <h2 className="tv-heading">Uninstall {portName(entry)}?</h2>
      <p>This removes <span className="break-all">{info.dir}</span> ({bytes(info.bytes)}). It stays in your library.</p>
      {info.saves.length > 0 ? <>
        <p>These files are kept:</p>
        <ul>{info.saves.map(s => <li key={s} className="break-all">{s}</li>)}</ul>
      </> : <p>No save files were found in that folder.</p>}
      {!!entry.mods?.length && <p>Its mods are kept too.</p>}
      <div className="flex gap-3">
        <Button data-autofocus onClick={done}>Cancel</Button>
        <Hold label="Hold to uninstall" onDone={uninstall} />
      </div>
    </div>
  )
}

export function AppScreen() {
  const slug = useParams().slug!
  const { library, own, app, entry, view, box, error, load, consoleName, options, closePart, afterUninstall } = useTvApp(slug)

  // Hat Trick's tabs are under the page: down past the options goes to them, up to Leave TV mode.
  const band = useLook().look === 'hattrick'

  // Arrows between the big buttons and the options: they aren't level, so the usual moving can't cross over.
  const arrows = (e: KeyboardEvent) => {
    if (!e.key.startsWith('Arrow')) return
    const all = (area: string) => [...box.current!.querySelectorAll<HTMLElement>(`${area} button:not([disabled])`)]
    const main = all('[data-tv-main]'), side = all('[data-tv-options]'), here = e.target as HTMLElement
    const i = main.indexOf(here), j = side.indexOf(here)
    const tab = () => document.querySelector<HTMLElement>('[data-tab][aria-current]')
    const to = e.key === 'ArrowRight' ? (i >= 0 ? main[i + 1] ?? side[0] : undefined)
      : e.key === 'ArrowLeft' ? (i >= 0 ? main[i - 1] : main[0])
      : e.key === 'ArrowDown' ? side[j + 1] ?? (band ? tab() : undefined)
      : j > 0 ? side[j - 1] : band ? document.querySelector<HTMLElement>('.tv-leave') : tab()
    e.preventDefault()
    to?.focus()
  }

  if (!app && !entry) return error ? <div className="tv-pad"><Failed message={error} retry={load} /></div> : <Spinner />
  const name = entry ? portName(entry) : app!.projectName

  return (
    <div ref={box} className="tv-appbox">
      {view === 'main' ? (
        <div className="tv-app">
          <div className="tv-app-info">
            <Logo entry={entry} app={app} className="tv-logo" />
            <h1 className="tv-title">{name}</h1>
            <p>{[entry ? gameName(entry) : app?.games?.[0]?.title, app?.consoles?.map(consoleName).join(', ')].filter(Boolean).join(' · ')}</p>
            {app && <Rating app={app} variant="tv" />}
            <p className="tv-soft">{[entry?.installed?.version && `Installed ${entry.installed.version}`, entry && playtime(entry.playMs), entry?.lastPlayed && `Played ${ago(entry.lastPlayed)}`].filter(Boolean).join(' · ')}</p>
            {entry?.withdrawn && <p role="alert" className="tv-alert">The installed version was withdrawn: {entry.withdrawn}</p>}
            {app?.description && <p className="tv-desc">{app.description}</p>}
            <div data-tv-main data-gamepad-keys onKeyDown={arrows} className="tv-main-buttons">
              <AppState app={app} entry={entry} slug={slug} full />
            </div>
          </div>
          <div data-tv-options data-gamepad-keys onKeyDown={arrows} className="tv-options">
            {options.map(o => <button key={o.id} data-focus-id={o.id} onClick={o.onClick} className="tv-option">{o.label}</button>)}
          </div>
          <Picture entry={entry} app={app} name={name} className="tv-app-pic" />
        </div>
      ) : (
        <div data-part className="tv-reuse tv-scroll tv-old">
          {view === 'versions' && <Releases slug={slug} entry={entry} app={(app ?? { slug }) as AppDetail['entry']} />}
          {view === 'saves' && <Saves entry={entry!} />}
          {view === 'mods' && <Mods slug={slug} entry={entry} launcher={app?.launcher} />}
          {view === 'setup' && <><Setup entry={entry!} /><div className="hidden only:block"><p className="mb-4">This app needs no setup.</p><Button onClick={closePart}>Back</Button></div></>}
          {view === 'uninstall' && <Uninstall entry={entry!} done={afterUninstall} />}
        </div>
      )}
    </div>
  )
}
