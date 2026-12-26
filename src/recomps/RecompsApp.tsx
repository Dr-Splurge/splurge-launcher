import { useEffect, useLayoutEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { TvApp } from './tv/TvApp'
import { BrowserHost } from './tv/Browser'
import { enterTv, isTv, leaveTv, useTvOffer } from './tv/entry'
import { heroFor } from './format'
import { getState } from './store'
import { onRecomps, recomps } from './api'
import { Button } from './components/ui'
import { welcome } from './components/Welcome'
import { useShell } from './useShell'
import { GamePage } from './pages/GamePage'
import { DeveloperPage } from './pages/DeveloperPage'
import { Dialogs } from './actions'
import type { RecompsEvents } from './types'
import { Library } from './pages/Library'
import { Discover } from './pages/Discover'
import { AppPage } from './pages/AppPage'
import { Downloads } from './pages/Downloads'
import { Settings } from './pages/Settings'

// The pages of Recomps and Ports. The top bar is RecompsBar; App.tsx places both.
// An app stopped right away, or left a message when it closed.
let notice: RecompsEvents['notice'] | null = null
function Notice() {
  const [shown, set] = useState(notice)
  const [details, setDetails] = useState(false)
  const show = (n: typeof notice) => { notice = n; set(n); setDetails(false) }
  useEffect(() => onRecomps('notice', show), [])
  if (!shown) return null
  return (
    <div role="alert" className="mb-3 rounded-xl border border-amber-300/40 bg-amber-300/10 px-4 py-2 text-sm">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-amber-100">{shown.message}</p>
        {shown.detail && <Button className="!py-1 !text-xs" aria-expanded={details} onClick={() => setDetails(!details)}>Details</Button>}
        <Button kind="quiet" className="!py-1 !text-xs" onClick={() => show(null)}>Dismiss</Button>
      </div>
      {details && <pre tabIndex={0} className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg bg-black/40 p-3 text-xs">{shown.detail}</pre>}
    </div>
  )
}

export default function RecompsApp() {
  const tv = isTv(useLocation().pathname)
  useShell(tv)
  useTvOffer(!tv)
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key !== 'F11' || e.repeat) return
      e.preventDefault()
      if (tv) leaveTv(); else enterTv()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [tv])
  useEffect(() => {
    let live = true
    recomps.settings().then(s => { if (live && !s.setupDone) welcome() }, () => {})
    return () => { live = false }
  }, [])
  // The Games artwork behind the app doesn't belong here: show the last played app's (or nothing), and put it back on leaving.
  // A layout effect, so a page's own picture (set in a normal effect) wins.
  useLayoutEffect(() => {
    const show = (url: string | null) => { window.dispatchEvent(new CustomEvent('backdrop', { detail: url })) }
    const before = document.querySelector<HTMLImageElement>('img.blur-2xl')?.getAttribute('src') ?? null
    const last = getState().library.filter(e => e.lastPlayed && !e.hidden).sort((a, b) => b.lastPlayed! - a.lastPlayed!)[0]
    show(heroFor(last?.app).find(Boolean) ?? null)
    return () => show(before)
  }, [])
  return (
    <>
      {!tv && <Notice />}
      <Routes>
        <Route path="/recomps/tv/*" element={<TvApp notice={<Notice />} />} />
        <Route path="/recomps/library" element={<Library />} />
        <Route path="/recomps/discover" element={<Discover />} />
        <Route path="/recomps/app/:slug" element={<AppPage />} />
        <Route path="/recomps/game/:slug" element={<GamePage />} />
        <Route path="/recomps/developer/:key" element={<DeveloperPage />} />
        <Route path="/recomps/downloads" element={<Downloads />} />
        <Route path="/recomps/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/recomps/library" replace />} />
      </Routes>
      <Dialogs />
      <BrowserHost />
    </>
  )
}
