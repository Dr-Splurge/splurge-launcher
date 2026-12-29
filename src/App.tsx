import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import RecompsApp from './recomps/RecompsApp'
import { isRecomps } from './recomps/nav'
import { isTv } from './recomps/tv/entry'
import { Backdrop } from './components/Backdrop'
import { ModToast } from './panels/shared/ModToast'
import { OnScreenKeyboard } from './panels/shared/OnScreenKeyboard'
import { UpdateBanner } from './panels/shared/UpdateBanner'
import { useGamepad } from './hooks/useGamepad'
import { useScrollReset } from './hooks/usePageMemory'
import { gameRoutes, Screen, useIsOld, useLookModule } from './looks/Screens'
// Every part in every state: development, or a test that asked for it.
const galleryAllowed = () => import.meta.env.DEV || !!localStorage.getItem('splurge-gallery')
import { Dialogs } from './panels/Dialogs'

const Gallery = lazy(() => import('./looks/gallery'))

export default function App() {
  useScrollReset()
  useGamepad()
  const { pathname } = useLocation()
  const recomps = isRecomps(pathname)
  const tv = isTv(pathname) // full screen, with its own tabs and hints
  const gallery = pathname === '/gallery' && galleryAllowed()
  const bare = tv || gallery
  const old = useIsOld(pathname) || tv
  const Frame = useLookModule()?.Frame
  // Remembered so the app opens in the mode it was left in (see main.tsx).
  useEffect(() => localStorage.setItem('mode', recomps ? 'recomps' : 'games'), [recomps])
  // One <main> for every look, so a switch keeps the scroll, and pages that stay keep what was typed.
  return (
    <div className="shell" data-bare={bare || undefined}>
      {!bare && Frame && <Frame at="before" />}
      {old && <div className="shell-under"><Backdrop /></div>}
      <main className={old ? 'shell-old' : ''}>
        {!bare && <UpdateBanner />}
        <div className={old && !tv ? 'px-10 pt-4 pb-10' : ''}>
          {gallery ? <Suspense><Gallery /></Suspense> : recomps ? <RecompsApp /> : (
            <Routes>
              {gameRoutes.map(([path, id, Old]) => <Route key={path} path={path} element={<Screen id={id} old={Old} />} />)}
            </Routes>
          )}
        </div>
      </main>
      {!bare && Frame && <Frame at="after" />}
      <Dialogs />
      <ModToast />
      {/* After the popups, so its trap is the last one. */}
      <OnScreenKeyboard />
    </div>
  )
}
