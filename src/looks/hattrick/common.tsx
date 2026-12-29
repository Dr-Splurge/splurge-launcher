import { useState, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react'
import { Button, Cover, CoverTile, Dialog, Icon } from '../../ui'
import { useCover } from '../../core/covers'

// Grounds that all carry white text at 4.5:1 or better. A title always gets the same one.
const GROUNDS = ['#5B1BD0', '#7A1470', '#1B4FB8', '#0F6B55', '#9C2A2A', '#8A3B00', '#2A3A8C', '#6B1F8F', '#135E75', '#7A0F45']
export const ground = (title: string) => {
  let h = 0
  for (const c of title) h = (h * 31 + c.codePointAt(0)!) >>> 0
  return { '--ground': GROUNDS[h % GROUNDS.length] } as CSSProperties
}

// Wide art fills its box; a tall cover gets a box of its own shape, on the game's colour.
export function useShape() {
  const [wide, setWide] = useState(false)
  const onLoadCapture = (e: SyntheticEvent) => {
    const img = e.target as HTMLImageElement
    setWide(img.naturalWidth > img.naturalHeight)
  }
  return { 'data-wide': wide || undefined, onLoadCapture }
}

export function Art({ title, cover, shape }: { title: string; cover: string | null; shape?: 'box' | 'wide' }) {
  const [src, failed] = useCover(title, cover)
  return <Cover title={title} src={src} onError={failed} shape={shape} />
}

type Props = { title: string; cover: string | null; sub?: ReactNode; fav: boolean; onFav: () => void; onOpen: () => void; onSelect?: () => void }
export const GameCard = ({ title, cover, ...rest }: Props) => <CoverTile title={title} cover={<Art title={title} cover={cover} />} {...rest} />

export const Loading = ({ n = 14 }: { n?: number }) => (
  <div className="ht-grid grid" aria-busy="true" aria-label="Loading">{Array.from({ length: n }, (_, i) => <span key={i} className="ht-skel" />)}</div>
)

export function Popup({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog wide label={label} onClose={onClose}>
      {children}
      <Button className="ht-close" icon="close" onClick={onClose}>Close</Button>
    </Dialog>
  )
}

export function useFlag() {
  const [on, setOn] = useState(false)
  return [on, () => setOn(true), () => setOn(false)] as const
}

export const Fan = ({ games }: { games: { title: string; cover: string | null }[] }) => games.length
  ? <span className="ht-fan" aria-hidden="true">{games.slice(0, 3).map(g => <Art key={g.title} title={g.title} cover={g.cover} />)}</span>
  : <Icon name="browse" />
