// A catalog app as a block: poster with an ink caption, its state button and menu under it.
import { ago, aiName, canInstall, osName, typeName } from '../../recomps/format'
import { entryFor, useStore } from '../../recomps/store'
import { install, play } from '../../recomps/actions'
import { useOpenApp } from '../../panels/ports/AppCard'
import { AppState } from '../../panels/ports/AppState'
import { useConsoleName } from '../../panels/ports/Filters'
import { catalogMenu } from '../../panels/ports/menus'
import { Picture } from '../../panels/ports/Picture'
import { Badge, Icon, IconButton, Rating } from '../../ui'
import type { CatalogApp, Entry } from '../../recomps/types'

type Props = { app: CatalogApp; entry?: Entry; selecting?: boolean; selected?: boolean; onToggle?: (app: CatalogApp) => void }

// Honours the Discover card settings: click, pictures, parts and wrapping.
export function Tile({ app, entry, selecting, selected, onToggle }: Props) {
  const openApp = useOpenApp()
  const click = useStore(s => s.discover?.click)
  const look = useStore(s => s.discover?.card)
  const show = (part: string) => !look?.off?.includes(part)
  const consoleName = useConsoleName()
  const released = app.verified?.releasedAt ?? app.lastReleaseAt
  const labels = [app.launcher?.setupFiles?.length ? 'Easy setup' : null, aiName(app.aiLevel)].filter(Boolean) as string[]
  const open = (from: Element) => {
    if (selecting) return onToggle!(app)
    if (click === 'none') return
    if (click === 'get' && entry?.installed && !entry.running) return void play(entry.key)
    if (click === 'get' && !entry?.installed && canInstall(app)) return void install(app.slug)
    openApp(app.slug, from)
  }
  return (
    <div className="ht-tile" data-wrap={look?.wrap || undefined} onContextMenu={e => { e.preventDefault(); catalogMenu(app, entry, () => openApp(app.slug, e.currentTarget)) }}>
      <button type="button" className="ht-cover" data-focus-id={app.slug} data-app={app.slug} aria-pressed={selecting ? !!selected : undefined} onClick={e => open(e.currentTarget)}>
        {onToggle && <span data-fav hidden onClick={e => { e.stopPropagation(); onToggle(app) }} />}
        <span className="ht-art" data-wide={look?.wide || undefined}>
          <Picture entry={entry} app={app} kind={look?.wide ? 'wide' : 'box'} name={app.projectName} className="h-full w-full" />
          <span className="ht-marks">
            {selecting && <Badge tone="info">{selected ? <Icon name="check" /> : 'Pick'}</Badge>}
            {show('systems') && app.supportedOS?.filter(o => o !== 'unknown').map(o => <Badge key={o} tone="info">{o === 'windows' ? 'Win' : osName[o]}</Badge>)}
            {show('labels') && labels.map(l => <Badge key={l} tone={l === 'Easy setup' ? 'good' : 'info'}>{l}</Badge>)}
          </span>
        </span>
        <span className="ht-cap">
          <strong>{app.projectName}</strong>
          {show('verdict') && <Rating app={app} />}
          {show('kind') && <span>{[typeName[app.projectType ?? ''], app.consoles?.map(consoleName)[0]].filter(Boolean).join(' · ')}</span>}
          {show('game') && <span>{app.games?.[0]?.title ?? app.name}</span>}
          {show('updated') && released ? <span>Updated {ago(released)}</span> : null}
        </span>
      </button>
      <div className="ht-under">
        <div><AppState app={app} entry={entry} slug={app.slug} /></div>
        <IconButton icon="more" label={`Menu for ${app.projectName}`}
          onClick={e => { const from = e.currentTarget; catalogMenu(app, entry, () => openApp(app.slug, from), onToggle && !selecting ? [['Select', () => onToggle(app)]] : []) }} />
      </div>
    </div>
  )
}

export function Tiles({ apps }: { apps: CatalogApp[] }) {
  const library = useStore(s => s.library)
  return <div className="ht-tiles" data-list>{apps.map(a => <Tile key={a.slug} app={a} entry={entryFor(library, a)} />)}</div>
}

