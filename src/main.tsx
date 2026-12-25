import React from 'react'
import ReactDOM from 'react-dom/client'
import { HashRouter } from 'react-router-dom'
import App from './App'
import './index.css'

// Open in the mode it was left in.
if (localStorage.getItem('mode') === 'recomps' && (!location.hash || location.hash === '#/')) location.replace('#/recomps/library')

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </React.StrictMode>
)
