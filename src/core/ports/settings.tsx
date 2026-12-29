// Recomps and Ports settings.
import { useEffect, useRef, useState } from 'react'
import { errorText, recomps } from '../../recomps/api'
import { run, showError, confirm, showToast } from '../../recomps/actions'
import { bytes } from '../../recomps/format'
import { useStore, reloadUi, setWindow } from '../../recomps/store'
import type { RecompsSettings } from '../../recomps/types'
import { loadMusic, play, useMusic } from '../../recomps/music'
import { useRunners } from '../../panels/ports/pc'
import { barIds } from '../../recomps/components/bar'

export function useTokens() {
  const [hosts, setHosts] = useState<string[]>([])
  const [host, setHost] = useState('github.com')
  const [token, setToken] = useState('')
  const load = () => recomps.tokens().then(setHosts, e => showError(errorText(e)))
  useEffect(() => { load() }, [])
  const save = async (h: string, t: string | null) => { if (await run(recomps.setToken(h, t))) { setToken(''); load() } }
  const add = () => { if (host.trim() && token.trim()) save(host.trim(), token.trim()) }
  return { hosts, host, setHost, token, setToken, load, save, add }
}

export function usePortSettings() {
  const [settings, setSettings] = useState<RecompsSettings>()
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const [search, setSearch] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const library = useStore(s => s.library), discover = useStore(s => s.discover)
  const [consoles, setConsoles] = useState<{ id: string; name: string }[]>([])
  const load = () => { setError(''); recomps.settings().then(setSettings, e => setError(errorText(e))) }
  useEffect(() => {
    load()
    recomps.facets().then(f => setConsoles(f.data.consoles), () => {})
    const find = (e: KeyboardEvent) => { if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); input.current?.focus() } }
    window.addEventListener('keydown', find)
    return () => window.removeEventListener('keydown', find)
  }, [])

  const save = (patch: Partial<RecompsSettings>) => recomps.setSettings(patch).then(setSettings, e => showError(errorText(e)))
  const pickDir = async (use: (dir: string) => Partial<RecompsSettings>) => { const dir = await recomps.pickFolder(); if (dir) await save(use(dir)) }

  const missing = library.filter(e => e.missing)
  return { settings, error, checking, setChecking, search, setSearch, input, library, discover, consoles, load, save, pickDir, missing }
}

export function useMoreSettings({ settings: s, save, reload }: Props) {
  const prefs = useStore(st => st.window)
  const music = useMusic()
  const runners = useRunners()
  const [kept, setKept] = useState<{ bytes: number; files: number }>()
  const [hasBackground, setHasBackground] = useState(false)
  const loadKept = () => recomps.keptDownloads().then(setKept, () => {})
  useEffect(() => { loadKept() }, [s.keepDownloads, s.keepDownloadsGb])
  useEffect(() => { recomps.background().then(b => setHasBackground(!!b), () => {}) }, [])

  const folder = async (use: (dir: string) => Partial<RecompsSettings>) => { const dir = await recomps.pickFolder(); if (dir) await save(use(dir)) }
  const background = async (clear?: boolean) => {
    try {
      const file = clear ? null : await recomps.pickImage()
      if (!clear && !file) return
      await recomps.setBackground(file ? { file } : null)
      setHasBackground(!!file)
    } catch (e) { await showError(errorText(e)) }
  }
  const musicFolder = async (dir: string | null) => {
    await save({ musicDir: dir })
    if (await loadMusic() && prefs.music) play()
    else if (dir) await showError('No music files were found in that folder.')
  }
  const ids = barIds(prefs.bar)
  const moveButton = (id: string, by: number) => {
    const list = [...ids], at = list.indexOf(id)
    list.splice(at, 1)
    list.splice(at + by, 0, id)
    setWindow({ bar: list })
  }
  const reset = async () => {
    if (!await confirm('Reset settings?', <p>All choices go back to how they were at first. Your library, saves, backups and installed apps stay.</p>, 'Reset', true)) return
    if (await run(recomps.resetSettings())) { await reloadUi(); await reload(); showToast({ text: 'Settings are reset' }) }
  }
  return { prefs, music, runners, kept, hasBackground, loadKept, folder, background, musicFolder, ids, moveButton, reset }
}

export interface Props { settings: RecompsSettings; save: (patch: Partial<RecompsSettings>) => Promise<unknown>; reload: () => unknown }
