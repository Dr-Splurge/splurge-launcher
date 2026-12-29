import { useNavigate } from 'react-router-dom'
import { Badge, Button, Progress, Spinner } from '../../ui'
import type { useStoreGame } from '../../core/useStoreGame'
import { cleanError } from '../../core/errors'
import { StoreNotice } from './StoreNotice'

const size = (b: number) => b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : `${Math.round(b / 1024 ** 2)} MB`

// The store game's main action: Download, then live progress, then unpacking, then Installed with Play.
function State({ game: store }: { game: ReturnType<typeof useStoreGame> }) {
  const navigate = useNavigate()
  const { owned, busy, playError, play, quickDownload } = store
  const dl = owned?.dl

  if (owned?.game.exe_path) {
    return (
      <div className="flex flex-wrap items-center gap-4">
        <Button kind="main" size="big" icon="play" onClick={play}>PLAY</Button>
        {playError && <span role="alert">{playError}</span>}
        <Badge tone="good">✓ Installed</Badge>
        <Button kind="quiet" onClick={() => navigate(`/game/${owned.game.id}`)}>In your Library</Button>
      </div>
    )
  }

  if (dl && (dl.status === 'downloading' || dl.status === 'pending' || dl.status === 'paused')) {
    const progress = store.progress[dl.id]
    const done = progress?.downloaded ?? dl.downloaded_bytes
    const total = progress?.total ?? dl.total_bytes
    const percent = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0
    const label = dl.status === 'pending' ? 'Queued — starts when another download finishes'
      : dl.status === 'paused' ? 'Paused'
      : dl.error || 'Downloading'
    return (
      <div className="flex max-w-xl flex-col items-start gap-2">
        <div className="flex justify-between gap-4 self-stretch">
          <strong>{label}</strong>
          <span>{total > 0 ? `${size(done)} of ${size(total)} · ${percent}%` : size(done)}</span>
        </div>
        <Progress value={percent / 100} label={label} className="self-stretch" />
        <Button kind="quiet" size="small" onClick={() => navigate('/downloads')}>Pause or cancel on the Downloads page</Button>
      </div>
    )
  }

  // Downloaded; now being scanned, unpacked or set up (or that needs the user).
  if (dl?.status === 'completed') {
    const working = /^(Scanning|Unpacking|Running)/.test(dl.note || '')
    return (
      <div className="flex flex-wrap items-center gap-4">
        <strong className="flex items-center gap-2">{working && <Spinner />}{working ? 'Installing…' : '✓ Downloaded'}</strong>
        {dl.note && <span>{dl.note}</span>}
        {!working && <Button kind="quiet" onClick={() => navigate(dl.ask ? '/downloads' : `/game/${owned!.game.id}`)}>{dl.ask ? 'Check it on the Downloads page' : 'Finish in your Library'}</Button>}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Button kind="main" size="big" busy={busy} onClick={quickDownload}>
        {busy ? 'Finding fastest link…' : dl?.status === 'error' ? 'Try again' : 'Download'}
      </Button>
      {dl?.status === 'error' && dl.error && <span role="alert">{cleanError(dl.error)}</span>}
    </div>
  )
}

export const DownloadState = ({ game }: { game: ReturnType<typeof useStoreGame> }) => (
  <div className="p-download-state flex flex-col gap-3">
    <State game={game} />
    {game.noticeAt === null && game.notice && <StoreNotice text={game.notice} />}
  </div>
)
