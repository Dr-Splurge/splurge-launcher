import { useEffect, useRef, useState } from 'react'
import { deduplicateLocal, titleKey } from '../utils/dedup'
import type { UnifiedGame, GameSource, Game, Download, DownloadProgress, SearchResult } from '../types'
import { setBackdrop } from '../components/Backdrop'
import { fixCover } from './covers'
import { cleanError } from './errors'

type DownloadLink = { label: string; url: string; host: string | null }

// Fastest hosts first: the first two download with no clicks at all.
const PRIORITY = ['pixeldrain.com', 'mediafire.com', 'gofile.io', 'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com', '1fichier.com', 'mega.nz']
const rank = (l: DownloadLink) => {
  const i = PRIORITY.findIndex(p => l.url.includes(p))
  return i >= 0 ? i : PRIORITY.length
}

export function useStoreGame(state: UnifiedGame | null, title: string | null) {
  // Saved favorites and collections only carry the title (local-N ids are positional), so rebuild the game from it.
  const [found, setFound] = useState<{ title: string; game?: UnifiedGame }>()
  const rebuilt = found?.title === title ? found : undefined
  const game = state ?? rebuilt?.game
  const finding = !game && !!title && !rebuilt

  useEffect(() => {
    if (state || !title || !window.api) return
    const match = async (list: Promise<SearchResult[]>) => deduplicateLocal(await list).find(g => g.normalized_title === titleKey(title))
    // The catalog first; games that only came from a live search need the search again.
    match(window.api.getCatalog())
      .then(g => g ?? match(window.api.search(title)))
      .then(g => setFound({ title, game: g && { ...g, title } }))
      .catch(() => setFound({ title }))
  }, [title, state])
  const [meta, setMeta] = useState<any>(null)
  const [loadingMeta, setLoadingMeta] = useState(false)
  const [links, setLinks] = useState<Record<number, { loading: boolean; list: DownloadLink[] }>>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [noticeAt, setNoticeAt] = useState<number | null>(null) // which site's button was pressed; null = the big one
  // This game's copy in the library and its latest download, so the page shows progress and "Installed".
  const [owned, setOwned] = useState<{ game: Game; dl: Download | null } | null>(null)
  const [progress, setProgress] = useState<Record<string, DownloadProgress>>({})

  const refreshOwned = async () => {
    if (!game || !window.api) return
    const urls = new Set(game.sources.map(s => s.url))
    const [games, dls] = await Promise.all([window.api.getGames(), window.api.getDownloads()])
    const mine = games.filter(g => g.title === game.title || (g.source_url && urls.has(g.source_url)))
    const dl = dls.filter(d => mine.some(g => g.id === d.game_id)).sort((a, b) => b.started_at.localeCompare(a.started_at))[0] ?? null
    const lib = (dl && mine.find(g => g.id === dl.game_id)) || mine.find(g => g.exe_path) || mine[0]
    setOwned(lib ? { game: lib, dl } : null)
  }

  useEffect(() => {
    if (!window.api) return
    refreshOwned()
    const offStarted = window.api.onDownloadStarted(d => {
      if (d.title !== game?.title) return
      setBusy(false)
      setNotice(null)
      refreshOwned()
    })
    const offStatus = window.api.onDownloadStatus(d => {
      if (d.title !== game?.title) return
      setNotice(d.message)
      // Anything but a progress message means the search is over (nothing found, or a window needs the user).
      if (!/^(Finding download links|Getting the file from)/.test(d.message)) setBusy(false)
    })
    const offProgress = window.api.onDownloadProgress(p => setProgress(cur => ({ ...cur, [p.downloadId]: p })))
    // Any change to a download (finished, queued, unpacking, installed...) arrives as one of these.
    const offDone = window.api.onDownloadComplete(() => refreshOwned())
    const offChanged = window.api.onDownloadError(() => refreshOwned())
    return () => { offStarted(); offStatus(); offProgress(); offDone(); offChanged() }
  }, [game?.id])

  const [busy, setBusy] = useState(false)
  // Safety net in case no final message ever arrives.
  useEffect(() => {
    if (!busy) return
    const timer = setTimeout(() => setBusy(false), 60000)
    return () => clearTimeout(timer)
  }, [busy, notice])

  const failed = (e: unknown) => { setBusy(false); setNotice(cleanError(e)) }

  const pages = useRef<Record<string, Promise<any>>>({})
  const loadPage = (url: string) => pages.current[url] ??= window.api.getGamePage(url).catch(() => null)
  const [sitePages, setSitePages] = useState<any[]>([])

  useEffect(() => {
    if (!game || !window.api) return
    Promise.all(game.sources.map(s => loadPage(s.url))).then(p => setSitePages(p.filter(Boolean)))
  }, [game?.id])

  const getLinks = async (i: number, s: GameSource): Promise<DownloadLink[]> => {
    if (links[i] && !links[i].loading) return links[i].list
    setLinks(l => ({ ...l, [i]: { loading: true, list: [] } }))
    const page = await loadPage(s.url)
    const list: DownloadLink[] = (page?.download_links || [])
      .filter((l: DownloadLink) => /^https?:\/\//.test(l.url))
      .sort((a: DownloadLink, b: DownloadLink) => rank(a) - rank(b))
    setLinks(l => ({ ...l, [i]: { loading: false, list } }))
    return list
  }

  const openDownload = (url: string, s: GameSource) => {
    if (!game) return
    setNotice('Starting download… If the site needs a click (like a captcha), a window will pop up for it.')
    window.api.startDownload({ title: game.title, url, source_site: s.site, source_url: s.url, cover_url: meta?.cover_url || fixCover(game.cover_url) }).catch(failed)
  }

  // Both Download buttons let the app do everything: find the links, pick a mirror, get the file.
  const autoFrom = (sources: GameSource[]) => {
    if (!game) return
    const s = sources[0]
    setNotice('Finding download links…')
    window.api.autoDownload({ title: game.title, url: s.url, source_site: s.site, source_url: s.url, cover_url: meta?.cover_url || fixCover(game.cover_url) },
      sources.map(x => ({ site: x.site, url: x.url }))).catch(failed)
  }

  const downloadFrom = (i: number) => {
    const s = game?.sources[i]
    if (!s) return
    getLinks(i, s) // also lists this site's mirrors, to pick one by hand
    setNoticeAt(i)
    autoFrom([s])
  }

  const quickDownload = () => {
    if (!game || busy) return
    setBusy(true)
    setNoticeAt(null)
    autoFrom(game.sources)
  }

  useEffect(() => {
    if (!game || !window.api) return
    setLoadingMeta(true)
    setBackdrop(fixCover(game.cover_url))
    window.api.fetchMetadata(game.title).then(m => {
      setMeta(m)
      setBackdrop(m?.background || m?.cover_url)
      setLoadingMeta(false)
    }).catch(() => setLoadingMeta(false))
  }, [game?.title])

  const coverUrl = meta?.cover_url || fixCover(game?.cover_url)
  const description = meta?.description || game?.description || sitePages.find(p => p.description)?.description
  const siteShots = [...new Set<string>(sitePages.flatMap(p => p.screenshots || []))]
    .filter(u => u !== coverUrl && !game?.sources.some(s => s.image_url === u))
  const screenshots: string[] = meta?.screenshots?.length ? meta.screenshots : siteShots
  const heroArt = meta?.background || screenshots[0] || coverUrl
  const genres = meta?.genre ? meta.genre.split(', ') : game?.genres ?? []

  const openMirror = (i: number, url: string) => {
    const s = game?.sources[i]
    if (!s) return
    setNoticeAt(i)
    openDownload(url, s)
  }

  const [playError, setPlayError] = useState('')
  const play = () => {
    if (!owned) return
    setPlayError('')
    window.api.launchGame(owned.game.id).catch(e => setPlayError(cleanError(e)))
  }

  return {
    game, finding, meta, loadingMeta, description, coverUrl, heroArt, screenshots, genres,
    owned, progress, busy, quickDownload, downloadFrom, mirrors: links, openMirror,
    openSite: (url: string) => window.api.openSite(url), notice, noticeAt, play, playError,
  }
}
