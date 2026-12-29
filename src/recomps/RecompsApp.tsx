import { useEffect,  } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { TvApp } from './tv/TvApp'
import { BrowserHost } from './tv/Browser'
import { enterTv, isTv, leaveTv, useTvOffer } from './tv/entry'
import { recomps } from './api'
import { NoticeBanner } from '../panels/shared/NoticeBanner'
import { welcome } from '../panels/ports/Welcome'
import { useShell } from './useShell'
import { portRoutes, Screen } from '../looks/Screens'

// The pages of Recomps and Ports, and what holds while it is open. App.tsx places them inside the look's Frame.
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
  return (
    <>
      {!tv && <NoticeBanner />}
      <Routes>
        <Route path="/recomps/tv/*" element={<TvApp notice={<NoticeBanner />} />} />
        {portRoutes.map(([path, id]) => <Route key={path} path={path} element={<Screen id={id} />} />)}
        <Route path="*" element={<Navigate to="/recomps/library" replace />} />
      </Routes>
      <BrowserHost />
    </>
  )
}
