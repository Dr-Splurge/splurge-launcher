import { useEffect, useState } from 'react'

export function useToasts() {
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
  return { modToast: msg }
}
