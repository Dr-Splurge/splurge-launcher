// Discover's front page: featured slides, then shelves that load as they scroll near.
import { heroFor, verdict } from '../../format'
import { entryFor, setDiscover, useStore } from '../../store'
import { orderShelves, type Shelf } from '../../discover'
import { AppCard } from '../../components/AppCard'
import { ask, Sheet } from '../../actions'
import { move } from '../../components/Playlists'
import { Toggle } from '../../components/menus'
import { Button, Failed, Offline, Spinner } from '../../components/ui'
import type { AppQuery } from '../../types'
import { useFeatured } from '../../../core/ports/shelf'
import { useNearShelf } from '../../../core/ports/shelf'

function Slides() {
  const { open, ui, library, data, error, retry, slides, at, setAt, setHeld, n, step } = useFeatured()
  if (!n) return <div className="h-64 rounded-2xl border border-white/10 bg-surface/60">{error ? <Failed message={error} retry={retry} /> : !data && <Spinner />}</div>
  const app = slides[at % n]
  const v = verdict(app)
  return (
    <section aria-label="Featured" className="relative h-64 overflow-hidden rounded-2xl border border-white/10"
      onFocus={() => setHeld(true)} onBlur={() => setHeld(false)} onMouseEnter={() => setHeld(true)} onMouseLeave={() => setHeld(false)}>
      <img key={app.slug} src={heroFor(app).find(Boolean)} alt="" className="fade-in absolute inset-0 h-full w-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-r from-surface-dark via-surface-dark/70 to-transparent" />
      <div className="relative flex h-full max-w-[60%] flex-col justify-end p-6">
        <h2 className="truncate text-3xl font-black">{app.projectName}</h2>
        <p className="line-clamp-2 text-sm text-gray-200">{app.description ?? app.games?.[0]?.title}</p>
        <p className={`mt-1 text-xs font-semibold ${v.color}`}>{v.text}</p>
        <div className="mt-3 flex items-center gap-3">
          <Button kind="primary" data-focus-id="slide" onClick={() => open(app.slug)}>View</Button>
          {n > 1 && <>
            <Button className="!px-3" aria-label="Previous" onClick={() => step(-1)}>‹</Button>
            <div className="flex gap-1.5">
              {slides.map((s, i) => <button key={s.slug} tabIndex={-1} aria-label={s.projectName} aria-current={s === app} onClick={() => setAt(i)}
                className={`h-2 rounded-full transition-all ${s === app ? 'w-5 bg-accent' : 'w-2 bg-white/40 hover:bg-white/70'}`} />)}
            </div>
            <Button className="!px-3" aria-label="Next" onClick={() => step(1)}>›</Button>
          </>}
        </div>
      </div>
    </section>
  )
}

function Row({ shelf, seeAll }: { shelf: Shelf; seeAll: (q: AppQuery) => void }) {
  const { ui, library, box, row, near, data, error, retry, items, scroll } = useNearShelf(shelf)
  if (data && !items.length) return null
  return (
    <section ref={box} className="mt-6 min-h-[22rem]" aria-label={shelf.title}>
      <div className="mb-1 flex items-center gap-2">
        <h2 className="flex-1 text-lg font-black">{shelf.title}</h2>
        <Button kind="quiet" className="!py-1 !text-xs" onClick={() => seeAll(shelf.query)}>See all</Button>
        <Button className="!px-3 !py-1" aria-label={`Scroll ${shelf.title} left`} onClick={() => scroll(-1)}>‹</Button>
        <Button className="!px-3 !py-1" aria-label={`Scroll ${shelf.title} right`} onClick={() => scroll(1)}>›</Button>
      </div>
      {data?.stale && <Offline />}
      {error ? <Failed message={error} retry={retry} /> : !data ? <Spinner /> : (
        <div ref={row} data-list className="-mx-2 flex items-start overflow-x-auto [scrollbar-width:none]">
          {items.map(a => <div key={a.catalogId || a.id} className="w-44 shrink-0"><AppCard app={a} entry={entryFor(library, a)} /></div>)}
        </div>
      )}
    </section>
  )
}

function Shelves({ done }: { done: () => void }) {
  const ui = useStore(s => s.discover!)
  const list = orderShelves(ui.order), ids = list.map(s => s.id)
  return (
    <Sheet title="Shelves" actions={<><Button onClick={() => setDiscover({ order: [], off: [] })}>Reset</Button><Button kind="primary" onClick={done}>Done</Button></>}>
      {list.map((s, i) => {
        const on = !ui.off.includes(s.id)
        return (
          <div key={s.id} className="flex items-center gap-2">
            <span className={`flex-1 ${on ? 'text-white' : 'text-muted'}`}>{s.title}</span>
            <Toggle on={on} aria-label={`Show ${s.title}`} onClick={() => setDiscover({ off: on ? [...ui.off, s.id] : ui.off.filter(x => x !== s.id) })}>{on ? 'Shown' : 'Hidden'}</Toggle>
            <Button className="!px-3 !py-1" aria-label={`Move ${s.title} up`} aria-disabled={!i} onClick={() => setDiscover({ order: move(ids, s.id, i - 1) })}>↑</Button>
            <Button className="!px-3 !py-1" aria-label={`Move ${s.title} down`} aria-disabled={i === list.length - 1} onClick={() => setDiscover({ order: move(ids, s.id, i + 1) })}>↓</Button>
          </div>
        )
      })}
    </Sheet>
  )
}

export function Front({ seeAll }: { seeAll: (q: AppQuery) => void }) {
  const ui = useStore(s => s.discover!)
  return (
    <div>
      <Slides />
      {orderShelves(ui.order).filter(s => !ui.off.includes(s.id)).map(s => <Row key={s.id} shelf={s} seeAll={seeAll} />)}
      <div className="mt-4 flex justify-center"><Button onClick={() => ask(done => <Shelves done={() => done()} />)}>Edit shelves…</Button></div>
    </div>
  )
}
