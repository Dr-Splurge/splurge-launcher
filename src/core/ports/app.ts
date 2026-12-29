// An app's own page.
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { errorText, recomps } from '../../recomps/api'
import { useOpenApp } from '../../recomps/components/AppCard'
import { appTabs } from '../../recomps/nav'
import { visible } from '../../recomps/discover'
import { ago, aiName, bytes, osName, playtime, projectUrl as urlOf, thisOs, typeName, words } from '../../recomps/format'
import { entryFor, getState, setUi, useStore } from '../../recomps/store'
import { releaseTime } from '../../recomps/match'
import { useHero } from '../../recomps/components/Picture'
import { setBackdrop } from '../../components/Backdrop'
import { hasMods } from '../../recomps/mods'
import type { AppDetail, CatalogApp, Facets, Fetched, Page, PortSetting, Release } from '../../recomps/types'

type Readme = Awaited<ReturnType<typeof recomps.readme>>

export function useReadme(slug: string) {
  const [readme, setReadme] = useState<Readme | undefined>()
  const [error, setError] = useState('')
  const load = useCallback(() => { setError(''); recomps.readme(slug).then(setReadme, e => setError(errorText(e))) }, [slug])
  useEffect(load, [load])
  return { readme, error, setError, load }
}

export function useWaysToPlay(game: string, slug: string) {
  const library = useStore(s => s.library), discover = useStore(s => s.discover)
  const [apps, setApps] = useState<CatalogApp[]>([])
  useEffect(() => { recomps.game(game).then(r => setApps(r.data.apps), () => {}) }, [game])
  const others = discover ? visible(apps.filter(a => a.slug !== slug), { ...discover, hideOwned: false }, () => false) : []
  return { library, others }
}

export function useAppPage(slug: string) {
  const navigate = useNavigate()
  const location = useLocation()
  const fromHistory = location.key !== 'default'
  const list = (location.state as { list?: string[] } | null)?.list ?? []
  const at = list.indexOf(slug)
  const openApp = useOpenApp()
  const hiddenApps = useStore(s => s.discover?.hiddenApps)
  const library = useStore(s => s.library)
  const [detail, setDetail] = useState<Fetched<AppDetail>>()
  const [error, setError] = useState('')
  const [releases, setReleases] = useState<Fetched<Page<Release>>>()
  const [consoles, setConsoles] = useState<Facets['consoles']>([])
  const [allChips, setAllChips] = useState(false)
  const [tab, setTab] = useState(appTabs.get(slug) ?? 'About')
  const [size, setSize] = useState(0)

  const load = useCallback(() => {
    setError('')
    recomps.app(slug).then(d => {
      setDetail(d)
      // Remembered for sorting the library by game release date.
      const ui = getState().ui
      if (ui && d.data.games?.[0] && getState().library.some(e => e.app?.slug === slug)) setUi({ released: { ...ui.released, [slug]: releaseTime(d.data.games[0]) } })
    }, e => setError(errorText(e)))
    recomps.releases(slug).then(setReleases, () => {})
  }, [slug])
  useEffect(load, [load])
  useEffect(() => { recomps.facets().then(f => setConsoles(f.data.consoles), () => {}) }, [])

  const app = detail?.data.entry ?? library.find(e => e.app?.slug === slug)?.app
  const entry = entryFor(library, app ?? { catalogId: '', slug })
  const backdrop = useHero(entry, app)
  useEffect(() => { setBackdrop(backdrop) }, [backdrop])
  const installedKey = entry?.installed ? entry.key : ''
  useEffect(() => {
    setSize(0)
    if (installedKey) recomps.uninstallInfo(installedKey).then(i => setSize(i.bytes), () => {})
  }, [installedKey, entry?.installed?.version])

  const [port, setPort] = useState<PortSetting[]>([])
  const portKey = installedKey
  const loadPort = useCallback(() => (portKey ? recomps.portSettings(portKey).then(setPort, () => setPort([])) : setPort([])), [portKey])
  useEffect(() => { loadPort() }, [loadPort, entry?.running, entry?.installed?.version])

  const step = (by: number) => navigate(`/recomps/app/${list[(at + by + list.length) % list.length]}`, { replace: true, state: { list } })

  // Everything that needs the app itself.
  const info = app && (() => {

    const project = detail?.data.project
    const projectUrl = urlOf(project)
    const hidden = hiddenApps?.some(h => h.slug === slug)
    const game = app.games?.[0]?.slug
    const withdrawn = entry?.withdrawn ?? detail?.data.withdrawn?.find(w => w.version === entry?.installed?.version)?.reason
    const isWithdrawn = entry?.installed && (entry.withdrawn || detail?.data.withdrawn?.some(w => w.version === entry.installed!.version))
    const download = releases?.data.items.find(r => r.state === 'verified')?.assets.find(a => a.os === thisOs() || (thisOs() === 'linux' && a.os === 'windows'))
    const chips = [
      ...(app.consoles ?? []).map(c => consoles.find(x => x.id === c)?.name ?? c.toUpperCase()),
      ...(app.games ?? []).map(g => g.title),
    ]
    const names = ['About', 'Releases', 'Player reports',
      ...(hasMods(app.launcher) || entry?.mods?.length ? ['Mods'] : []), ...(entry ? ['Saves'] : []), ...(port.length ? ['Port settings'] : []), ...(entry ? ['Manage'] : [])]
    const open = names.includes(tab) ? tab : 'About'
    const show = (name: string) => { appTabs.set(slug, name); setTab(name) }
    const facts: [string, ReactNode][] = [
      ['Platforms', app.supportedOS?.filter(o => o !== 'unknown').map(o => osName[o]).join(', ')],
      ['Type', typeName[app.projectType ?? '']],
      ['Genres', app.genres?.map(words).join(', ')],
      ['Download formats', app.releaseFormats?.join(', ')],
      ['Based on', [app.basedOn?.console && (consoles.find(x => x.id === app.basedOn!.console)?.name ?? app.basedOn.console.toUpperCase()), app.basedOn?.edition].filter(Boolean).join(' · ')],
      ['AI use', aiName(app.aiLevel)],
      [size ? 'Size on disk' : 'Download size', size ? bytes(size) : download ? bytes(download.size) : ''],
      ['Last played', entry?.lastPlayed ? ago(entry.lastPlayed) : ''],
      ['Playtime', entry ? playtime(entry.playMs) : ''],
    ]
    return { project, projectUrl, hidden, game, withdrawn, isWithdrawn, chips, names, open, show, facts }
  })()
  return { navigate, fromHistory, list, at, hiddenApps, library, detail, error, consoles, allChips, setAllChips, tab, load, app, entry, backdrop, port, loadPort, step, info }
}
