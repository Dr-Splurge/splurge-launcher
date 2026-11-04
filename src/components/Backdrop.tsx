import { useEffect, useState } from 'react'

// The selected game's artwork, blurred behind the whole app (like Big Picture).
export const setBackdrop = (url: string | null | undefined) => {
  if (url) window.dispatchEvent(new CustomEvent('backdrop', { detail: url }))
}

export function Backdrop() {
  const [url, setUrl] = useState<string | null>(null)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    // Short wait so flicking quickly through tiles doesn't flash every picture.
    const onChange = (e: Event) => {
      clearTimeout(timer)
      timer = setTimeout(() => setUrl((e as CustomEvent).detail), 180)
    }
    window.addEventListener('backdrop', onChange)
    return () => window.removeEventListener('backdrop', onChange)
  }, [])

  return (
    <div className="fixed inset-0 -z-0 pointer-events-none overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,#2a1040_0%,#1a0830_30%,#0d0816_65%)]" />
      {url && (
        <img key={url} src={url} alt="" className="fade-in absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-40" />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-surface-dark/30 via-surface-dark/60 to-surface-dark" />
    </div>
  )
}
