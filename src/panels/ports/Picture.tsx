import { useEffect, useState } from 'react'
import { recomps } from '../../recomps/api'
import { artFor, heroFor } from '../../recomps/format'
import { Cover } from '../../ui'
import type { ArtSlot, CatalogApp, Entry } from '../../recomps/types'

// The user's own pictures, read once per version (the number in entry.art changes with the picture).
const loaded = new Map<string, string>()
export function useArt(entry: Entry | undefined, slot: ArtSlot): string | undefined {
  const id = entry?.art?.[slot] ? `${entry.key}/${slot}/${entry.art[slot]}` : ''
  const [, redraw] = useState(0)
  useEffect(() => {
    if (!id || loaded.has(id)) return
    let live = true
    recomps.artData(entry!.key, slot).then(url => { if (url) { loaded.set(id, url); if (live) redraw(n => n + 1) } }, () => {})
    return () => { live = false }
  }, [id]) // eslint-disable-line react-hooks/exhaustive-deps
  return loaded.get(id)
}

export type PictureKind = 'box' | 'wide' | 'icon'
export const shapes: Record<PictureKind, string> = { box: 'aspect-[2/3]', wide: 'aspect-[92/43]', icon: 'aspect-square' }

export function Picture({ entry, app = entry?.app, kind = 'box', name, className }: { entry?: Entry; app?: CatalogApp; kind?: PictureKind; name: string; className?: string }) {
  const cover = useArt(entry, 'cover'), hero = useArt(entry, 'hero'), icon = useArt(entry, 'icon')
  const sources = kind === 'wide' ? [hero, app?.libraryArt?.header, ...heroFor(app)]
    : kind === 'icon' ? [icon, cover, app?.artwork, ...artFor(app)]
    : [cover, ...artFor(app)]
  // A picture of their own is on its way: wait for it, so the catalog's doesn't flash first.
  const waiting = kind === 'box' && entry?.art?.cover && !cover
  // The part is always as wide as its box, so the caller's size goes on a box around it.
  return <div className={`p-picture overflow-hidden ${className ?? ''}`}><Cover sources={waiting ? [] : sources} title={waiting ? '' : name} shape={kind} className="h-full" /></div>
}

export function useHero(entry: Entry | undefined, app = entry?.app) {
  const own = useArt(entry, 'hero')
  return own ?? heroFor(app).find(Boolean)
}

export function Logo({ entry, app = entry?.app, className }: { entry?: Entry; app?: CatalogApp; className: string }) {
  const own = useArt(entry, 'logo')
  const src = own ?? app?.libraryArt?.logo
  return src && /^(https:|data:image\/)/.test(src) ? <img key={src} src={src} alt="" draggable={false} className={`pointer-events-none object-contain ${className}`} onError={e => { e.currentTarget.style.display = 'none' }} /> : null
}
