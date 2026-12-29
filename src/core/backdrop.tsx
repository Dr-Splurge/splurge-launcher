// The selected game's art, blurred behind the whole app. Games and Ports each keep their own picture.
import { useEffect, useState } from 'react'
import { fixCover } from './covers'
import { heroFor } from '../recomps/format'
import { useStore } from '../recomps/store'

type Side = 'games' | 'ports'
type Detail = { side: Side; url: string }
const set = (side: Side, from: string | null | undefined) => {
  const url = fixCover(from)
  if (url) dispatchEvent(new CustomEvent<Detail>('backdrop', { detail: { side, url } }))
}

// A page's own picture.
export function useBackdrop(side: Side, url: string | null | undefined) {
  useEffect(() => set(side, url), [side, url])
}

// Any game with a cover, focused or pointed at. In Ports only the single-row shelf does this.
function picked(e: Event) {
  const el = (e.target as Element).closest?.('main :is(button, a)')
  const ports = document.documentElement.dataset.side === 'ports'
  if (!el || (ports && (e.type !== 'focusin' || !el.closest('.dp-row, .ht-row')))) return
  set(ports ? 'ports' : 'games', el.querySelector<HTMLImageElement>('.ui-cover img')?.src)
}

export function Backdrop({ side }: { side: Side }) {
  const [urls, setUrls] = useState<Partial<Record<Side, string>>>({})
  const [broken, setBroken] = useState('')
  // Ports starts on the last played app's art, and does so again each time it is opened.
  const last = useStore(s => heroFor(s.library.filter(e => e.lastPlayed && !e.hidden).sort((a, b) => b.lastPlayed! - a.lastPlayed!)[0]?.app).find(Boolean))
  useEffect(() => { if (side === 'games') setUrls(u => ({ ...u, ports: undefined })) }, [side])
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    // Short wait so flicking quickly through tiles doesn't flash every picture.
    const change = (e: Event) => {
      const { side, url } = (e as CustomEvent<Detail>).detail
      clearTimeout(timer)
      timer = setTimeout(() => setUrls(u => ({ ...u, [side]: url })), 180)
    }
    addEventListener('backdrop', change)
    document.addEventListener('focusin', picked)
    document.addEventListener('mouseover', picked)
    return () => {
      clearTimeout(timer)
      removeEventListener('backdrop', change)
      document.removeEventListener('focusin', picked)
      document.removeEventListener('mouseover', picked)
    }
  }, [])
  const url = urls[side] ?? (side === 'ports' ? last : undefined)
  if (!url || url === broken) return null
  return <div className="ui-behind" aria-hidden="true"><img key={url} src={url} alt="" className="fade-in" onError={() => setBroken(url)} /></div>
}
