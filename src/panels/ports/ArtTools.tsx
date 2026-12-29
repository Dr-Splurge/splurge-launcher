// Two helpers of the Artwork popup: crop your picture, or take another app's.
import { useEffect, useRef, useState } from 'react'
import { recomps } from '../../recomps/api'
import { artFor, heroFor, portName } from '../../recomps/format'
import { Slider } from './settingsParts'
import { cropRect } from '../../recomps/pure'
import { useStore } from '../../recomps/store'
import { useArt } from './Picture'
import { Button } from '../../ui'
import type { ArtSlot, Entry } from '../../recomps/types'

// Width over height, and the widest result. A logo keeps its own shape.
const shape: Record<ArtSlot, [number | null, number]> = { cover: [2 / 3, 600], hero: [96 / 31, 1920], logo: [null, 800], icon: [1, 256] }

export function CropPicture({ entry, slot, use }: { entry: Entry; slot: ArtSlot; use: (data: string) => void }) {
  const source = useArt(entry, slot)
  const [image, setImage] = useState<HTMLImageElement>()
  const [zoom, setZoom] = useState(100)
  const [x, setX] = useState(50)
  const [y, setY] = useState(50)
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    setImage(undefined)
    if (!source) return
    const img = new Image()
    img.onload = () => setImage(img)
    img.src = source
  }, [source])
  useEffect(() => {
    const el = canvas.current
    if (!el || !image) return
    const [aspect, widest] = shape[slot]
    const part = cropRect(image.naturalWidth, image.naturalHeight, aspect ?? image.naturalWidth / image.naturalHeight, zoom / 100, x / 100, y / 100)
    el.width = Math.max(1, Math.min(widest, Math.round(part.width)))
    el.height = Math.max(1, Math.round((el.width * part.height) / part.width))
    el.getContext('2d')!.drawImage(image, part.x, part.y, part.width, part.height, 0, 0, el.width, el.height)
  }, [image, zoom, x, y, slot])
  return (
    <div className="p-art-tools ui-row flex flex-wrap items-center gap-4 p-3">
      <canvas ref={canvas} aria-label="The part that is kept" className="max-h-48 max-w-[18rem] rounded" />
      <div className="space-y-2">
        {([['Zoom', zoom, setZoom, 100, 400, 10], ['Left to right', x, setX, 0, 100, 5], ['Top to bottom', y, setY, 0, 100, 5]] as const).map(([label, value, set, min, max, step]) => (
          <div key={label} className="flex items-center gap-2"><span className="w-28 text-xs ui-row-note">{label}</span><Slider label={label} value={value} min={min} max={max} step={step} set={set} /></div>
        ))}
        <Button kind="main" disabled={!image} onClick={() => use(canvas.current!.toDataURL(slot === 'logo' || slot === 'icon' ? 'image/png' : 'image/jpeg', 0.92))}>Keep this part</Button>
      </div>
    </div>
  )
}

const catalogArt = (e: Entry, slot: ArtSlot) =>
  (slot === 'cover' ? artFor(e.app) : slot === 'hero' ? heroFor(e.app) : slot === 'logo' ? [e.app?.libraryArt?.logo] : [e.app?.artwork]).find(u => u?.startsWith('https://'))

function Other({ entry, slot, use }: { entry: Entry; slot: ArtSlot; use: (from: { url: string } | { data: string }) => void }) {
  const own = useArt(entry, slot)
  const url = entry.art?.[slot] ? undefined : catalogArt(entry, slot)
  const src = own ?? url
  return (
    <button disabled={!src} onClick={() => use(url ? { url } : { data: own! })} className="p-art-tools ui-row !block w-28 p-1 text-xs">
      {src && <img src={src} alt="" loading="lazy" className="h-20 w-full rounded object-contain" />}
      <span className="block truncate">{portName(entry)}</span>
    </button>
  )
}

export function OtherArt({ entry, slot, use }: { entry: Entry; slot: ArtSlot; use: (from: { url: string } | { data: string }) => void }) {
  const others = useStore(s => s.library).filter(e => e.key !== entry.key && (e.art?.[slot] || catalogArt(e, slot)))
  if (!others.length) return <p>No other app in your library has a picture to use.</p>
  return <div className="p-art-tools flex max-h-56 flex-wrap gap-2 overflow-y-auto">{others.map(e => <Other key={e.key} entry={e} slot={slot} use={use} />)}</div>
}
