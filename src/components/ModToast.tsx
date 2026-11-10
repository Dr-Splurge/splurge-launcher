import { useEffect, useState } from 'react'

// Installs started from a website's "Mod Manager Download" link can finish on any page, so they report here.
export function ModToast() {
  const [msg, setMsg] = useState<string | null>(null)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>
    const off = window.api?.onModStatus(d => {
      if (!d.link) return
      setMsg(d.message)
      clearTimeout(t)
      t = setTimeout(() => setMsg(null), 8000)
    })
    return () => { off?.(); clearTimeout(t) }
  }, [])
  if (!msg) return null
  return (
    <div className="fixed bottom-16 right-6 z-50 max-w-sm bg-surface border border-accent/40 rounded-lg px-4 py-3 text-sm shadow-2xl">
      {msg}
    </div>
  )
}
