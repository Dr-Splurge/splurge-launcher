// The catalog's own tags on an app, and which of them you want to see.
import { ask, Sheet } from '../../recomps/actions'
import { visibleTags, type TagPrefs } from '../../recomps/pure'
import { getState, setWindow, useStore } from '../../recomps/store'
import { Toggle } from './menus'
import { Button, Chip } from '../../ui'
import type { CatalogApp, Facets } from '../../recomps/types'

const none: TagPrefs = { hidden: [], per: {} }
const flip = (list: string[], v: string) => (list.includes(v) ? list.filter(x => x !== v) : [...list, v])

function Edit({ app, words, done }: { app: CatalogApp; words: string[]; done: () => void }) {
  const prefs = useStore(s => s.window.tags) ?? none
  const set = (patch: Partial<TagPrefs>) => setWindow({ tags: { ...prefs, ...patch } })
  const seen = () => [...new Set([...getState().library.flatMap(e => e.app?.tags ?? []), ...app.tags ?? []])]
  const here = prefs.per[app.slug] ?? []
  const fixed = new Set(words.map(w => w.toLowerCase()))
  return (
    <div className="p-catalog-tags contents"><Sheet title="Catalog tags" actions={<Button kind="main" onClick={done}>Done</Button>}>
      {app.tags!.map(t => (
        <div key={t} className="flex flex-wrap items-center gap-2">
          <span className="min-w-0 flex-1 break-words">{t}</span>
          {fixed.has(t.toLowerCase()) ? <span className="text-xs ui-row-note">Console tag, always shown</span> : <>
            <Toggle on={here.includes(t)} onClick={() => set({ per: { ...prefs.per, [app.slug]: flip(here, t) } })}>Hide here</Toggle>
            <Toggle on={prefs.hidden.includes(t)} onClick={() => set({ hidden: flip(prefs.hidden, t) })}>Hide everywhere</Toggle>
            {prefs.known && !prefs.known.includes(t) && <Button className="!py-1 !text-xs" onClick={() => set({ known: [...prefs.known!, t] })}>New: show it</Button>}
          </>}
        </div>
      ))}
      <Toggle on={!!prefs.known} onClick={() => set({ known: prefs.known ? undefined : seen() })}>Hide new tags by themselves</Toggle>
    </Sheet></div>
  )
}

export function CatalogTags({ app, consoles }: { app: CatalogApp; consoles: Facets['consoles'] }) {
  const prefs = useStore(s => s.window.tags) ?? none
  if (!app.tags?.length) return null
  const words = consoles.flatMap(c => [c.id, c.name, c.brand])
  return (
    <div className="p-catalog-tags col-span-full">
      <p className="text-xs ui-row-note">Tags</p>
      <div className="my-1 flex flex-wrap gap-1">{visibleTags(app.tags, words, prefs, app.slug).map(t => <Chip key={t} className="!whitespace-normal">{t}</Chip>)}</div>
      <Button kind="quiet" className="!px-1 !py-0.5 !text-xs" onClick={() => ask(done => <Edit app={app} words={words} done={() => done()} />)}>Choose tags…</Button>
    </div>
  )
}
