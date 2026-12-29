import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import { loadLook } from './looks/Screens'
import { KEY, readLook } from './looks/saved'
import './index.css'
import { startTv } from './recomps/tv/entry'

// Open in the mode it was left in.
if (localStorage.getItem('mode') === 'recomps' && (!location.hash || location.hash === '#/')) location.replace('#/recomps/library')
// The look is on <html> already (look.ts sets it on import); draw once its frame and styles are here.
const { look } = readLook(localStorage.getItem(KEY))
loadLook(look).catch(e => console.error(e)).finally(() => {
  // --tv-mode, or the setting (Steam's Game Mode).
  startTv().catch(e => console.error(e))
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <HashRouter>
        <App />
      </HashRouter>
    </React.StrictMode>
  )
  // The other look too, so switching is instant.
  loadLook(look === 'daylight' ? 'hattrick' : 'daylight').catch(e => console.error(e))
})
