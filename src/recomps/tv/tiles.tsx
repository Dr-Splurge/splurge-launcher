// Tiles, sideways rows and grids. Only what is near the screen is rendered, and each row remembers its place.
import { memo, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { ago, gameName, jobFraction, playtime, portName } from '../format'
import { useLook } from '../../looks/look'
import { Logo, Picture, useHero } from '../../panels/ports/Picture'
import { Progress, Rating } from '../../ui'
import { entryFor, hasUpdate, jobFor, useStore } from '../store'
import { letterJump } from './logic'
import type { CatalogApp, Entry } from '../types'

export interface Item { id: string; name: string; entry?: Entry; app?: CatalogApp }
export const entryItem = (entry: Entry): Item => ({ id: entry.key, name: portName(entry), entry, app: entry.app })
export const appItem = (app: CatalogApp, library: Entry[]): Item => {
  const entry = entryFor(library, app)
  return entry ? entryItem(entry) : { id: app.slug, name: app.projectName, app }
}
export const pageOf = (item: Item) => `/recomps/tv/app/${item.app?.slug ?? item.id}`

// In rem. Fixed sizes, so what is off screen can be replaced by empty space. Tiles get them as inline sizes.
const W = 10, GAP = 1, LINE = 6 // LINE: a row of the list
const WIDE = 20, LOW = 8.6 // a tile lying down: cover beside the words
// A large TV size leaves little height, so tiles lie down and still fit.
export const compact = () => window.innerHeight / rem() < 40
// the two biggest TV sizes: no room for anything that only repeats the focused tile
export const tiny = () => window.innerHeight / rem() < 36
const widthOf = (wide?: boolean) => (wide ? WIDE : W)
const row = (wide?: boolean) => (wide ? LOW : 19.8)
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize)
const places = new Map<string, number>() // page|row -> the tile the controller was last on

const Tile = memo(function Tile({ item, focusId, index, line, wide }: { item: Item; focusId: string; index: number; line?: boolean; wide?: boolean }) {
  const navigate = useNavigate()
  const job = useStore(s => jobFor(s.jobs, item.entry?.key ?? item.app?.catalogId))
  const badge = item.entry && hasUpdate(item.entry) ? ['Update', 'update'] : item.entry?.running ? ['Running', 'running'] : item.entry?.installed ? ['Installed', 'installed'] : null
  // Inside the cover on a tile, so it follows the cover's height.
  const bar = job && <Progress className="tv-job" label={`Installing ${item.name}`} value={jobFraction(job)} />
  return (
    <button data-focus-id={focusId} data-i={index} data-tone={index % 3} onClick={() => navigate(pageOf(item))} className={`tv-tile ${wide ? 'tv-wide' : ''}`}
      style={line ? { height: `${LINE - 0.4}rem` } : wide ? { width: `${WIDE}rem`, height: `${LOW}rem` } : { width: `${W}rem` }}>
      <span className="tv-cover">
        <Picture entry={item.entry} app={item.app} name={item.name} />
        {!line && bar}
      </span>
      <span className="tv-text">
        <span className="tv-name">{item.name}</span>
        {item.app && <Rating app={item.app} variant="tv" />}
      </span>
      {badge && !job && <span className="tv-badge" data-tone={badge[1]}>{badge[0]}</span>}
      {line && bar}
    </button>
  )
})

// What the focused app is: the list's side pane, and the top of Home.
export function About({ item, className, children }: { item?: Item; className: string; children?: ReactNode }) {
  const entry = item?.entry, app = item?.app
  const hero = useHero(entry, app)
  if (!item) return null
  const state = entry?.running ? 'Running' : entry && hasUpdate(entry) ? 'Update waiting' : entry?.installed ? 'Installed' : entry ? 'In your library' : 'Not in your library'
  return (
    <div className={`tv-about ${className}`}>
      <div className="tv-art">
        {hero ? <img key={hero} src={hero} alt="" className="fade-in" /> : <Picture entry={entry} app={app} name={item.name} />}
        <Logo entry={entry} app={app} className="tv-logo" />
      </div>
      <p className="tv-heading">{item.name}</p>
      <p className="tv-soft">{[entry ? gameName(entry) : app?.games?.[0]?.title, app?.consoles?.join(', ').toUpperCase()].filter(Boolean).join(' · ')}</p>
      <p className="tv-soft">{[state, entry && playtime(entry.playMs), entry?.lastPlayed && `Played ${ago(entry.lastPlayed)}`].filter(Boolean).join(' · ')}</p>
      {app && <Rating app={app} variant="tv" />}
      {app?.description && <p className="tv-desc">{app.description}</p>}
      {children}
    </div>
  )
}

const indexOf = (e: FocusEvent) => Number((e.target as HTMLElement).dataset.i ?? -1)
// Scrolls a freshly opened row or grid to where it was.
const useWidth = (box: React.RefObject<HTMLDivElement>) => {
  const [size, setSize] = useState({ w: 1280, h: 800 })
  useLayoutEffect(() => {
    const el = box.current!
    const seen = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    seen.observe(el)
    return () => seen.disconnect()
  }, [box])
  return size
}

export function Row({ id, title, items, onFocus, wide = compact() }: { id: string; title: string; items: Item[]; onFocus?: (item: Item) => void; wide?: boolean }) {
  const STRIDE = widthOf(wide) + GAP
  const key = `${useLocation().pathname}|${id}`
  const box = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(places.get(key) ?? 0)
  const [first, setFirst] = useState(0)
  const { w } = useWidth(box)
  useLayoutEffect(() => { box.current!.scrollLeft = Math.max(0, (at - 2) * STRIDE * rem()) }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const count = Math.ceil(w / (STRIDE * rem()))
  const now = Math.min(at, items.length - 1)
  const start = Math.max(0, Math.min(first, now) - 3), end = Math.min(items.length, Math.max(first + count, now) + 4)

  const focus = (e: FocusEvent) => {
    const i = indexOf(e)
    if (i < 0) return
    // Coming in from another row with the controller or the arrows: back to where this row was.
    const was = places.get(key)
    if (document.documentElement.dataset.gamepad && was != null && was !== i && !box.current!.contains(e.relatedTarget)) {
      const el = box.current!.querySelector<HTMLElement>(`[data-i="${Math.min(was, items.length - 1)}"]`)
      if (el && el !== e.target) return void queueMicrotask(() => { el.focus({ preventScroll: true }); el.scrollIntoView({ block: 'center', inline: 'nearest' }) })
    }
    places.set(key, i)
    setAt(i)
    onFocus?.(items[i])
  }

  return (
    <section data-row={id}>
      <h2 className="tv-h2">{title}</h2>
      <div ref={box} onFocus={focus} onScroll={e => setFirst(Math.floor(e.currentTarget.scrollLeft / (STRIDE * rem())))}
        className="shelf tv-track" style={{ gap: `${GAP}rem`, height: `${row(wide) + 1.2}rem` }}>
        {start > 0 && <div className="shrink-0" style={{ width: `${start * STRIDE - GAP}rem` }} />}
        {items.slice(start, end).map((item, i) => <Tile key={item.id} item={item} index={start + i} focusId={`${id}/${item.id}`} wide={wide} />)}
        {end < items.length && <div className="h-px shrink-0" style={{ width: `${(items.length - end) * STRIDE - GAP}rem` }} />}
      </div>
    </section>
  )
}

// `letters`: the list is by name, so LT and RT go by first letter; otherwise a screenful.
// Daylight shows it as a list with the focused app beside it, Hat Trick as blocks.
export function Grid({ id, items, letters, onEnd, children }: { id: string; items: Item[]; letters?: boolean; onEnd?: () => void; children?: ReactNode }) {
  const key = `${useLocation().pathname}|${id}`
  const box = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(places.get(key) ?? 0)
  const [top, setTop] = useState(0)
  const { w, h } = useWidth(box)
  const list = useLook().look === 'daylight' && !tiny() // no room for list and pane at the biggest sizes
  const wide = !list && compact(), STRIDE = widthOf(wide) + GAP
  const tall = list ? LINE : row(wide) + (wide ? GAP : 0)
  const cols = list ? 1 : Math.max(1, Math.floor((w / rem() - 1.5 + GAP) / STRIDE)) // 1.5: the sides' padding
  const rows = Math.ceil(items.length / cols), shown = Math.ceil(h / (tall * rem()))
  const now = Math.floor(Math.min(at, Math.max(0, items.length - 1)) / cols)
  const start = Math.max(0, Math.min(top, now) - 2), end = Math.min(rows, Math.max(top + shown, now) + 3)
  // back to the focused tile, again once the width (and so the column count) is known
  useLayoutEffect(() => { if (at) box.current!.querySelector(`[data-i="${at}"]`)?.scrollIntoView({ block: 'center' }) }, [w]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (onEnd && end >= rows - 1) onEnd() }, [onEnd, end, rows])

  useEffect(() => {
    const jump = (e: Event) => {
      const by = (e as CustomEvent<1 | -1>).detail
      const i = letters ? letterJump(items.map(x => x.name), Math.min(at, items.length - 1), by) : Math.max(0, Math.min(items.length - 1, at + by * cols * Math.max(1, shown - 1)))
      places.set(key, i)
      setAt(i)
      setTimeout(() => { const el = box.current?.querySelector<HTMLElement>(`[data-i="${i}"]`); el?.focus({ preventScroll: true }); el?.scrollIntoView({ block: 'center' }) })
    }
    window.addEventListener('tv-jump', jump)
    return () => window.removeEventListener('tv-jump', jump)
  }, [items, at, cols, shown, letters, key])

  const scroller = (
    <div ref={box} className="tv-scroll" onScroll={e => setTop(Math.max(0, Math.floor((e.currentTarget.scrollTop - grid.current!.offsetTop) / (tall * rem()))))}
      onFocus={e => { const i = indexOf(e); if (i >= 0) { places.set(key, i); setAt(i) } }}>
      {children}
      <div ref={grid} className="tv-gridpad" style={{ paddingTop: `${start * tall + 0.75}rem`, paddingBottom: `${(rows - end) * tall + 0.75}rem` }}>
        <div className="tv-grid" style={{ gridTemplateColumns: list ? '1fr' : `repeat(${cols}, ${widthOf(wide)}rem)`, gridAutoRows: `${tall}rem`, columnGap: `${GAP}rem` }}>
          {items.slice(start * cols, end * cols).map((item, i) => <div key={item.id} data-pad-end={(i > 0 && start * cols + i === items.length - 1) || undefined}><Tile line={list} wide={wide} item={item} index={start * cols + i} focusId={`${id}/${item.id}`} /></div>)}
        </div>
      </div>
    </div>
  )
  return list ? <div className="tv-split">{scroller}<About className="tv-pane" item={items[Math.min(at, items.length - 1)]} /></div> : scroller
}
