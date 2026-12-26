import { memo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ago, aiName, osName, typeName, verdict } from '../format'
import { Picture, shapes } from './Picture'
import { AppState } from './AppState'
import { catalogMenu } from './menus'
import { MoreIcon } from './Icons'
import { Button } from './ui'
import { install, play } from '../actions'
import { canInstall } from '../format'
import { useStore } from '../store'
import { useConsoleName } from './Filters'
import type { CatalogApp, Entry } from '../types'

export const gridClass = 'grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-2 gap-y-4 -mx-2'
// Off-screen cards are skipped when painting; the padding keeps the focus ring inside the card.
export const cardClass = 'flex min-w-0 flex-col p-2 [content-visibility:auto] [contain-intrinsic-size:auto_24rem]'

// Opens an app, telling its page which apps were beside it, for the previous and next arrows.
export function useOpenApp() {
  const navigate = useNavigate()
  return (slug: string, from?: Element | null) => {
    const list = [...(from?.closest('[data-list]')?.querySelectorAll<HTMLElement>('[data-app]') ?? [])].map(e => e.dataset.app!)
    navigate(`/recomps/app/${slug}`, { state: { list: [...new Set(list)] } })
  }
}

interface Props {
  app: CatalogApp; entry?: Entry
  selected?: boolean; selecting?: boolean; onToggle?: (app: CatalogApp) => void
}
export const AppCard = memo(function AppCard({ app, entry, selected, selecting, onToggle }: Props) {
  const openApp = useOpenApp()
  const click = useStore(s => s.discover?.click)
  const look = useStore(s => s.discover?.card)
  const show = (part: string) => !look?.off?.includes(part)
  const line = look?.wrap ? 'break-words' : 'truncate'
  const consoleName = useConsoleName()
  const console = app.consoles?.map(consoleName)[0]
  const v = verdict(app)
  const released = app.verified?.releasedAt ?? app.lastReleaseAt
  const labels = [app.launcher?.setupFiles?.length ? 'Easy setup' : null, aiName(app.aiLevel)].filter(Boolean)
  const game = app.games?.[0]?.title ?? app.name
  const open = (from: Element) => {
    if (selecting) return onToggle!(app)
    if (click === 'none') return
    if (click === 'get' && entry?.installed && !entry.running) return void play(entry.key)
    if (click === 'get' && !entry?.installed && canInstall(app)) return void install(app.slug)
    openApp(app.slug, from)
  }
  return (
    <div className={cardClass} onContextMenu={e => { e.preventDefault(); catalogMenu(app, entry, () => openApp(app.slug, e.currentTarget)) }}>
      <button data-focus-id={app.slug} data-app={app.slug} aria-pressed={selecting ? !!selected : undefined} onClick={e => open(e.currentTarget)} className="block w-full rounded-xl text-left">
        {onToggle && <span data-fav hidden onClick={e => { e.stopPropagation(); onToggle(app) }} />}
        <div className={`relative ${look?.wide ? shapes.wide : shapes.box} overflow-hidden rounded-xl border ${selected ? 'border-accent ring-2 ring-accent' : 'border-white/10'}`}>
          <Picture entry={entry} app={app} kind={look?.wide ? 'wide' : 'box'} name={app.projectName} className="h-full w-full" />
          {selecting && <span className={`absolute left-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md border-2 text-sm font-bold ${selected ? 'border-accent bg-accent' : 'border-white/70 bg-black/60'}`}>{selected && '✓'}</span>}
          <div className="absolute right-1.5 top-1.5 flex flex-wrap justify-end gap-1">
            {show('systems') && app.supportedOS?.filter(o => o !== 'unknown').map(o => <span key={o} className="rounded bg-black/70 px-1 text-[0.6rem] font-semibold text-white">{o === 'windows' ? 'Win' : osName[o]}</span>)}
          </div>
          {show('labels') && labels.length > 0 && (
            <div className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-black/90 to-transparent px-2 pb-1.5 pt-6 text-[0.65rem] font-bold uppercase tracking-wider">
              {labels.map(l => <span key={l} className={l === 'Easy setup' ? 'text-accent' : 'text-white/80'}>{l}</span>)}
            </div>
          )}
        </div>
        {show('kind') && <p className={`mt-2 ${line} text-[0.65rem] font-semibold uppercase tracking-wider text-muted`}>{[typeName[app.projectType ?? ''], console].filter(Boolean).join(' · ') || ' '}</p>}
        <p className={`${show('kind') ? '' : 'mt-2 '}${line} text-sm font-bold`}>{app.projectName}</p>
        {show('game') && <p className={`${line} text-xs text-gray-400`}>{game}</p>}
        {show('verdict') && <p className={`${line} text-xs ${v.color}`}>{v.text}</p>}
        {show('updated') && <p className={`${line} text-xs text-muted`}>{released ? `Updated ${ago(released)}` : ' '}</p>}
      </button>
      <div className="mt-2 flex gap-1.5">
        <div className="min-w-0 flex-1"><AppState app={app} entry={entry} slug={app.slug} /></div>
        <Button className="shrink-0 !px-2 !py-1.5" aria-label={`Menu for ${app.projectName}`}
          onClick={e => { const from = e.currentTarget; catalogMenu(app, entry, () => openApp(app.slug, from), onToggle && !selecting ? [['Select', () => onToggle(app)]] : []) }}><MoreIcon /></Button>
      </div>
    </div>
  )
})
