import { memo, type MouseEvent } from 'react'
import { ask, Sheet } from '../../actions'
import { gameName, portName, verdict } from '../../format'
import { bestPort } from '../../match'
import { hasUpdate, useStore } from '../../store'
import { AppState } from '../../components/AppState'
import { appMenu } from '../../components/menus'
import { Picture, shapes, type PictureKind } from '../../components/Picture'
import { Rating } from '../../components/Rating'
import { dragSort } from '../../components/Playlists'
import { MoreIcon } from '../../components/Icons'
import { Button } from '../../components/ui'
import type { Entry } from '../../types'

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
  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-2 text-sm font-bold ${on ? 'border-accent bg-accent' : 'border-white/70 bg-black/60'}`}>{on && '✓'}</span>
// X on the controller clicks [data-fav] inside the focused card.
const PadSelect = ({ toggle }: { toggle: () => void }) => <span data-fav hidden onClick={e => { e.stopPropagation(); toggle() }} />

export const Card = memo(function Card({ ports, picture, act, selected, selecting, order }: Props) {
  const entry = bestPort(ports), stacked = ports.length > 1, slug = entry.app?.slug ?? entry.key
  return (
    <div className="flex min-w-0 flex-col p-2 [content-visibility:auto] [contain-intrinsic-size:auto_20rem]"
      {...(order && dragSort(entry.key, order.ids, order.save))} onContextMenu={e => { e.preventDefault(); act.menu(ports) }}>
      <button data-focus-id={entry.key} aria-pressed={selecting ? selected : undefined} onClick={e => act.open(ports, e)} className="block w-full rounded-xl text-left">
        <PadSelect toggle={() => act.toggle(ports)} />
        <div className={`relative overflow-hidden rounded-xl border ${selected ? 'border-accent ring-2 ring-accent' : 'border-white/10'} ${shapes[picture]}`}>
          <Picture entry={entry} kind={picture} name={portName(entry)} className={`h-full w-full ${entry.installed ? '' : 'opacity-60'}`} />
          {ports.some(hasUpdate) && <span className="absolute right-1.5 top-1.5 rounded bg-go px-1.5 text-[0.65rem] font-bold">Update</span>}
          {entry.missing && <span className="absolute inset-x-0 bottom-0 bg-amber-500/90 px-1.5 py-0.5 text-center text-[0.65rem] font-bold text-black">Drive not connected</span>}
          {entry.withdrawn && <span className="absolute left-1.5 top-1.5 rounded bg-red-600 px-1.5 text-[0.65rem] font-bold">Withdrawn</span>}
          {stacked && <span className="absolute bottom-1.5 right-1.5 rounded bg-black/75 px-1.5 text-[0.65rem] font-bold">{ports.length} ports</span>}
          {selecting && <span className="absolute left-1.5 top-1.5"><Check on={selected} /></span>}
        </div>
        <p className="mt-2 truncate text-sm font-bold">{portName(entry)}</p>
        <p className="truncate text-xs text-gray-400">{gameName(entry) || ' '}</p>
        {entry.app && <Rating app={entry.app} className="mt-1" />}
      </button>
      <div className="mt-2 flex gap-1.5">
        <div className="min-w-0 flex-1"><AppState app={entry.app} entry={entry} slug={slug} /></div>
        <Button className="shrink-0 !px-2 !py-1.5" aria-label={`Menu for ${portName(entry)}`} onClick={() => act.menu(ports)}><MoreIcon /></Button>
      </div>
    </div>
  )
}, samePorts)

export const ListRow = memo(function ListRow({ ports, act, selected, selecting, open, order }: Omit<Props, 'picture'> & { open: boolean }) {
  const entry = bestPort(ports)
  const job = useStore(s => s.jobs.some(j => j.key === entry.key && (j.state === 'downloading' || j.state === 'queued' || j.state === 'checking' || j.state === 'unpacking')))
  const state = job ? 'Installing' : entry.running ? 'Running' : hasUpdate(entry) ? 'Update' : entry.installed ? 'Installed' : ''
  return (
    <button data-focus-id={entry.key} aria-current={open} aria-pressed={selecting ? selected : undefined} onClick={e => act.open(ports, e)}
      {...(order && dragSort(entry.key, order.ids, order.save))} onContextMenu={e => { e.preventDefault(); act.menu(ports) }}
      className={`flex w-full items-center gap-2.5 rounded-lg border px-2 py-1.5 text-left [content-visibility:auto] [contain-intrinsic-size:auto_3.25rem] ${open || selected ? 'border-accent/60 bg-accent/20' : 'border-transparent hover:bg-white/5'}`}>
      <PadSelect toggle={() => act.toggle(ports)} />
      {selecting && <Check on={selected} />}
      <Picture entry={entry} kind="icon" name="" className="h-10 w-10 shrink-0 rounded-md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{portName(entry)}</span>
        <span className="block truncate text-xs text-gray-400">{!!entry.app?.reviewCount && <span className={`font-semibold ${verdict(entry.app).color}`}>{verdict(entry.app).label} · </span>}{[ports.length > 1 ? `${ports.length} ports` : '', gameName(entry)].filter(Boolean).join(' · ')}</span>
      </span>
      {state && <span className={`shrink-0 text-[0.65rem] font-bold ${state === 'Update' ? 'text-go' : 'text-muted'}`}>{state}</span>}
    </button>
  )
}, (a, b) => samePorts(a, b) && a.open === b.open)

function Ports({ keys, open, done }: { keys: string[]; open: (e: Entry) => void; done: () => void }) {
  const ports = useStore(s => s.library).filter(e => keys.includes(e.key))
  if (!ports.length) return null
  return (
    <Sheet title={gameName(ports[0]) || portName(ports[0])} actions={<Button onClick={done}>Close</Button>}>
      {ports.map(e => (
        <div key={e.key} className="flex items-center gap-3 rounded-lg bg-white/5 p-2">
          <Picture entry={e} name="" className="h-16 w-11 shrink-0 rounded-md" />
          <button onClick={() => { done(); open(e) }} className="min-w-0 flex-1 rounded text-left">
            <span className="block truncate font-semibold text-white">{portName(e)}</span>
            <span className="block truncate text-xs text-muted">{e.installed ? `Installed ${e.installed.version}` : 'Not installed'}</span>
            {e.app && <Rating app={e.app} className="mt-0.5 max-w-[12rem]" />}
          </button>
          {e.app && <div className="w-24 shrink-0"><AppState app={e.app} entry={e} slug={e.app.slug} /></div>}
          <Button className="shrink-0 !px-2 !py-1.5" aria-label={`Menu for ${portName(e)}`} onClick={() => { done(); setTimeout(() => appMenu(e, [], () => open(e))) }}><MoreIcon /></Button>
        </div>
      ))}
    </Sheet>
  )
}
export const showPorts = (ports: Entry[], open: (e: Entry) => void) => ask(done => <Ports keys={ports.map(p => p.key)} open={open} done={() => done()} />)
