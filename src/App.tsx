import { useEffect } from 'react'
import { Routes, Route, useLocation } from 'react-router-dom'
import RecompsApp from './recomps/RecompsApp'
import { RecompsBar } from './recomps/components/RecompsBar'
import { isRecomps } from './recomps/nav'
import { isTv } from './recomps/tv/entry'
import { TopBar } from './components/TopBar'
import { Backdrop } from './components/Backdrop'
import { GamepadLayer } from './components/Gamepad'
import { ModToast } from './components/ModToast'
import { Library } from './pages/Library'
import { Search } from './pages/Search'
import { Downloads } from './pages/Downloads'
import { Settings } from './pages/Settings'
import { GameDetail } from './pages/GameDetail'
import Home from './pages/Home'
import Categories from './pages/Categories'
import UnifiedGameDetail from './pages/UnifiedGameDetail'
import AllGames from './pages/AllGames'
import Trending from './pages/Trending'
import Mods from './pages/Mods'
import Favorites from './pages/Favorites'
import Collections from './pages/Collections'
import { useScrollReset } from './hooks/usePageMemory'
import { UpdateBanner } from './components/UpdateBanner'

export default function App() {
  useScrollReset()
  const { pathname } = useLocation()
  const recomps = isRecomps(pathname)
  const tv = isTv(pathname) // full screen, with its own tabs and hints
  // Remembered so the app opens in the mode it was left in (see main.tsx).
  useEffect(() => localStorage.setItem('mode', recomps ? 'recomps' : 'games'), [recomps])
  return (
    <div className="relative flex flex-col h-screen text-white">
      <Backdrop />
      {tv ? null : recomps ? <RecompsBar /> : <TopBar />}
      <main className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        {!tv && <UpdateBanner />}
        <div className={tv ? '' : 'px-10 pt-4 pb-10'}>
          {recomps ? <RecompsApp /> : (
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/library" element={<Library />} />
              <Route path="/mods" element={<Mods />} />
              <Route path="/search" element={<Search />} />
              <Route path="/favorites" element={<Favorites />} />
              <Route path="/collections" element={<Collections />} />
              <Route path="/all" element={<AllGames />} />
              <Route path="/trending" element={<Trending />} />
              <Route path="/categories" element={<Categories />} />
              <Route path="/category/:slug" element={<Categories />} />
              <Route path="/downloads" element={<Downloads />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/game/:id" element={<GameDetail />} />
              <Route path="/unified/:id" element={<UnifiedGameDetail />} />
            </Routes>
          )}
        </div>
      </main>
      <ModToast />
      <GamepadLayer bare={tv} />
    </div>
  )
}
