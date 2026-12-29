import { useEffect, useState, type ReactNode } from 'react'
import { useCover } from '../../core/covers'
import { Cover, Icon, IconButton } from '../../ui'

export function Thumb({ title, url, shape = 'box', className }: { title: string; url: string | null; shape?: 'box' | 'wide'; className?: string }) {
  const [src, failed] = useCover(title, url)
  return <Cover title={title} src={src} onError={failed} shape={shape} className={className} />
}

export function Head({ title, note, children }: { title: string; note?: ReactNode; children?: ReactNode }) {
  return <div className="dl-head"><div><h1>{title}</h1>{note && <p>{note}</p>}</div>{children}</div>
}

export function Sect({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="dl-sect"><h2>{title}</h2>{children}</div>
}

export const FavButton = ({ fav, toggle }: { fav: boolean; toggle: () => void }) =>
  <IconButton icon={fav ? 'heartFilled' : 'heart'} label={fav ? 'Remove from favorites' : 'Add to favorites'} onClick={toggle} />

// X clicks the [data-fav] inside the focused row; F does the same from a keyboard.
export function RowButton({ fav, onFav, className = '', children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { fav: boolean; onFav: () => void }) {
  return (
    <button type="button" {...rest} className={className}
      onKeyDown={e => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat) onFav() }}>
      {children}
      <span data-fav data-on={fav || undefined} className="dl-fav" title={fav ? 'Remove from favorites (X or F)' : 'Add to favorites (X or F)'}
        onClick={e => { e.stopPropagation(); onFav() }}><Icon name={fav ? 'heartFilled' : 'heart'} /></span>
    </button>
  )
}

export function ago(date: string | null | undefined) {
  const t = date ? Date.parse(date.includes('T') ? date : date.replace(' ', 'T') + 'Z') : NaN
  if (!t) return 'Never'
  const days = Math.floor((Date.now() - t) / 864e5)
  return days < 1 ? 'Today' : days === 1 ? 'Yesterday' : days < 7 ? `${days} days ago`
    : new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: new Date(t).getFullYear() === new Date().getFullYear() ? undefined : 'numeric' })
}

export function useWindowSize() {
  const [size, set] = useState([innerWidth, innerHeight])
  useEffect(() => {
    const on = () => set([innerWidth, innerHeight])
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  return size
}
