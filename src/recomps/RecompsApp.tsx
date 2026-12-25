import { Navigate, Route, Routes } from 'react-router-dom'
import { Dialogs } from './actions'
import { Library } from './pages/Library'
import { Discover } from './pages/Discover'
import { AppPage } from './pages/AppPage'
import { Downloads } from './pages/Downloads'
import { Settings } from './pages/Settings'

// The pages of Recomps and Ports. The top bar is RecompsBar; App.tsx places both.
export default function RecompsApp() {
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
