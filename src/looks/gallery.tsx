// Every part in every state, for judging the looks. Development only: the app opens it with #/gallery.
import { useEffect, useState, type ReactNode } from 'react'
import {
  Badge, Button, Chip, Choice, Clock, Cover, CoverTile, Dialog, Empty, Facts, Failed, Field, Glyph, Icon, IconButton, Link, Menu, Progress,
  Rating, Row, Section, Segmented, Sheet, Shelf, Skeleton, Slider, Switch, Tabs, Toast, WindowButtons, type IconName
} from '../ui'
import lucide from './daylight/icons'
import { setLook, useLook } from './look'
import './daylight/tokens.css'
import './daylight/parts.css'
import './hattrick/tokens.css'
import './hattrick/parts.css'

export const galleryAllowed = () => import.meta.env.DEV || !!localStorage.getItem('splurge-gallery')

const params = new URLSearchParams(location.hash.split('?')[1] ?? location.search)
const states = ['rest', 'hover', 'pressed', 'focus', 'selected', 'disabled', 'busy'] as const
type State = (typeof states)[number]

const props = (s: State) => ({
  'data-state': s === 'rest' || s === 'disabled' || s === 'busy' ? undefined : s,
  disabled: s === 'disabled', busy: s === 'busy'
})
const no = () => {}

const art = (a: string, b: string, w = 200, h = 300) => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${a}"/><circle cx="${w * .7}" cy="${h * .3}" r="${h * .18}" fill="${b}"/><path d="M0 ${h * .75}L${w * .4} ${h * .5}L${w} ${h * .85}V${h}H0z" fill="${b}" opacity=".6"/></svg>`)}`
const covers = [art('#1d5c63', '#f2b134'), art('#7a2e3b', '#f4d6a0'), art('#22405f', '#8ed1c4'), art('#4d5b2a', '#e6e27a'), art('#5b3a78', '#ff9f7a'), art('#8a4a1f', '#ffe0b5')]
const games = ['Lantern Drift', 'Cobalt Orchard', 'Paper Comet', 'The Very Long Name of a Game That Needs Two Lines and Then Some', 'Moss Signal', 'Tin Harbour']

const report = (reviewCount: number, reportIssues = 0, reportMinor = 0, reportBroken = 0) => ({ reviewCount, reportIssues, reportMinor, reportBroken })
const reports = [report(128, 14, 9, 4), report(37, 16, 7, 5), report(9, 1, 0, 6), report(0)]

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <Section title={title} className="mb-8">{children}</Section>
)
const States = ({ name, only = states, draw }: { name: string; only?: readonly State[]; draw: (s: State) => ReactNode }) => (
  <div className="flex items-start gap-3 flex-wrap mb-4">
    <span style={{ width: '7rem', color: 'var(--soft)' }}>{name}</span>
    {only.map(s => (
      <figure key={s} className="flex flex-col items-start gap-1">
        {draw(s)}
        <figcaption style={{ color: 'var(--soft)', fontSize: '.65rem' }}>{s}</figcaption>
      </figure>
    ))}
  </div>
)

const band: [string, IconName][] = [['Home', 'home'], ['Library', 'library'], ['Browse', 'browse'], ['Downloads', 'downloads'], ['Settings', 'settings']]

function Band() {
  return (
    <div className="ht-band">
      <div className="ht-hints"><span><Glyph k="A" />Open</span><span><Glyph k="B" />Back</span></div>
      <nav>
        {band.map(([label, icon], i) => (
          <button key={label} type="button" className="ht-band-item" aria-current={i === 1 ? 'page' : undefined}
            data-state={i === 2 ? 'hover' : undefined} disabled={i === 4}>
            <Icon name={icon} />{label}
            {i === 3 && <Badge tone="bad">2</Badge>}
          </button>
        ))}
      </nav>
      <div className="ht-hints"><span><Glyph k="X" />Favorite</span><span><Glyph k="LB" /><Glyph k="RB" />Pages</span></div>
    </div>
  )
}

export default function Gallery() {
  const { look, theme } = useLook()
  const [side, setSide] = useState(params.get('side') ?? 'games')
  const [open, setOpen] = useState<string | null>(params.get('open'))
  const [on, setOn] = useState(true)
  const [tab, setTab] = useState('all')
  const [size, setSize] = useState(100)
  useEffect(() => {
    const l = params.get('look'), t = params.get('theme')
    if (l || t) setLook({ ...(l && { look: l as 'daylight' }), ...(t && { theme: t as 'dark' }) })
  }, [])
  useEffect(() => { document.documentElement.dataset.side = side }, [side])
  const close = () => setOpen(null)
  // `full` lets the page grow so one tall screenshot holds it all.
  const full = params.has('full')

  return (
    <div style={{ display: 'grid', gridTemplateRows: 'minmax(0,1fr) auto', gridTemplateColumns: 'minmax(0,1fr)', height: full ? undefined : '100vh' }}>
      <main style={{ overflow: full ? undefined : 'auto', padding: '1.4rem' }}>
        <div className="flex gap-4 flex-wrap items-center mb-6">
          <Segmented items={[{ id: 'daylight', label: 'Daylight' }, { id: 'hattrick', label: 'Hat Trick' }]} at={look} set={look => setLook({ look })} />
          <Segmented items={[{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }]} at={theme} set={theme => setLook({ theme })} />
          <Segmented items={[{ id: 'games', label: 'Games' }, { id: 'ports', label: 'Ports' }]} at={side} set={setSide} />
          <Button onClick={() => setOpen('dialog')}>Dialog</Button>
          <Button onClick={() => setOpen('menu')}>Menu</Button>
          <Button onClick={() => setOpen('sheet')}>Wide dialog</Button>
          <Button onClick={() => setOpen('toast')}>Toast</Button>
          <Clock />
          <WindowButtons />
        </div>

        <Block title="Buttons">
          {(['main', 'plain', 'quiet', 'danger'] as const).map(kind => (
            <States key={kind} name={kind} draw={s => <Button kind={kind} icon={kind === 'main' ? 'play' : kind === 'danger' ? 'trash' : 'folder'} {...props(s)} aria-pressed={s === 'selected' || undefined}>{kind === 'main' ? 'Play' : kind === 'danger' ? 'Remove' : 'Folder'}</Button>} />
          ))}
          <States name="small" draw={s => <Button size="small" {...props(s)} aria-pressed={s === 'selected' || undefined}>See all</Button>} />
          <States name="icon" draw={s => <IconButton icon="heart" label="Favorite" {...props(s)} />} />
          <States name="chip, filter" draw={s => <Chip on={s === 'selected'} onClick={no} {...props(s)}>Racing</Chip>} />
          <div className="flex gap-2 mb-2"><Chip>Puzzle</Chip><Chip>Co-op</Chip></div>
        </Block>

        <Block title="Fields and switches">
          <States name="switch" draw={s => <Switch label="Start with Windows" on={s === 'selected'} set={no} {...props(s)} />} />
          <Switch label="Live switch" on={on} set={setOn} />
          <States name="choice" draw={s => <Choice label="Sort" value="name" options={[['name', 'Name'], ['time', 'Time played']]} set={no} {...props(s)} />} />
          <States name="slider" draw={s => <Slider label="Scale" value={size} min={80} max={150} step={5} unit="%" set={setSize} {...props(s)} />} />
          <States name="field" draw={s => <Field icon="search" placeholder="Search" aria-label="Search" defaultValue={s === 'selected' ? 'lantern' : ''} {...props(s)} />} />
        </Block>

        <Block title="Tabs">
          <Tabs items={[{ id: 'all', label: 'All' }, { id: 'fav', label: 'Favorites' }, { id: 'h', label: 'Hover', 'data-state': 'hover' }, { id: 'p', label: 'Pressed', 'data-state': 'pressed' }, { id: 'f', label: 'Focus', 'data-state': 'focus' }, { id: 'd', label: 'Disabled', disabled: true }, { id: 'b', label: 'Busy', busy: true }]} at={tab} set={setTab} />
          <div className="mt-4">
            <Segmented items={[{ id: 'all', label: 'Grid' }, { id: 'fav', label: 'List' }, { id: 'h', label: 'Hover', 'data-state': 'hover' }, { id: 'p', label: 'Pressed', 'data-state': 'pressed' }, { id: 'f', label: 'Focus', 'data-state': 'focus' }, { id: 'd', label: 'Disabled', disabled: true }, { id: 'b', label: 'Busy', busy: true }]} at={tab} set={setTab} />
          </div>
        </Block>

        <Block title="Game tiles">
          <States name="tile" draw={s => <CoverTile title={games[0]} sub="12 h played" cover={covers[0]} onOpen={no} onFav={no} fav={s === 'selected'} selected={s === 'selected'} size="s" {...props(s)} />} />
          <Shelf title="Jump back in" onSeeAll={no}>
            {games.map((g, i) => <CoverTile key={g} title={g} sub={i % 2 ? 'Never played' : 'Yesterday'} fav={i === 2} onFav={no} onOpen={no} cover={i === 4 ? null : covers[i]} />)}
          </Shelf>
          <div className="flex gap-4 items-start mt-2">
            <div style={{ width: '14rem' }}><Cover title="Wide picture" shape="wide" src={art('#22405f', '#8ed1c4', 320, 180)} /></div>
            <div style={{ width: '14rem' }}><Cover title="No wide picture" shape="wide" /></div>
            <div style={{ width: '3rem' }}><Cover title="Icon" shape="icon" src={art('#7a2e3b', '#f4d6a0', 64, 64)} /></div>
          </div>
        </Block>

        <Block title="Rating">
          <States name="card" draw={s => <div style={{ width: '12rem' }}><Rating app={reports[0]} onOpen={no} className="w-full" {...props(s)} /></div>} />
          <div className="flex gap-4 flex-wrap mb-4">{reports.map((r, i) => <div key={i} style={{ width: '12rem' }}><Rating app={r} /></div>)}</div>
          {reports.map((r, i) => <Row key={i} title={games[i]}><Rating app={r} variant="line" /></Row>)}
          <div className="mt-4" style={{ maxWidth: '40rem' }}><Rating app={reports[1]} variant="full" /></div>
          <div className="mt-4" style={{ width: '30rem' }}><Rating app={reports[2]} variant="tv" /></div>
        </Block>

        <Block title="Rows">
          {states.map(s => (
            <Row key={s} title={games[1]} note={`2.1 GB · ${s}`} lead={<div style={{ width: '2.1rem' }}><Cover title={games[1]} src={covers[1]} /></div>}
              data-state={['hover', 'pressed', 'focus', 'selected'].includes(s) ? s : undefined} disabled={s === 'disabled'} busy={s === 'busy'}>
              <Button size="small" disabled={s === 'disabled'}>Update</Button>
              <IconButton icon="more" label="More" disabled={s === 'disabled'} />
            </Row>
          ))}
          <Row title={games[0]} note="340 MB of 1.2 GB" below={<Progress value={.28} label="Downloading" />}><Button size="small" icon="pause">Pause</Button></Row>
        </Block>

        <Block title="Progress, badges, hints">
          <div className="grid gap-3 mb-4" style={{ maxWidth: '30rem' }}>
            <Progress value={.62} label="Downloading" />
            <Progress label="Checking" />
          </div>
          <div className="flex gap-2 flex-wrap items-center mb-4">
            <Badge tone="good">Installed</Badge><Badge tone="warn">Update</Badge><Badge tone="bad">Failed</Badge><Badge tone="info">New</Badge>
            {['A', 'B', 'X', 'Y', 'LB', 'RT', 'Start'].map(k => <Glyph key={k} k={k} />)}
          </div>
          <div className="flex gap-4 flex-wrap">
            {(['rest', 'hover', 'pressed', 'focus'] as const).map(s => <Link key={s} url="https://example.com" data-state={s === 'rest' ? undefined : s}>link {s}</Link>)}
          </div>
        </Block>

        <Block title="Loading, empty, failed, facts">
          <div className="grid gap-4 mb-4" style={{ maxWidth: '40rem' }}>
            <Skeleton shape="text" count={3} />
            <Skeleton shape="row" count={2} />
            <Skeleton shape="cover" count={4} />
          </div>
          <Empty title="Nothing here yet"><p>Add a game and it shows up here.</p><Button kind="main" icon="plus">Add a game</Button></Empty>
          <div className="my-4"><Failed message="The catalog did not answer." retry={no} /></div>
          <Facts items={[['Time played', '12 h'], ['Last played', 'Yesterday'], ['Size', '2.1 GB'], ['Version', '1.4.2']]} />
        </Block>

        <Block title="Icons">
          <div className="flex gap-3 flex-wrap">{(Object.keys(lucide) as IconName[]).map(n => <span key={n} title={n}><Icon name={n} /></span>)}</div>
        </Block>
      </main>
      {look === 'hattrick' && <Band />}

      {open === 'dialog' && (
        <Dialog onClose={close} label="Remove game">
          <Sheet title="Remove Lantern Drift?" actions={<><Button data-autofocus onClick={close}>Cancel</Button><Button kind="danger" onClick={close}>Remove</Button></>}>
            <p>It leaves your library. The files on your drive stay where they are.</p>
          </Sheet>
        </Dialog>
      )}
      {open === 'sheet' && (
        <Dialog wide onClose={close} label="Install">
          <Sheet title="Install Paper Comet" actions={<><Button onClick={close}>Cancel</Button><Button kind="main" icon="downloads" onClick={close}>Install</Button></>}>
            <Field aria-label="Folder" defaultValue="D:\Games" icon="folder" />
            <Switch label="Make a desktop shortcut" on={on} set={setOn} />
            <Row title="Version 1.4.2" note="Verified" aria-current="true"><Badge tone="good">Newest</Badge></Row>
            <Row title="Version 1.3.0" note="Older"><Button size="small">Choose</Button></Row>
            <Progress value={.4} label="Space used" />
          </Sheet>
        </Dialog>
      )}
      {open === 'menu' && (
        <Menu title={games[0]} onClose={close} items={[['Play', no], ['Add to favorites', no], ['Open folder', no], ['Edit details', no], ['Add to collection', no], ['Remove', no]]} />
      )}
      {open === 'toast' && <Toast action={<Button size="small" onClick={close}>Undo</Button>}>Removed from your library</Toast>}
    </div>
  )
}
