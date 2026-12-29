import { useEffect, useState } from 'react'
import { Button } from '../../ui'
import { onRecomps } from '../../recomps/api'
import type { RecompsEvents } from '../../recomps/types'

// An app stopped right away, or left a message when it closed. Kept here so it survives changing screens.
let notice: RecompsEvents['notice'] | null = null

export function NoticeBanner() {
  const [shown, set] = useState(notice)
  const [details, setDetails] = useState(false)
  const show = (n: typeof notice) => { notice = n; set(n); setDetails(false) }
  useEffect(() => onRecomps('notice', show), [])
  if (!shown) return null
  return (
    <div role="alert" className="p-notice-banner px-4 py-2">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1">{shown.message}</p>
        {shown.detail && <Button size="small" aria-expanded={details} onClick={() => setDetails(!details)}>Details</Button>}
        <Button kind="quiet" size="small" onClick={() => show(null)}>Dismiss</Button>
      </div>
      {details && <pre tabIndex={0} className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all p-3">{shown.detail}</pre>}
    </div>
  )
}
