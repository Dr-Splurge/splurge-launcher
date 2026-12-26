// Getting into and out of TV mode.
import { createElement, useEffect } from 'react'
import { recomps } from '../api'
import { ask, Sheet } from '../actions'
import { isRecomps } from '../nav'
import { getState, setWindow } from '../store'
import { Button } from '../components/ui'
import { tvDefaults, type TvUi } from './logic'

export const isTv = (path: string) => path === '/recomps/tv' || path.startsWith('/recomps/tv/')
export const tvUi = (): TvUi => ({ ...tvDefaults, ...getState().window.tv })
export const setTv = (patch: Partial<TvUi>) => setWindow({ tv: { ...tvUi(), ...patch } })

// The page before, and its place in the history.
let from = { hash: '#/recomps/library', at: 0 }
const at = () => (window.history.state?.idx as number) ?? 0
// Like the router's own navigate: it keeps count of the history, which setting location.hash would lose.
function show(hash: string, replace = false) {
  window.history[replace ? 'replaceState' : 'pushState']({ idx: at() + (replace ? 0 : 1) }, '', hash)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function enterTv() {
  if (isTv(location.hash.slice(1))) return
  from = { hash: location.hash || '#/', at: at() }
  show('#/recomps/tv')
}

// Back to the page before, or on to `to`. The TV screens drop out of the history.
export function leaveTv(to?: string) {
  const back = at() - from.at
  if (back > 0) {
    if (to) window.addEventListener('popstate', () => setTimeout(() => show(`#${to}`)), { once: true })
    window.history.go(-back)
  } else show(to ? `#${to}` : from.hash, true)
}

// Once, at start: --tv-mode always; otherwise the setting, when the app opens in Recomps and Ports.
export async function startTv() {
  if (!window.recomps) return
  window.addEventListener('tv-mode', enterTv) // --tv-mode on a second start
  const shell = await recomps.shell()
  let go = shell.tv
  if (!go && isRecomps(location.hash.slice(1))) {
    const { ui } = await recomps.settings()
    const start = (ui.window as { tv?: Partial<TvUi> } | undefined)?.tv?.start ?? tvDefaults.start
    go = start === 'always' || (start === 'auto' && shell.gameMode)
  }
  if (go) enterTv()
}

// The first time a controller button is pressed outside TV mode.
let offered = false
export function useTvOffer(on: boolean) {
  useEffect(() => {
    if (!on) return
    const first = (event: Event) => {
      if (offered || !getState().ui || !tvUi().offer || document.querySelector('[data-gamepad-trap]')) return
      offered = true
      event.preventDefault()
      ask<'yes' | 'never'>(done => createElement(Sheet, {
        title: 'Switch to TV mode?',
        actions: [
          createElement(Button, { key: 'never', kind: 'quiet', onClick: () => done('never') }, "Don't ask again"),
          createElement(Button, { key: 'no', onClick: () => done(), 'data-autofocus': true } as object, 'Not now'),
          createElement(Button, { key: 'yes', kind: 'primary', onClick: () => done('yes') }, 'TV mode'),
        ],
        children: createElement('p', null, 'A full screen made for a controller. The TV button at the top (or F11) opens it any time.'),
      })).then(choice => {
        if (choice === 'yes') enterTv()
        if (choice === 'never') setTv({ offer: false })
      })
    }
    window.addEventListener('gamepad-button', first)
    return () => window.removeEventListener('gamepad-button', first)
  }, [on])
}
