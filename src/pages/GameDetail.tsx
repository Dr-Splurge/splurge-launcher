import { useParams, useNavigate } from 'react-router-dom'
import { fixCover } from '../core/covers'
import { useGamePage } from '../core/useGamePage'
import { ModBrowser } from '../components/ModBrowser'
import { CollectionPicker } from '../components/CollectionPicker'
import { FileBrowser } from '../components/FileBrowser'

export function GameDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const {
    game, missing, play, error, choices, picking, togglePicker, pickExe, browseExe, unpack, installing, uninstall, armed,
    openFiles, browsing, closeFiles, saveOptions, protons, remakeSteam, steamMsg, linux,
  } = useGamePage(id)

  if (missing) {
    return (
      <div className="p-6 text-center">
        <p className="text-muted mb-4">Not in your library.</p>
        <div className="flex justify-center gap-6">
          <button onClick={() => navigate(-1)} className="text-accent hover:underline">Back</button>
          <button onClick={() => navigate('/search')} className="text-accent hover:underline">Search for it</button>
        </div>
      </div>
    )
  }
  if (!game) return <div className="text-muted">Loading...</div>

  return (
    <div>
      <button onClick={() => navigate(-1)} className="text-muted hover:text-white mb-4 flex items-center gap-1 text-sm">
        <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
        Back
      </button>

      <div className="flex gap-6">
        <div className="w-64 flex-shrink-0">
          <div className="aspect-[3/4] rounded-lg overflow-hidden bg-surface">
            {fixCover(game.cover_url) ? (
              <img src={fixCover(game.cover_url)!} alt={game.title} className="w-full h-full object-cover" />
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

          <div className="mb-4">
            <CollectionPicker game={{ title: game.title, cover_url: game.cover_url, game_id: game.id }} />
          </div>

          {game.description && (
            <p className="text-muted text-sm mb-6 line-clamp-4">{game.description}</p>
          )}

          <div className="flex gap-3">
            {game.exe_path ? (
              <button onClick={play}
                className="px-10 py-3.5 bg-go hover:bg-go-hover rounded-md font-bold text-xl transition-colors">
                PLAY
              </button>
            ) : (
              <button onClick={togglePicker}
                className="px-6 py-3 bg-accent hover:bg-accent-hover rounded-lg font-medium transition-colors">
                Set Executable
              </button>
            )}
            {game.exe_path && (
              <button onClick={togglePicker}
                className="px-4 py-3 bg-surface hover:bg-surface-light rounded-lg text-sm text-muted transition-colors">
                Change Exe
              </button>
            )}
            {game.install_path && (
              <button onClick={openFiles}
                className="px-4 py-3 bg-surface hover:bg-surface-light rounded-lg text-sm text-muted transition-colors">
                Browse Local Files
              </button>
            )}
            <button onClick={uninstall}
              className={`px-4 py-3 rounded-lg text-sm transition-colors ${armed ? 'bg-red-600 text-white' : 'bg-red-500/10 text-red-400 hover:bg-red-500/20'}`}>
              {armed ? 'Press again to delete' : game.install_path ? 'Uninstall' : 'Remove'}
            </button>
          </div>

          {error && <p role="alert" className="mt-3 text-sm text-red-300">{error}</p>}

          {installing && !picking &&<p className="mt-3 text-sm text-muted">Finding the file that starts the game…</p>}

          {picking && (
            <div className="mt-5 bg-surface/80 rounded-lg p-4 max-w-2xl">
              <h2 className="font-semibold mb-1">Which file starts the game?</h2>
              {choices?.reinstall && (
                <div className="mb-3">
                  <p className="text-sm text-muted mb-2">This game is still packed up. Unpack it and the app will find the right file itself.</p>
                  <button onClick={unpack} disabled={installing}
                    className="px-5 py-2.5 bg-go hover:bg-go-hover disabled:opacity-60 rounded-lg font-medium transition-colors">
                    {installing ? 'Unpacking…' : 'Unpack and install'}
                  </button>
                </div>
              )}
              {!!choices?.files.length && <p className="text-sm text-muted mb-3">Pick one with A. The best guess is first.</p>}
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {choices?.files.map((f, i) => (
                  <button key={f.path} onClick={() => pickExe(f.path)}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${f.unlikely ? 'border-white/5 text-muted' : 'border-white/10 text-white'} hover:bg-surface-light`}>
                    <span className="break-all">{f.name}</span>
                    <span className="text-xs text-muted ml-2">{(f.size / 1048576).toFixed(1)} MB</span>
                    {i === 0 && !f.unlikely && <span className="ml-2 text-xs px-2 py-0.5 rounded bg-go text-white">Best guess</span>}
                    {f.unlikely && <span className="ml-2 text-xs">(setup or helper program)</span>}
                  </button>
                ))}
              </div>
              {choices && !choices.files.length && !choices.reinstall && (
                <p className="text-sm text-muted mb-2">No programs found in the game's folder.</p>
              )}
              <button onClick={browseExe}
                className="mt-3 px-4 py-2 bg-surface hover:bg-surface-light border border-white/10 rounded-lg text-sm transition-colors">
                Browse files…
              </button>
            </div>
          )}

          {game.exe_path && (
            <p className="text-xs text-muted mt-3 break-all">Executable: {game.exe_path}</p>
          )}

          {game.exe_path && (
            <div className="mt-6 bg-surface/80 rounded-lg p-4 space-y-3 max-w-xl">
              <h2 className="font-semibold">Launch settings</h2>
              <label className="block text-sm text-muted">
                Launch options
                <input key={game.id} defaultValue={game.launch_options || ''} placeholder="e.g. -dx11 -windowed"
                  onBlur={e => saveOptions({ launch_options: e.target.value })}
                  className="mt-1 w-full bg-surface-dark rounded px-3 py-2 text-white text-sm" />
              </label>
              {linux && (
                <label className="block text-sm text-muted">
                  Proton version
                  <select value={game.proton || ''} onChange={e => saveOptions({ proton: e.target.value })}
                    className="mt-1 w-full bg-surface-dark rounded px-3 py-2 text-white text-sm">
                    <option value="">Automatic (best installed)</option>
                    {protons.map(p => <option key={p.path} value={p.path}>{p.name}</option>)}
                  </select>
                </label>
              )}
              <p className="text-xs text-muted">Settings like PROTON_USE_WINED3D=1 go first, then the game's own options.</p>
              {linux && (
                <div className="pt-2 border-t border-white/10 flex items-center gap-3">
                  <button onClick={remakeSteam}
                    className="px-4 py-2 bg-surface-light hover:bg-accent/30 rounded-lg text-sm transition-colors">
                    Remake Steam entry
                  </button>
                  <span className="text-xs text-muted">{steamMsg || 'Points this game\'s Steam entry at the file above.'}</span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ModBrowser title={game.title} gameId={game.install_path ? game.id : null} />
      {browsing && game.install_path && <FileBrowser root={game.install_path} onClose={closeFiles} />}
    </div>
  )
}
