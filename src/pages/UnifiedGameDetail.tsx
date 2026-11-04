import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import type { UnifiedGame, GameSource } from '../types'
import { setBackdrop } from '../components/Backdrop'

type DownloadLink = { label: string; url: string; host: string | null }

// Fastest hosts first: the first two download with no clicks at all.
const PRIORITY = ['pixeldrain.com', 'mediafire.com', 'gofile.io', 'buzzheavier.com', 'datanodes.to', 'qiwi.gg', 'krakenfiles.com', '1fichier.com', 'mega.nz']
const rank = (l: DownloadLink) => {
  const i = PRIORITY.findIndex(p => l.url.includes(p))
  return i >= 0 ? i : PRIORITY.length
}

export default function UnifiedGameDetail() {
  const location = useLocation()
  const navigate = useNavigate()
  const game = location.state as UnifiedGame | undefined
  const [meta, setMeta] = useState<any>(null)
  const [loadingMeta, setLoadingMeta] = useState(false)
  const [links, setLinks] = useState<Record<number, { loading: boolean; list: DownloadLink[] }>>({})
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!window.api) return
    const offStarted = window.api.onDownloadStarted(d => { setBusy(false); setNotice(`Downloading ${d.title} — progress is on the Downloads page.`) })
    const offStatus = window.api.onDownloadStatus(d => { if (d.title === game?.title) setNotice(d.message) })
    return () => { offStarted(); offStatus() }
  }, [])

  const [busy, setBusy] = useState(false)

  const pages = useRef<Record<string, Promise<any>>>({})
  const loadPage = (url: string) => pages.current[url] ??= window.api.getGamePage(url).catch(() => null)
  const [sitePages, setSitePages] = useState<any[]>([])
  const [shot, setShot] = useState<number | null>(null)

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
    window.api.startDownload({ title: game.title, url, source_site: s.site, source_url: s.url, cover_url: game.cover_url })
  }

  // Both Download buttons let the app do everything: find the links, pick a mirror, get the file.
  const autoFrom = (sources: GameSource[]) => {
    if (!game) return
    const s = sources[0]
    setNotice('Finding download links…')
    window.api.autoDownload({ title: game.title, url: s.url, source_site: s.site, source_url: s.url, cover_url: game.cover_url },
      sources.map(x => ({ site: x.site, url: x.url })))
  }

  const downloadFrom = (i: number, s: GameSource) => {
    getLinks(i, s) // also lists this site's mirrors, to pick one by hand
    autoFrom([s])
  }

  const quickDownload = () => {
    if (!game || busy) return
    setBusy(true)
    setTimeout(() => setBusy(false), 20000)
    autoFrom(game.sources)
  }

  useEffect(() => {
    if (!game || !window.api) return
    setLoadingMeta(true)
    setBackdrop(game.cover_url)
    window.api.fetchMetadata(game.title).then(m => {
      setMeta(m)
      setBackdrop(m?.background || m?.cover_url)
      setLoadingMeta(false)
    }).catch(() => setLoadingMeta(false))
  }, [game?.title])

  if (!game) {
    return (
      <div className="p-6 text-center">
        <p className="text-muted mb-4">Game not found.</p>
        <button onClick={() => navigate('/')} className="text-accent hover:underline">Go home</button>
      </div>
    )
  }

  const coverUrl = meta?.cover_url || game.cover_url
  const description = meta?.description || game.description || sitePages.find(p => p.description)?.description
  const siteShots = [...new Set<string>(sitePages.flatMap(p => p.screenshots || []))]
    .filter(u => u !== coverUrl && !game.sources.some(s => s.image_url === u))
  const screenshots: string[] = meta?.screenshots?.length ? meta.screenshots : siteShots
  const showShot = (i: number) => setShot((i + screenshots.length) % screenshots.length)
  const heroArt = meta?.background || screenshots[0] || coverUrl
  const genres = meta?.genre ? meta.genre.split(', ') : game.genres
  const rating = meta?.rating
  const metacritic = meta?.metacritic
  const released = meta?.released

  return (
    <div className="relative">
      {/* Hero banner with the big Download button, like a Big Picture game page */}
      <section className="relative -mx-10 -mt-4 mb-8 h-[22rem] flex items-end overflow-hidden">
        {heroArt && <img key={heroArt} src={heroArt} alt="" className="fade-in absolute inset-0 w-full h-full object-cover object-top" />}
        <div className="absolute inset-0 bg-gradient-to-t from-surface-dark via-surface-dark/40 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-r from-surface-dark/80 via-transparent to-transparent" />
        <div className="relative px-10 pb-8 w-full">
          <button tabIndex={-1} onClick={() => navigate(-1)} className="text-sm text-gray-300 hover:text-white mb-3 inline-flex items-center gap-1">&larr; Back</button>
          <h1 className="text-5xl font-bold text-white mb-5 drop-shadow-lg max-w-4xl">{meta?.name || game.title}</h1>
          <button onClick={quickDownload} disabled={busy}
            className="px-12 py-3.5 bg-go hover:bg-go-hover disabled:opacity-50 text-white rounded-md font-bold text-xl shadow-lg shadow-black/40 transition-colors">
            {busy ? 'Finding fastest link…' : 'Download'}
          </button>
        </div>
      </section>

      <div className="relative flex gap-8">
        {/* Cover */}
        <div className="w-60 flex-shrink-0">
          {coverUrl ? (
            <img src={coverUrl} alt={game.title} className="w-full rounded-lg shadow-lg" />
          ) : loadingMeta ? (
            <div className="w-full aspect-[3/4] bg-surface-light rounded-lg flex items-center justify-center">
              <div className="w-8 h-8 border-4 border-accent border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="w-full aspect-[3/4] bg-surface-light rounded-lg flex items-center justify-center text-muted text-5xl">🎮</div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">

          {/* Meta badges */}
          <div className="flex flex-wrap items-center gap-3 mb-4">
            {released && (
              <span className="px-3 py-1 bg-surface rounded-full text-xs text-gray-300">{released}</span>
            )}
            {rating && (
              <span className="px-3 py-1 bg-surface rounded-full text-xs text-yellow-400">&#9733; {rating}/5</span>
            )}
            {metacritic && (
              <span className={`px-3 py-1 rounded-full text-xs font-bold ${metacritic >= 75 ? 'bg-green-900/50 text-green-400' : metacritic >= 50 ? 'bg-yellow-900/50 text-yellow-400' : 'bg-red-900/50 text-red-400'}`}>
                Metacritic: {metacritic}
              </span>
            )}
            {game.size && (
              <span className="px-3 py-1 bg-surface rounded-full text-xs text-gray-300">{game.size}</span>
            )}
            {meta?.deck > 0 && <DeckBadge category={meta.deck} />}
            {meta?.protondb && <ProtonBadge {...meta.protondb} />}
          </div>

          {/* Genres */}
          {genres.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-4">
              {genres.map((g: string) => (
                <span key={g} className="px-2 py-0.5 bg-accent/20 text-accent rounded text-xs">{g}</span>
              ))}
            </div>
          )}

          {/* Description */}
          {loadingMeta && !description ? (
            <div className="space-y-2 mb-6">
              <div className="h-3 bg-surface-light rounded w-full animate-pulse" />
              <div className="h-3 bg-surface-light rounded w-4/5 animate-pulse" />
              <div className="h-3 bg-surface-light rounded w-3/5 animate-pulse" />
            </div>
          ) : description ? (
            <p className="text-gray-300 text-sm leading-relaxed mb-4 max-h-40 overflow-y-auto">{description}</p>
          ) : null}

          {/* Details */}
          {(meta?.developers?.length > 0 || meta?.publishers?.length > 0) && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm mb-4">
              {meta.developers?.length > 0 && <><dt className="text-muted">Developer</dt><dd className="text-white">{meta.developers.join(', ')}</dd></>}
              {meta.publishers?.length > 0 && <><dt className="text-muted">Publisher</dt><dd className="text-white">{meta.publishers.join(', ')}</dd></>}
              {released && <><dt className="text-muted">Released</dt><dd className="text-white">{released}</dd></>}
            </dl>
          )}
          {meta?.features?.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mb-6">
              {meta.features.map((f: string) => (
                <span key={f} className="px-2 py-0.5 bg-surface rounded text-xs text-gray-400">{f}</span>
              ))}
            </div>
          )}

          {/* Download sources */}
          <h2 className="text-lg font-semibold text-white mb-3">
            Download Sources
            <span className="text-muted text-sm font-normal ml-2">({game.sources.length} site{game.sources.length > 1 ? 's' : ''})</span>
          </h2>
          {notice && (
            <div className="mb-3 px-4 py-3 rounded-lg bg-accent/15 text-sm text-white flex items-center gap-3">
              <span className="flex-1">{notice}</span>
              <button onClick={() => navigate('/downloads')} className="text-accent hover:underline flex-shrink-0">Open Downloads</button>
            </div>
          )}
          <div className="space-y-3">
            {game.sources.map((s, i) => (
              <div key={i} className="bg-surface rounded-lg p-4">
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 bg-accent/20 rounded-lg flex items-center justify-center text-accent font-bold text-sm flex-shrink-0">
                    {s.site.charAt(0)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-white font-medium">{s.site}</p>
                    {s.size && <p className="text-muted text-xs">Size: {s.size}</p>}
                  </div>
                  <button
                    onClick={() => window.api.openSite(s.url)}
                    className="px-4 py-2 border border-white/15 hover:bg-surface-light text-white rounded-lg text-sm font-medium transition-colors flex-shrink-0"
                  >
                    View on {s.site}
                  </button>
                  <button
                    onClick={() => downloadFrom(i, s)}
                    disabled={links[i]?.loading}
                    className="px-4 py-2 bg-accent hover:bg-accent-hover disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors flex-shrink-0"
                  >
                    {links[i]?.loading ? 'Finding links…' : 'Download'}
                  </button>
                </div>
                {links[i] && !links[i].loading && (
                  <div className="mt-3 pl-14 flex flex-wrap gap-2">
                    {links[i].list.length > 0 && <span className="text-sm text-muted self-center">Mirrors:</span>}
                    {links[i].list.map((l, j) => (
                      <button key={j} onClick={() => openDownload(l.url, s)}
                        className="px-3 py-1.5 rounded-lg border border-white/10 hover:bg-surface-light text-sm text-white transition-colors">
                        {l.host && !s.url.includes(l.host) ? l.host : l.label}
                      </button>
                    ))}
                    {!links[i].list.length && <span className="text-sm text-muted self-center">No direct links found.</span>}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Screenshots */}
      {screenshots.length > 0 && (
        <section className="relative mt-8">
          <h2 className="text-lg font-semibold text-white mb-3">Screenshots</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
            {screenshots.map((src, i) => (
              <button key={src} onClick={() => setShot(i)}
                className="aspect-video bg-surface rounded-lg overflow-hidden hover:ring-2 hover:ring-accent focus:ring-2 focus:ring-accent outline-none">
                <img src={src} alt="" loading="lazy" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        </section>
      )}

      {/* About */}
      {meta?.about_html && (
        <section className="relative mt-8 max-w-4xl">
          <h2 className="text-lg font-semibold text-white mb-3">About This Game</h2>
          <div className="text-gray-300 text-sm leading-relaxed space-y-3 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:my-3 [&_video]:max-w-full [&_video]:rounded-lg [&_h1]:text-white [&_h2]:text-white [&_h2]:text-base [&_h2]:font-semibold [&_h2]:mt-5 [&_h3]:text-white [&_h3]:font-semibold [&_strong]:text-white [&_ul]:list-disc [&_ul]:pl-5"
            dangerouslySetInnerHTML={{ __html: meta.about_html }} />
        </section>
      )}

      {/* System requirements */}
      {(meta?.requirements_min || meta?.requirements_rec) && (
        <section className="relative mt-8 mb-4">
          <h2 className="text-lg font-semibold text-white mb-3">System Requirements</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {[meta.requirements_min, meta.requirements_rec].filter(Boolean).map((html: string, i: number) => (
              <div key={i} className="bg-surface rounded-lg p-4 text-sm text-gray-300 [&_strong]:text-white [&_ul]:space-y-1 [&_br]:hidden"
                dangerouslySetInnerHTML={{ __html: html }} />
            ))}
          </div>
        </section>
      )}

      {/* Full-size viewer */}
      {shot !== null && screenshots[shot] && (
        <div ref={el => el?.focus()} tabIndex={-1} onClick={() => setShot(null)} data-gamepad-trap data-gamepad-keys
          onKeyDown={e => {
            if (e.key === 'Escape') setShot(null)
            if (e.key === 'ArrowRight') showShot(shot + 1)
            if (e.key === 'ArrowLeft') showShot(shot - 1)
          }}
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center outline-none">
          <img src={screenshots[shot]} alt="" className="max-w-[90vw] max-h-[85vh] rounded-lg shadow-2xl" onClick={e => e.stopPropagation()} />
          <button onClick={e => { e.stopPropagation(); showShot(shot - 1) }} className="absolute left-4 text-white text-5xl px-4 py-8 hover:text-accent">&#8249;</button>
          <button onClick={e => { e.stopPropagation(); showShot(shot + 1) }} className="absolute right-4 text-white text-5xl px-4 py-8 hover:text-accent">&#8250;</button>
          <span className="absolute bottom-4 text-sm text-gray-400">{shot + 1} / {screenshots.length} · Esc or Ⓑ to close</span>
        </div>
      )}
    </div>
  )
}

// ProtonDB's rating colours, so the Deck rating reads at a glance.
const TIERS: Record<string, string> = {
  platinum: 'bg-[#b4c7dc] text-black', gold: 'bg-[#cfb53b] text-black', silver: 'bg-[#a6a6a6] text-black',
  bronze: 'bg-[#cd7f32] text-black', borked: 'bg-[#ff0000] text-white', native: 'bg-go text-white',
}

function ProtonBadge({ tier, total }: { tier: string; total: number }) {
  if (tier === 'pending') return null
  return (
    <span title={`${total} ProtonDB reports`} className={`px-3 py-1 rounded-full text-xs font-bold ${TIERS[tier] || 'bg-surface text-gray-300'}`}>
      ProtonDB: {tier.charAt(0).toUpperCase() + tier.slice(1)}
    </span>
  )
}

// Steam's own Steam Deck rating.
const DECK: Record<number, [string, string]> = {
  3: ['Deck Verified', 'bg-go text-white'],
  2: ['Deck Playable', 'bg-[#ffc82c] text-black'],
  1: ['Deck Unsupported', 'bg-surface-light text-gray-300'],
}

function DeckBadge({ category }: { category: number }) {
  const [label, style] = DECK[category] || []
  return label ? <span className={`px-3 py-1 rounded-full text-xs font-bold ${style}`}>{label}</span> : null
}
