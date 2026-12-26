import { useEffect, useRef, useState } from 'react'
import { setBackdrop } from './Backdrop'
import { Glyph } from './Glyph'

const STEAM = 'https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/'

// Some sites' pictures can't be shown outside their own pages: AstralGames' wrap Steam art (use Steam's copy
// directly) and SteamRIP's are refused (look the game up on Steam instead).
export function fixCover(url: string | null | undefined): string | null {
  if (!url || /steamrip\.com/i.test(url)) return null
  if (!/astralgames\.net/i.test(url)) return url
  try {
    const inner = new URL(url).searchParams.get('url') || ''
    const id = inner.match(/\/apps\/(\d+)\//)?.[1] || inner.match(/app_(\d+)_/)?.[1]
    return id ? `${STEAM}${id}/library_600x900.jpg` : inner || null
  } catch {
    return null
  }
}

// The picture to show: Steam's tall cover is always preferred (portrait tiles).
// Fallback chain: Steam tall → Steam header → site image → title text.
function useCover(title: string, cover: string | null) {
  const [src, setSrc] = useState(() => fixCover(cover))
  const siteImg = useRef(fixCover(cover))
  const steamTried = useRef(false)
  const lookup = () => {
    steamTried.current = true
    window.api?.batchGetCovers([title]).then(r => {
      const steam = r[title] || null
      if (steam) setSrc(steam)
      else if (!siteImg.current) setSrc(null)
    }).catch(() => { if (!siteImg.current) setSrc(null) })
  }
  useEffect(() => {
    steamTried.current = false
    const s = fixCover(cover)
    siteImg.current = s
    setSrc(s)
    lookup()
  }, [cover, title])
  const failed = () => {
    if (src?.includes('library_600x900')) setSrc(src.replace('library_600x900', 'header'))
    else if (src?.includes('/header.') && siteImg.current && src !== siteImg.current) setSrc(siteImg.current)
    else if (!steamTried.current) lookup()
    else setSrc(null)
  }
  return [src, failed] as const
}

interface Props {
  title: string
  cover: string | null
  subtitle?: string
  onClick: () => void
  onSelect?: () => void
  className?: string
  favorited?: boolean
  onFavorite?: () => void
}

// Big Picture style game capsule: cover art that grows and glows when selected or hovered,
// and sets the blurred background to the game's art.
export function GameTile({ title, cover: given, subtitle, onClick, onSelect, className = '', favorited, onFavorite }: Props) {
  const [cover, failed] = useCover(title, given)
  // Wide art is shown whole over a blurred copy of itself; cropping it to a tall tile cuts through the title.
  const [wide, setWide] = useState(false)
  const select = () => {
    setBackdrop(cover)
    onSelect?.()
  }
  return (
    <button onClick={onClick} onFocus={select} onMouseEnter={select}
      onKeyDown={e => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat) onFavorite?.() }}
      className={`tile group text-left rounded-lg ${className}`}>
      <div className="relative aspect-[3/4] rounded-lg overflow-hidden bg-surface-light shadow-lg shadow-black/40">
        {cover ? (
          <>
            {wide && <img src={cover} alt="" className="absolute inset-0 w-full h-full object-cover blur-xl scale-125 opacity-60" />}
            <img src={cover} alt={title} loading="lazy" onError={failed}
              onLoad={e => setWide(e.currentTarget.naturalWidth > e.currentTarget.naturalHeight)}
              className={`relative w-full h-full ${wide ? 'object-contain' : 'object-cover'}`} />
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center p-3 text-center bg-gradient-to-br from-surface-light to-surface-dark">
            <span className="text-gray-300 font-semibold text-sm">{title}</span>
          </div>
        )}
        {onFavorite && (
          <span data-fav onClick={e => { e.stopPropagation(); onFavorite() }}
            className={`absolute top-2 right-2 w-8 h-8 flex items-center justify-center rounded-full transition-all cursor-pointer ${
              favorited ? 'bg-accent text-white opacity-100' : 'bg-black/50 text-white/70 opacity-0 group-hover:opacity-100 group-focus:opacity-100 hover:bg-accent hover:text-white'
            }`}
            title={favorited ? 'Remove from favorites (X or F)' : 'Add to favorites (X or F)'}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill={favorited ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2">
              <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
            </svg>
          </span>
        )}
        {onFavorite && (
          <span className="absolute top-3 right-11 hidden [html[data-gamepad]_.tile:focus_&]:block"><Glyph k="X" /></span>
        )}
      </div>
      <p className="mt-2 text-sm font-medium text-gray-200 truncate group-hover:text-white group-focus:text-white">{title}</p>
      {subtitle && <p className="text-xs text-muted truncate">{subtitle}</p>}
    </button>
  )
}

const arrow = 'absolute top-1/2 -translate-y-1/2 z-10 w-11 h-20 rounded-md bg-black/60 text-white text-3xl leading-none opacity-0 group-hover/shelf:opacity-100 hover:bg-black/80 transition-opacity'

// A titled row of games that scrolls sideways, like Big Picture's home shelves.
// Arrows (mouse) scroll it; the controller scrolls it by moving along the row. "See all" opens the full list.
export function Shelf({ title, onSeeAll, children }: { title: string; onSeeAll?: () => void; children: React.ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <section>
      <div className="flex items-center gap-4 mb-1">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {onSeeAll && (
          <button onClick={onSeeAll}
            className="px-3 py-1 rounded-md text-sm text-gray-300 bg-white/5 hover:bg-accent hover:text-white transition-colors">
            See all ›
          </button>
        )}
      </div>
      <div className="relative group/shelf">
        <button tabIndex={-1} aria-label="Scroll left" onClick={() => scroll(-1)} className={`${arrow} -left-10`}>‹</button>
        <div ref={row} className="shelf flex gap-5 overflow-x-auto -mx-10 px-10 py-4">{children}</div>
        <button tabIndex={-1} aria-label="Scroll right" onClick={() => scroll(1)} className={`${arrow} -right-10`}>›</button>
      </div>
    </section>
  )
}
