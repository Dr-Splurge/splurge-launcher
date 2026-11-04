import { useEffect, useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import type { Game } from '../types'

export function GameDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [game, setGame] = useState<Game | null>(null)

  useEffect(() => {
    if (id && window.api) window.api.getGame(id).then(setGame)
  }, [id])

  if (!game) return <div className="text-muted">Loading...</div>

  const handleSetExe = async () => {
    const path = await window.api.selectFile()
    if (path && id) {
      const updated = await window.api.setExePath(id, path)
      setGame(updated)
    }
  }

  const handleLaunch = async () => {
    try {
      await window.api.launchGame(game.id)
    } catch (err: any) {
      alert(err.message || 'Failed to launch game')
    }
  }

  const handleRemove = async () => {
    if (confirm(`Remove "${game.title}" from your library?`)) {
      await window.api.removeGame(game.id)
      navigate('/')
    }
  }

  return (
    <div>
      <button onClick={() => navigate(-1)} className="text-muted hover:text-white mb-4 flex items-center gap-1 text-sm">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      <div className="flex gap-6">
        <div className="w-64 flex-shrink-0">
          <div className="aspect-[3/4] rounded-lg overflow-hidden bg-surface">
            {game.cover_url ? (
              <img src={game.cover_url} alt={game.title} className="w-full h-full object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted/30">
                <svg className="w-16 h-16" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1"><path strokeLinecap="round" strokeLinejoin="round" d="M15 5v2m0 4v2m0 4v2M5 5a2 2 0 00-2 2v3a2 2 0 110 4v3a2 2 0 002 2h14a2 2 0 002-2v-3a2 2 0 110-4V7a2 2 0 00-2-2H5z" /></svg>
              </div>
            )}
          </div>
        </div>

        <div className="flex-1">
          <h1 className="text-3xl font-bold mb-2">{game.title}</h1>

          {game.genre && <p className="text-muted mb-1">Genre: {game.genre}</p>}
          {game.source_site && <p className="text-muted mb-1">Source: {game.source_site}</p>}
          {game.last_played && (
            <p className="text-muted mb-1">Last played: {new Date(game.last_played).toLocaleDateString()}</p>
          )}
          {game.install_path && (
            <p className="text-muted text-sm mb-4 break-all">Path: {game.install_path}</p>
          )}

          {game.description && (
            <p className="text-muted text-sm mb-6 line-clamp-4">{game.description}</p>
          )}

          <div className="flex gap-3">
            {game.exe_path ? (
              <button onClick={handleLaunch}
                className="px-10 py-3.5 bg-go hover:bg-go-hover rounded-md font-bold text-xl transition-colors">
                PLAY
              </button>
            ) : (
              <button onClick={handleSetExe}
                className="px-6 py-3 bg-accent hover:bg-accent-hover rounded-lg font-medium transition-colors">
                Set Executable
              </button>
            )}
            {game.exe_path && (
              <button onClick={handleSetExe}
                className="px-4 py-3 bg-surface hover:bg-surface-light rounded-lg text-sm text-muted transition-colors">
                Change Exe
              </button>
            )}
            <button onClick={handleRemove}
              className="px-4 py-3 bg-red-500/10 text-red-400 hover:bg-red-500/20 rounded-lg text-sm transition-colors">
              Remove
            </button>
          </div>

          {game.exe_path && (
            <p className="text-xs text-muted mt-3 break-all">Executable: {game.exe_path}</p>
          )}
        </div>
      </div>
    </div>
  )
}
