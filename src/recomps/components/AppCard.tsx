import { memo } from 'react'
import { useNavigate } from 'react-router-dom'
import { ago, aiName, osName, typeName, verdict } from '../format'
import { Picture } from './Picture'
import { AppState } from './AppState'
import type { CatalogApp, Entry, Facets } from '../types'

export const gridClass = 'grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-2 gap-y-4 -mx-2'
// Off-screen cards are skipped when painting; the padding keeps the focus ring inside the card.
export const cardClass = 'flex min-w-0 flex-col p-2 [content-visibility:auto] [contain-intrinsic-size:auto_24rem]'

export const AppCard = memo(function AppCard({ app, entry, consoles }: { app: CatalogApp; entry?: Entry; consoles?: Facets['consoles'] }) {
  const navigate = useNavigate()
  const console = app.consoles?.map(c => consoles?.find(x => x.id === c)?.name ?? c.toUpperCase())[0]
  const v = verdict(app)
  const released = app.verified?.releasedAt ?? app.lastReleaseAt
  const labels = [app.launcher?.setupFiles?.length ? 'Easy setup' : null, aiName(app.aiLevel)].filter(Boolean)
  const game = app.games?.[0]?.title ?? app.name
  return (
    <div className={cardClass}>
      <button data-focus-id={app.slug} onClick={() => navigate(`/recomps/app/${app.slug}`)} className="block w-full rounded-xl text-left">
        <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-white/10">
          <Picture entry={entry} app={app} name={app.projectName} className="h-full w-full" />
          <div className="absolute right-1.5 top-1.5 flex flex-wrap justify-end gap-1">
            {app.supportedOS?.filter(o => o !== 'unknown').map(o => <span key={o} className="rounded bg-black/70 px-1 text-[0.6rem] font-semibold text-white">{o === 'windows' ? 'Win' : osName[o]}</span>)}
          </div>
          {labels.length > 0 && (
            <div className="absolute inset-x-0 bottom-0 flex flex-col bg-gradient-to-t from-black/90 to-transparent px-2 pb-1.5 pt-6 text-[0.65rem] font-bold uppercase tracking-wider">
              {labels.map(l => <span key={l} className={l === 'Easy setup' ? 'text-accent' : 'text-white/80'}>{l}</span>)}
            </div>
          )}
        </div>
        <p className="mt-2 truncate text-[0.65rem] font-semibold uppercase tracking-wider text-muted">{[typeName[app.projectType ?? ''], console].filter(Boolean).join(' · ') || ' '}</p>
        <p className="truncate text-sm font-bold">{app.projectName}</p>
        <p className="truncate text-xs text-gray-400">{game}</p>
        <p className={`truncate text-xs ${v.color}`}>{v.text}</p>
        <p className="truncate text-xs text-muted">{released ? `Updated ${ago(released)}` : ' '}</p>
      </button>
      <div className="mt-2"><AppState app={app} entry={entry} slug={app.slug} /></div>
    </div>
  )
})
