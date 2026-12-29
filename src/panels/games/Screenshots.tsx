import { useState } from 'react'
import { Dialog, IconButton, Section } from '../../ui'
import { useReturnFocus } from '../shared/useReturnFocus'

function Viewer({ urls, start, onClose }: { urls: string[]; start: number; onClose: () => void }) {
  const [shot, setShot] = useState(start)
  useReturnFocus()
  const show = (i: number) => setShot((i + urls.length) % urls.length)
  return (
    <Dialog wide label="Screenshot" onClose={onClose}>
      <div className="p-screenshot-viewer flex flex-col items-center gap-3"
        onKeyDown={e => {
          if (e.key === 'ArrowRight') show(shot + 1)
          if (e.key === 'ArrowLeft') show(shot - 1)
        }}>
        {/* The arrows belong to this box, so the pad's left and right change the picture. */}
        <div tabIndex={0} data-autofocus data-gamepad-keys><img src={urls[shot]} alt={`Screenshot ${shot + 1}`} className="max-h-[65vh] max-w-full" /></div>
        <div className="flex items-center gap-4">
          <IconButton icon="chevronLeft" label="Previous screenshot" onClick={() => show(shot - 1)} />
          <span>{shot + 1} / {urls.length} · Esc or Ⓑ to close</span>
          <IconButton icon="chevronRight" label="Next screenshot" onClick={() => show(shot + 1)} />
        </div>
      </div>
    </Dialog>
  )
}

export function Screenshots({ urls }: { urls: string[] }) {
  const [shot, setShot] = useState<number | null>(null)
  if (!urls.length) return null
  return (
    <Section className="p-screenshots" title="Screenshots">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3">
        {urls.map((src, i) => (
          <button key={src} type="button" aria-label={`Screenshot ${i + 1}`} onClick={() => setShot(i)} className="p-screenshot aspect-video overflow-hidden">
            <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {shot !== null && urls[shot] && <Viewer urls={urls} start={shot} onClose={() => setShot(null)} />}
    </Section>
  )
}
