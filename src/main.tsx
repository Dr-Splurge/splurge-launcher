import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'
import { startTv } from './recomps/tv/entry'

// Open in the mode it was left in.
if (localStorage.getItem('mode') === 'recomps' && (!location.hash || location.hash === '#/')) location.replace('#/recomps/library')
// --tv-mode, or the setting (Steam's Game Mode).
startTv().catch(e => console.error(e))

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
)
