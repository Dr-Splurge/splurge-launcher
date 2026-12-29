// One app in TV mode: its data, options, and the hold-to-uninstall.
import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { errorText, recomps } from '../../recomps/api'
import { chooseProgram, hide, remove, run, showError } from '../../recomps/actions'
import { appPlaylists, hideApp } from '../../panels/ports/menus'
import { useConsoleName } from '../../panels/ports/Filters'
import { useHero } from '../../panels/ports/Picture'
import { hasMods } from '../../recomps/mods'
import { entryFor, jobFor, useStore } from '../../recomps/store'
import { useActions } from '../../recomps/tv/actions'
import { tvUi } from '../../recomps/tv/entry'
import { togglePin } from './pages'
import type { AppDetail, Entry } from '../../recomps/types'

const padA = () => [...navigator.getGamepads()].some(p => p?.connected && p.buttons[0]?.pressed)

// How far the button has been held, of a second and a half.
export function useHold(onDone: () => void) {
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
  // A controller's A arrives as a click: it counts only while A stays down on the button.
  const padStart = (el: Element) => { if (padA()) start(() => padA() && document.activeElement === el) }
  return { at, press, release, padStart }
}

export function useUninstall(entry: Entry, done: () => void) {
  const [info, setInfo] = useState<Awaited<ReturnType<typeof recomps.uninstallInfo>>>()
  const [error, setError] = useState('')
  const [going, setGoing] = useState(false)
  useEffect(() => { recomps.uninstallInfo(entry.key).then(setInfo, e => setError(errorText(e))) }, [entry.key])
  const uninstall = async () => { setGoing(true); await run(recomps.uninstall(entry.key)); done() }
  return { info, error, going, uninstall }
}

type View = 'main' | 'versions' | 'saves' | 'mods' | 'setup' | 'uninstall'

export function useTvApp(slug: string) {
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

  const closePart = () => setView('main')
  useActions({
    back: () => (view === 'main' ? false : (closePart(), true)),
    x: entry && view === 'main' ? [pinned.includes(entry.key) ? 'Unpin' : 'Pin', () => togglePin(entry.key)] : undefined,
  })

  const theirs = entry && (entry.kind === 'local' || entry.kind === 'folder')
  const withEntry = async (work: (e: Entry) => unknown) => {
    try { await work(entry ?? await recomps.add(slug)) } catch (e) { await showError(errorText(e)) }
  }
  // The column of options, once the app is known.
  const option = (id: string, label: string, onClick: () => void, ...when: unknown[]) => (when.every(Boolean) ? [{ id, label, onClick }] : [])
  const options = !app && !entry ? [] : [
    option('versions', 'Choose version', () => open('versions'), app || entry?.source),
    option('playlists', 'Playlists', () => withEntry(e => appPlaylists([e]))),
    option('saves', 'Saves', () => open('saves'), entry),
    option('mods', 'Mods', () => open('mods'), hasMods(app?.launcher) || entry?.mods?.length),
    option('setup', 'Setup', () => open('setup'), entry?.kind === 'catalog' && (app?.launcher?.setupFiles?.length || entry.installed)),
    option('program', 'Launch program', () => run(chooseProgram(entry!.key)), entry?.installed && entry.kind !== 'local'),
    option('pin', entry && pinned.includes(entry.key) ? 'Unpin from Home' : 'Pin to Home', () => withEntry(e => togglePin(e.key))),
    option('hide', entry ? (entry.hidden ? 'Unhide' : 'Hide') : 'Hide from Discover', () => (entry ? (entry.hidden ? run(recomps.setMeta(entry.key, { hidden: false })) : hide([entry])) : hideApp([app!]))),
    option('uninstall', 'Uninstall', () => open('uninstall'), entry?.installed && !entry.running && !theirs),
    option('remove', 'Remove from library', () => remove(entry!), entry && (!entry.installed || theirs)),
  ].flat()
  const afterUninstall = () => { from.current = 'versions'; setView('main') }
  return { library, own, app, entry, hero, view, box, error, load, consoleName, options, closePart, afterUninstall }
}
