// Tiles, sideways rows and grids. Only what is near the screen is rendered, and each row remembers its place.
import { memo, useEffect, useLayoutEffect, useRef, useState, type FocusEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { jobFraction, portName } from '../format'
import { Picture } from '../../panels/ports/Picture'
import { Rating } from '../../ui'
import { Progress } from '../components/ui'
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

// In rem. Fixed sizes, so what is off screen can be replaced by empty space.
const W = 8.5, GAP = 1, STRIDE = W + GAP, ROW = 18
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize)
const places = new Map<string, number>() // page|row -> the tile the controller was last on

const Tile = memo(function Tile({ item, focusId, index }: { item: Item; focusId: string; index: number }) {
  const navigate = useNavigate()
  const job = useStore(s => jobFor(s.jobs, item.entry?.key ?? item.app?.catalogId))
  const badge = item.entry && hasUpdate(item.entry) ? ['Update', 'bg-go'] : item.entry?.running ? ['Running', 'bg-emerald-600'] : item.entry?.installed ? ['Installed', 'bg-accent'] : null
  return (
    <button data-focus-id={focusId} data-i={index} onClick={() => navigate(pageOf(item))} className="tv-tile relative block w-[8.5rem] shrink-0 rounded-xl text-left">
      <div className="relative h-[12.75rem] overflow-hidden rounded-xl border border-white/10">
        <Picture entry={item.entry} app={item.app} name={item.name} className="h-full w-full" />
        {badge && !job && <span className={`absolute left-1.5 top-1.5 rounded px-1.5 text-[0.65rem] font-bold uppercase ${badge[1]}`}>{badge[0]}</span>}
        {job && <div className="absolute inset-x-1.5 bottom-1.5"><Progress value={jobFraction(job)} /></div>}
      </div>
      <p className="mt-1.5 h-6 truncate text-sm font-semibold">{item.name}</p>
      {item.app && <Rating app={item.app} variant="card" className="mt-1" />}
    </button>
  )
})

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

export function Row({ id, title, items, onFocus }: { id: string; title: string; items: Item[]; onFocus?: (item: Item) => void }) {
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
      <h2 className="px-10 text-lg font-bold">{title}</h2>
      <div ref={box} onFocus={focus} onScroll={e => setFirst(Math.floor(e.currentTarget.scrollLeft / (STRIDE * rem())))}
        className="shelf flex h-[18rem] items-start overflow-x-auto overflow-y-hidden px-10 pt-3" style={{ gap: `${GAP}rem` }}>
        {start > 0 && <div className="shrink-0" style={{ width: `${start * STRIDE - GAP}rem` }} />}
        {items.slice(start, end).map((item, i) => <Tile key={item.id} item={item} index={start + i} focusId={`${id}/${item.id}`} />)}
        {end < items.length && <div className="h-px shrink-0" style={{ width: `${(items.length - end) * STRIDE - GAP}rem` }} />}
      </div>
    </section>
  )
}

// `letters`: the list is by name, so LT and RT go by first letter; otherwise a screenful.
export function Grid({ id, items, letters, onEnd, children }: { id: string; items: Item[]; letters?: boolean; onEnd?: () => void; children?: ReactNode }) {
  const key = `${useLocation().pathname}|${id}`
  const box = useRef<HTMLDivElement>(null), grid = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(places.get(key) ?? 0)
  const [top, setTop] = useState(0)
  const { w, h } = useWidth(box)
  const cols = Math.max(1, Math.floor((w / rem() - 5 + GAP) / STRIDE))
  const rows = Math.ceil(items.length / cols), shown = Math.ceil(h / (ROW * rem()))
  const now = Math.floor(Math.min(at, Math.max(0, items.length - 1)) / cols)
  const start = Math.max(0, Math.min(top, now) - 2), end = Math.min(rows, Math.max(top + shown, now) + 3)
  useLayoutEffect(() => { if (at) box.current!.scrollTop = grid.current!.offsetTop + (Math.floor(at / cols) - 1) * ROW * rem() }, []) // eslint-disable-line react-hooks/exhaustive-deps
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

  return (
    <div ref={box} className="min-h-0 flex-1 overflow-y-auto pb-6" onScroll={e => setTop(Math.max(0, Math.floor((e.currentTarget.scrollTop - grid.current!.offsetTop) / (ROW * rem()))))}
      onFocus={e => { const i = indexOf(e); if (i >= 0) { places.set(key, i); setAt(i) } }}>
      {children}
      <div ref={grid} className="px-10" style={{ paddingTop: `${start * ROW + 0.75}rem`, paddingBottom: `${(rows - end) * ROW}rem` }}>
        <div className="grid justify-center" style={{ gridTemplateColumns: `repeat(${cols}, ${W}rem)`, gridAutoRows: `${ROW}rem`, columnGap: `${GAP}rem` }}>
          {items.slice(start * cols, end * cols).map((item, i) => <div key={item.id}><Tile item={item} index={start * cols + i} focusId={`${id}/${item.id}`} /></div>)}
        </div>
      </div>
    </div>
  )
}
