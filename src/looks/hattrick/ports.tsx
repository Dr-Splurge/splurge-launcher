// Recomps and Ports screens: the shared pages do the work, these frame them for Hat Trick (ports.css).
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { recomps } from '../../recomps/api'
import type { SetupSlot } from '../../recomps/types'
import { Icon } from '../../ui'
import { useStore } from '../../recomps/store'
import { Library } from '../../recomps/pages/Library'
import { Discover } from '../../recomps/pages/Discover'
import { AppView } from '../../recomps/pages/AppPage'
import { GamePage } from '../../recomps/pages/GamePage'
import { DeveloperPage } from '../../recomps/pages/DeveloperPage'
import { Downloads } from '../../recomps/pages/Downloads'
import { Settings } from '../../recomps/pages/Settings'
import { artwork } from '../../panels/ports/Artwork'
import { gameFiles } from '../../panels/ports/GameFiles'
import { LookRows } from '../../panels/shared/LookRows'
import { usePortModsOverview } from '../../core/ports/mods'
import { ground } from './common'

// The wall is sized by real playtime: the most played takes a double cell.
function PortLibrary() {
  const library = useStore(s => s.library)
  const big = [...library ?? []].filter(e => e.playMs).sort((a, b) => b.playMs! - a.playMs!).slice(0, 1)
  return (
    <div className="ht-screen ht-plib">
      {big.map(e => {
        const card = `.ht-plib .grid > .p-card:has([data-focus-id="${CSS.escape(e.key)}"])`
        return <style key={e.key}>{`${card}{grid-area:span 2/span 2}${card} .ui-tile{flex:1;display:flex;flex-direction:column}${card} .ui-tile-art{flex:1 1 0;min-height:0;aspect-ratio:auto}`}</style>
      })}
      <Library />
    </div>
  )
}

const PortDiscover = () => <div className="ht-screen ht-pdisc"><Discover /></div>

// Only for ports that ask for files; opens the missing ones, or the first to change it.
function FilesDoor({ appKey }: { appKey: string }) {
  const [slots, setSlots] = useState<SetupSlot[]>([])
  useEffect(() => { recomps.setup(appKey).then(s => setSlots(s.slots), () => {}) }, [appKey])
  if (!slots.length) return null
  return <button type="button" onClick={() => gameFiles(appKey, slots.some(s => s.state === 'missing') ? undefined : slots[0].id)}>Game files</button>
}

function Port() {
  const slug = useParams().slug!
  return (
    <div className="ht-screen ht-port">
      <AppView key={slug} slug={slug} doors={e => e && <>
        <button type="button" onClick={() => artwork(e.key)}>Artwork</button>
        {e.installed && <FilesDoor appKey={e.key} />}
      </>} />
    </div>
  )
}

const PortGame = () => <div className="ht-screen"><GamePage /></div>
const Developer = () => <div className="ht-screen"><DeveloperPage /></div>

const PortDownloads = () => (
  <div className="ht-screen ht-downloads">
    <Downloads />
  </div>
)

function PortMods() {
  const rows = usePortModsOverview()
  return (
    <div className="ht-screen">
      <div className="ht-head"><h1>Port mods</h1></div>
      {rows.length === 0 && <p>No app in your library has mods.</p>}
      <div className="ht-pmods">
        {rows.map(({ entry, installed }) => (
          <Link key={entry.key} data-focus-id={entry.key} to={`/recomps/app/${entry.app?.slug ?? entry.key}`} style={ground(entry.name)}>
            <strong>{entry.name}</strong><span>{installed} installed</span><Icon name="chevronRight" />
          </Link>
        ))}
      </div>
    </div>
  )
}

const PortSettings = () => (
  <div className="ht-screen ht-settings">
    <div className="ht-head"><h1>Port settings</h1></div>
    <section><LookRows /></section>
    <Settings />
  </div>
)

export const ports = { portLibrary: PortLibrary, discover: PortDiscover, port: Port, gameGroup: PortGame, developer: Developer, portDownloads: PortDownloads, portMods: PortMods, portSettings: PortSettings }
