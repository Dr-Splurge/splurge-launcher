import { memo, type MouseEvent } from 'react'
import { ask, Sheet } from '../../recomps/actions'
import { gameName, portName } from '../../recomps/format'
import { bestPort } from '../../recomps/match'
import { hasUpdate, useStore } from '../../recomps/store'
import { AppState } from './AppState'
import { appMenu } from './menus'
import { Picture, shapes, type PictureKind } from './Picture'

import { dragSort } from './Playlists'
import { Badge, Button, Icon, IconButton, Rating } from '../../ui'
import type { Entry } from '../../recomps/types'

export interface Act {
  open: (ports: Entry[], e?: MouseEvent) => void
  menu: (ports: Entry[]) => void
  toggle: (ports: Entry[]) => void
}
interface Props { ports: Entry[]; picture: PictureKind; act: Act; selected: boolean; selecting: boolean; order?: { ids: string[]; save: (ids: string[]) => void } }

type Compared = Omit<Props, 'picture'> & { picture?: PictureKind }
const samePorts = (a: Compared, b: Compared) => a.ports.length === b.ports.length && a.ports.every((p, i) => p === b.ports[i])
  && a.picture === b.picture && a.act === b.act && a.selected === b.selected && a.selecting === b.selecting && a.order === b.order

const Check = ({ on }: { on: boolean }) =>
  <Badge tone="info" className="h-6 w-6 shrink-0 justify-center">{on ? <Icon name="check" /> : null}</Badge>
// X on the controller clicks [data-fav] inside the focused card.
const PadSelect = ({ toggle }: { toggle: () => void }) => <span data-fav hidden onClick={e => { e.stopPropagation(); toggle() }} />

export const Card = memo(function Card({ ports, picture, act, selected, selecting, order }: Props) {
  const entry = bestPort(ports), stacked = ports.length > 1, slug = entry.app?.slug ?? entry.key
  return (
    <div className="p-card flex min-w-0 flex-col p-2 [content-visibility:auto] [contain-intrinsic-size:auto_20rem]"
      {...(order && dragSort(entry.key, order.ids, order.save))} onContextMenu={e => { e.preventDefault(); act.menu(ports) }}>
      <button data-focus-id={entry.key} aria-pressed={selecting ? selected : undefined} onClick={e => act.open(ports, e)} className="ui-tile !w-full">
        <PadSelect toggle={() => act.toggle(ports)} />
        <div className={`ui-tile-art relative ${shapes[picture]}`}>
          <Picture entry={entry} kind={picture} name={portName(entry)} className={`h-full w-full ${entry.installed ? '' : 'opacity-60'}`} />
          {ports.some(hasUpdate) && <Badge tone="info" className="absolute right-1.5 top-1.5">Update</Badge>}
          {entry.missing && <Badge tone="warn" className="absolute inset-x-0 bottom-0 justify-center">Drive not connected</Badge>}
          {entry.withdrawn && <Badge tone="bad" className="absolute left-1.5 top-1.5">Withdrawn</Badge>}
          {stacked && <Badge tone="info" className="absolute bottom-1.5 right-1.5">{ports.length} ports</Badge>}
          {selecting && <span className="absolute left-1.5 top-1.5"><Check on={selected} /></span>}
        </div>
        <p className="ui-tile-title mt-2 truncate">{portName(entry)}</p>
        {entry.app && <Rating app={entry.app} className="mt-1" />}
        <p className="ui-tile-sub truncate">{gameName(entry) || ' '}</p>
      </button>
      <div className="mt-2 flex gap-1.5">
        <div className="min-w-0 flex-1"><AppState app={entry.app} entry={entry} slug={slug} /></div>
        <IconButton icon="more" className="shrink-0" label={`Menu for ${portName(entry)}`} onClick={() => act.menu(ports)} />
      </div>
    </div>
  )
}, samePorts)

export const ListRow = memo(function ListRow({ ports, act, selected, selecting, open, order }: Omit<Props, 'picture'> & { open: boolean }) {
  const entry = bestPort(ports)
  const job = useStore(s => s.jobs.some(j => j.key === entry.key && (j.state === 'downloading' || j.state === 'queued' || j.state === 'checking' || j.state === 'unpacking')))
  const state = job ? 'Installing' : entry.running ? 'Running' : hasUpdate(entry) ? 'Update' : entry.installed ? 'Installed' : ''
  return (
    <button data-focus-id={entry.key} aria-current={open || undefined} aria-pressed={selecting ? selected : undefined} onClick={e => act.open(ports, e)}
      {...(order && dragSort(entry.key, order.ids, order.save))} onContextMenu={e => { e.preventDefault(); act.menu(ports) }}
      data-state={open || selected ? 'selected' : undefined}
      className="p-row ui-row w-full !flex-nowrap px-2 py-1.5 text-left [content-visibility:auto] [contain-intrinsic-size:auto_3.25rem]">
      <PadSelect toggle={() => act.toggle(ports)} />
      {selecting && <Check on={selected} />}
      <Picture entry={entry} kind="icon" name="" className="h-10 w-10 shrink-0 rounded-md" />
      <span className="min-w-0 flex-1">
        <span className="ui-row-title block truncate">{portName(entry)}</span>
        {entry.app && <Rating app={entry.app} variant="line" className="!flex-wrap" />}
        <span className="ui-row-note block truncate">{[ports.length > 1 ? `${ports.length} ports` : '', gameName(entry)].filter(Boolean).join(' · ')}</span>
      </span>
      {state && <Badge tone={state === 'Update' ? 'info' : 'good'} className="shrink-0">{state}</Badge>}
    </button>
  )
}, (a, b) => samePorts(a, b) && a.open === b.open)

function Ports({ keys, open, done }: { keys: string[]; open: (e: Entry) => void; done: () => void }) {
  const ports = useStore(s => s.library).filter(e => keys.includes(e.key))
  if (!ports.length) return null
  return (
    <Sheet title={gameName(ports[0]) || portName(ports[0])} actions={<Button onClick={done}>Close</Button>}>
      {ports.map(e => (
        <div key={e.key} className="ui-row !flex-nowrap p-2">
          <Picture entry={e} name="" className="h-16 w-11 shrink-0 rounded-md" />
          <button onClick={() => { done(); open(e) }} className="min-w-0 flex-1 rounded text-left">
            <span className="ui-row-title block truncate">{portName(e)}</span>
            {e.app && <Rating app={e.app} className="mt-0.5 max-w-[12rem]" />}
            <span className="ui-row-note block truncate">{e.installed ? `Installed ${e.installed.version}` : 'Not installed'}</span>
          </button>
          {e.app && <div className="w-24 shrink-0"><AppState app={e.app} entry={e} slug={e.app.slug} /></div>}
          <IconButton icon="more" className="shrink-0" label={`Menu for ${portName(e)}`} onClick={() => { done(); setTimeout(() => appMenu(e, [], () => open(e))) }} />
        </div>
      ))}
    </Sheet>
  )
}
export const showPorts = (ports: Entry[], open: (e: Entry) => void) => ask(done => <Ports keys={ports.map(p => p.key)} open={open} done={() => done()} />)
