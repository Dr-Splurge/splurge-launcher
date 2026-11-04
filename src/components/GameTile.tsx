import { useEffect, useRef, useState } from 'react'
import { setBackdrop } from './Backdrop'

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

// The picture to show, trying the next option each time one fails to load:
// the site's picture → Steam's tall cover → Steam's wide header → none (the title is shown).
function useCover(title: string, cover: string | null) {
  const [src, setSrc] = useState(() => fixCover(cover))
  const steamTried = useRef(false)
  const lookup = () => {
    steamTried.current = true
    window.api?.batchGetCovers([title]).then(r => setSrc(r[title] || null)).catch(() => setSrc(null))
  }
  useEffect(() => {
    steamTried.current = false
    const s = fixCover(cover)
    setSrc(s)
    if (cover && !s) lookup()
  }, [cover, title])
  const failed = () => {
    if (src?.includes('library_600x900')) setSrc(src.replace('library_600x900', 'header'))
    else if (!steamTried.current) { setSrc(null); lookup() }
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
}

// Big Picture style game capsule: cover art that grows and glows when selected or hovered,
// and sets the blurred background to the game's art.
export function GameTile({ title, cover: given, subtitle, onClick, onSelect, className = '' }: Props) {
  const [cover, failed] = useCover(title, given)
  const select = () => {
    setBackdrop(cover)
    onSelect?.()
  }
  return (
    <button onClick={onClick} onFocus={select} onMouseEnter={select}
      className={`tile group text-left rounded-lg ${className}`}>
      <div className="aspect-[3/4] rounded-lg overflow-hidden bg-surface-light shadow-lg shadow-black/40">
        {cover ? (
          <img src={cover} alt={title} loading="lazy" onError={failed} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center p-3 text-center bg-gradient-to-br from-surface-light to-surface-dark">
            <span className="text-gray-300 font-semibold text-sm">{title}</span>
          </div>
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
