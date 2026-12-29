import { useEffect, useLayoutEffect, useState } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { TvApp } from './tv/TvApp'
import { BrowserHost } from './tv/Browser'
import { enterTv, isTv, leaveTv, useTvOffer } from './tv/entry'
import { heroFor } from './format'
import { getState } from './store'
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
      {!tv && <NoticeBanner />}
      <Routes>
        <Route path="/recomps/tv/*" element={<TvApp notice={<NoticeBanner />} />} />
        {portRoutes.map(([path, id, Old]) => <Route key={path} path={path} element={<Screen id={id} old={Old} />} />)}
        <Route path="*" element={<Navigate to="/recomps/library" replace />} />
      </Routes>
      <BrowserHost />
    </>
  )
}
