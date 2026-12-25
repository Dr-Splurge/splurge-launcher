import { useLayoutEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { heroFor } from './format'
import { getState } from './store'
import { Dialogs } from './actions'
import { Library } from './pages/Library'
import { Discover } from './pages/Discover'
import { AppPage } from './pages/AppPage'
import { Downloads } from './pages/Downloads'
import { Settings } from './pages/Settings'

// The pages of Recomps and Ports. The top bar is RecompsBar; App.tsx places both.
export default function RecompsApp() {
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
      <Routes>
        <Route path="/recomps/library" element={<Library />} />
        <Route path="/recomps/discover" element={<Discover />} />
        <Route path="/recomps/app/:slug" element={<AppPage />} />
        <Route path="/recomps/downloads" element={<Downloads />} />
        <Route path="/recomps/settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/recomps/library" replace />} />
      </Routes>
      <Dialogs />
    </>
  )
}
