import { Routes, Route } from 'react-router-dom'
import { TopBar } from './components/TopBar'
import { Backdrop } from './components/Backdrop'
import { GamepadLayer } from './components/Gamepad'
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
import { useScrollReset } from './hooks/usePageMemory'

export default function App() {
  useScrollReset()
  return (
    <div className="relative flex flex-col h-screen text-white">
      <Backdrop />
      <TopBar />
      <main className="relative z-10 flex-1 overflow-y-auto overflow-x-hidden">
        <div className="px-10 pt-4 pb-10">
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/library" element={<Library />} />
            <Route path="/search" element={<Search />} />
            <Route path="/all" element={<AllGames />} />
            <Route path="/trending" element={<Trending />} />
            <Route path="/categories" element={<Categories />} />
            <Route path="/category/:slug" element={<Categories />} />
            <Route path="/downloads" element={<Downloads />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/game/:id" element={<GameDetail />} />
            <Route path="/unified/:id" element={<UnifiedGameDetail />} />
          </Routes>
        </div>
      </main>
      <GamepadLayer />
    </div>
  )
}
