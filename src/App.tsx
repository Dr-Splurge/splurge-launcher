import { lazy, Suspense, useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import RecompsApp from './recomps/RecompsApp'
import { isRecomps } from './recomps/nav'
import { isTv } from './recomps/tv/entry'
import { ModToast } from './panels/shared/ModToast'
import { OnScreenKeyboard } from './panels/shared/OnScreenKeyboard'
import { UpdateBanner } from './panels/shared/UpdateBanner'
import { useGamepad } from './hooks/useGamepad'
import { useScrollReset } from './hooks/usePageMemory'
import { gameRoutes, Screen, useLookModule } from './looks/Screens'
import { Dialogs } from './panels/Dialogs'
import { Backdrop } from './core/backdrop'

// Every part in every state, for judging the looks. Never for users: only dev, or a test that set the flag.
const Gallery = lazy(() => import('./looks/gallery'))
const galleryAllowed = () => import.meta.env.DEV || !!localStorage.getItem('splurge-gallery')

export default function App() {
  useScrollReset()
  useGamepad()
  const { pathname } = useLocation()
  const recomps = isRecomps(pathname)
  const tv = isTv(pathname) // full screen, with its own tabs and hints
  const gallery = pathname === '/gallery' && galleryAllowed()
  const bare = tv || gallery
  const Frame = useLookModule()?.Frame
  // Remembered so the app opens in the mode it was left in (see main.tsx).
  useEffect(() => localStorage.setItem('mode', recomps ? 'recomps' : 'games'), [recomps])
  // One <main> for every look, so a switch keeps the scroll, and pages that stay keep what was typed.
  return (
    <div className="shell" data-bare={bare || undefined}>
      {!bare && Frame && <Backdrop side={recomps ? 'ports' : 'games'} />}
      {!bare && Frame && <Frame at="before" />}
      <main>
        {!bare && <UpdateBanner />}
        <div>
          {gallery ? <Suspense><Gallery /></Suspense> : recomps ? <RecompsApp /> : (
            <Routes>
              {gameRoutes.map(([path, id]) => <Route key={path} path={path} element={<Screen id={id} />} />)}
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
