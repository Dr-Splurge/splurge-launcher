import { useEffect, useRef, useState } from 'react'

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
export function useCover(title: string, cover: string | null) {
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
