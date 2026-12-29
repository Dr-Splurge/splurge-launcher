import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Game } from '../types'
import { cleanError } from './errors'
import { useBackdrop } from './backdrop'

export function useGamePage(id: string | undefined) {
  const navigate = useNavigate()
  const [game, setGame] = useState<Game | null>(null)
  const [missing, setMissing] = useState(false)
  const [armed, setArmed] = useState(false)
  const [error, setError] = useState('')
  const [protons, setProtons] = useState<{ path: string; name: string }[]>([])
  const [choices, setChoices] = useState<Awaited<ReturnType<typeof window.api.exeChoices>> | null>(null)
  const [picking, setPicking] = useState(false)
  const [installing, setInstalling] = useState(false)
  const [steamMsg, setSteamMsg] = useState('')
  const [browsing, setBrowsing] = useState(false)
  useBackdrop('games', game?.cover_url)
  const linux = window.api?.platform === 'linux'

  const loadChoices = () => id && window.api.exeChoices(id).then(setChoices)

  useEffect(() => {
    if (!id || !window.api) return
    // No .exe set yet: let the app find it (unpacking first if needed); only ask if it can't tell.
    setMissing(false)
    window.api.getGame(id).then(async g => {
      if (!g) return setMissing(true)
      setGame(g)
      if (g.exe_path) return
      setInstalling(true)
      const found = await window.api.autoExe(id).catch(() => g)
      setInstalling(false)
      setGame(found)
      if (!found?.exe_path) { setPicking(true); loadChoices() }
    }).catch(() => setMissing(true))
    if (linux) window.api.listProtons().then(setProtons)
  }, [id])

  const pickExe = async (path: string) => {
    if (!game) return
    const hadExe = !!game.exe_path
    setGame(await window.api.setExePath(game.id, path))
    setPicking(false)
    if (hadExe && linux) setSteamMsg('Steam entry updated to the new file. It shows after Steam restarts.')
  }

  const remakeSteam = async () => {
    if (!game) return
    setSteamMsg('Updating Steam…')
    const changed = await window.api.remakeSteamEntry(game.id).catch(() => false)
    setSteamMsg(changed ? 'Done. It shows in Steam after Steam restarts.' : 'Steam already has the right entry for this game.')
  }

  // The system file browser is hard to use with a controller, so it's only the fallback.
  const handleBrowse = async () => {
    const path = await window.api.selectFile()
    if (path) pickExe(path)
  }

  const handleSetExe = () => {
    setPicking(p => !p)
    loadChoices()
  }

  const handleReinstall = async () => {
    if (!game || !choices?.reinstall) return
    setInstalling(true)
    await window.api.installDownload(choices.reinstall).catch(() => {})
    setInstalling(false)
    const g = await window.api.getGame(game.id)
    setGame(g)
    if (g.exe_path) setPicking(false)
    else loadChoices()
  }

  const handleLaunch = async () => {
    if (!game) return
    setError('')
    try {
      await window.api.launchGame(game.id)
    } catch (err) {
      setError(cleanError(err) || 'Failed to launch game')
    }
  }

  // First press arms it, a second press within 5 seconds deletes (a pop-up box can't be used with a controller).
  const handleUninstall = async () => {
    if (!game) return
    if (!armed) {
      setArmed(true)
      setTimeout(() => setArmed(false), 5000)
      return
    }
    setArmed(false)
    try {
      await window.api.uninstallGame(game.id)
      navigate('/library')
    } catch (err) {
      setError(cleanError(err))
    }
  }

  const saveOptions = async (opts: { launch_options?: string; proton?: string }) => {
    if (!game) return
    setGame(await window.api.setGameOptions(game.id, {
      launch_options: opts.launch_options ?? game.launch_options ?? '',
      proton: opts.proton ?? game.proton ?? '',
    }))
  }

  // The Deck has no usable file manager, so the app shows its own.
  const openFiles = () => window.api?.deck ? setBrowsing(true) : window.api.openFolder(game!.install_path!)

  return {
    game, missing, error, choices, picking, installing, armed, protons, steamMsg, linux, browsing,
    play: handleLaunch, togglePicker: handleSetExe, pickExe, browseExe: handleBrowse, unpack: handleReinstall,
    uninstall: handleUninstall, saveOptions, remakeSteam, openFiles, closeFiles: () => setBrowsing(false),
  }
}

// As the old game page wrote it, so every look says the same.
export const gameSize = (b: number) => b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`
