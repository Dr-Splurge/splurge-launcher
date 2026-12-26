// The user's own music folder, played while Recomps and Ports is open.
import { useSyncExternalStore } from 'react'
import { recomps } from './api'
import { getState } from './store'

let tracks: { name: string; url: string }[] = []
let at = 0
let audio: HTMLAudioElement | null = null
let state = { lists: [] as string[], count: 0, name: '', playing: false }
const listeners = new Set<() => void>()
let lists: string[] = [] // folders of the music folder, each one a playlist
const emit = () => { state = { lists, count: tracks.length, name: tracks[at]?.name ?? '', playing: !!audio && !audio.paused }; listeners.forEach(l => l()) }

function player() {
  if (!audio) {
    audio = new Audio()
    audio.onended = () => next()
    audio.onplay = audio.onpause = emit
    // A file that can't be played is skipped, once round at most.
    let failed = 0
    audio.onplaying = () => { failed = 0 }
    audio.onerror = () => { if (++failed < tracks.length) next() }
  }
  return audio
}
export function play() {
  if (!tracks.length) return
  const a = player()
  if (a.src !== tracks[at].url) a.src = tracks[at].url
  a.volume = getState().window.volume / 100
  a.play().catch(e => console.error('recomps music', e))
  emit()
}
// True when it was playing.
export function pause() {
  if (!audio || audio.paused) return false
  audio.pause()
  return true
}
export function next() { if (tracks.length) { at = (at + 1) % tracks.length; play() } }
export function setVolume(v: number) { if (audio) audio.volume = v / 100 }
let generation = 0 // a stop() cancels a load still on its way
export function stop() { generation++; if (audio) { audio.pause(); audio.removeAttribute('src') } tracks = []; at = 0; emit() }
// Reads the folder; false when there is nothing to play.
export async function loadMusic() {
  const mine = generation
  const found = await recomps.music().catch(() => [])
  if (mine !== generation) return false
  if (!found.length) { stop(); lists = []; return false }
  lists = [...new Set(found.flatMap(t => t.folder ? [t.folder] : []))]
  const list = getState().window.musicList
  const chosen = found.filter(t => t.folder === list)
  tracks = list && chosen.length ? chosen : found
  at = Math.min(at, tracks.length - 1)
  emit()
  return true
}
export const useMusic = () => useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, () => state)
