// What holds only while Recomps and Ports is open: interface size, controller choices, sounds and music.
// Everything here is undone on leaving, so Games stays as it was.
import { useEffect, useLayoutEffect, useRef } from 'react'
import { recomps } from './api'
import { confirm, run, showError } from './actions'
import { portName } from './format'
import { loadMusic, pause, play, stop } from './music'
import { tvDefaults, tvScale } from './tv/logic'
import { getState, useStore } from './store'
import { remapButtons } from './pure'

let audio: AudioContext | null = null
function blip(frequency: number, volume: number) {
  audio ??= new AudioContext()
  const tone = audio.createOscillator(), gain = audio.createGain()
  tone.frequency.value = frequency
  gain.gain.setValueAtTime(volume, audio.currentTime)
  gain.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.08)
  tone.connect(gain).connect(audio.destination)
  tone.start()
  tone.stop(audio.currentTime + 0.08)
}

// Told once, however often the mode is entered.
let toldRecovered = false

// tv: TV mode is showing, with its own size.
export function useShell(tv = false) {
  const ready = useStore(s => !!s.ui)
  const { scale, scroll, swapAB, binds, sounds, holdStop, music } = useStore(s => s.window)
  const running = useStore(s => s.library.some(e => e.running))
  const { size, reduceMotion } = useStore(s => s.window.tv) ?? tvDefaults

  // The app's sizes are all in rem, so the root size scales everything.
  useLayoutEffect(() => {
    const root = document.documentElement
    const apply = () => {
      const percent = tv ? tvScale(window.innerWidth, window.innerHeight, size) : scale
      root.style.fontSize = percent === 100 ? '' : `${(17 * percent) / 100}px`
    }
    apply()
    if (tv) {
      root.classList.add('tv')
      root.classList.toggle('reduce-motion', !!reduceMotion)
      window.addEventListener('resize', apply)
    }
    return () => {
      window.removeEventListener('resize', apply)
      root.classList.remove('tv', 'reduce-motion')
      root.style.fontSize = ''
    }
  }, [scale, tv, size, reduceMotion])

  // The shared controller code reads navigator.getGamepads: hand it the buttons moved and the right stick scaled.
  useEffect(() => {
    const moved = binds ?? {}
    if (!swapAB && scroll === 100 && !Object.keys(moved).length) return
    const real = navigator.getGamepads
    navigator.getGamepads = () => real.call(navigator).map(p => {
      if (!p) return p
      const [x, y, rx, ry = 0] = p.axes
      return { id: p.id, connected: p.connected, buttons: remapButtons(p.buttons, moved, swapAB), axes: [x, y, rx, Math.abs(ry) > 0.2 ? (ry * scroll) / 100 : 0] } as unknown as Gamepad
    })
    return () => { navigator.getGamepads = real }
  }, [swapAB, scroll, binds])

  // Start + Select held for two seconds asks to stop the running app. A window only hears the controller while it is in front.
  useEffect(() => {
    if (!holdStop || !running) return
    let since = 0, asked = false
    const timer = setInterval(async () => {
      const pad = document.hasFocus() ? [...navigator.getGamepads()].find(p => p?.connected) : null
      if (!pad?.buttons[8]?.pressed || !pad.buttons[9]?.pressed) { since = 0; asked = false; return }
      since ||= Date.now()
      if (asked || Date.now() - since < 2000) return
      asked = true
      const entry = getState().library.find(e => e.running)
      if (entry && await confirm(`Stop ${portName(entry)}?`, 'Anything it has not saved is lost.', 'Stop', true)) await run(recomps.stopApp(entry.key))
    }, 100)
    return () => clearInterval(timer)
  }, [holdStop, running])

  useEffect(() => {
    if (!sounds) return
    const move = () => blip(520, 0.025)
    const press = (e: Event) => { if ((e.target as Element).closest?.('button, a, select, input')) blip(760, 0.05) }
    document.addEventListener('focusin', move)
    document.addEventListener('click', press, true)
    return () => { document.removeEventListener('focusin', move); document.removeEventListener('click', press, true) }
  }, [sounds])

  const appRuns = useRef(running)
  appRuns.current = running
  useEffect(() => {
    if (!music || !ready) return
    let live = true
    loadMusic().then(found => { if (live && found && !appRuns.current) play() })
    return () => { live = false; stop() }
  }, [music, ready])
  // Paused while an app runs; carries on afterwards only if it was playing.
  const resume = useRef(false)
  useEffect(() => {
    if (running) resume.current = pause() || resume.current
    else if (resume.current) { resume.current = false; play() }
  }, [running])

  useEffect(() => {
    if (toldRecovered) return
    toldRecovered = true
    recomps.recovered().then(message => { if (message) showError(message, 'Your library was recovered') }, () => {})
  }, [])
}
