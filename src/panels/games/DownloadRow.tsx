import { Badge, Button, Progress, Row } from '../../ui'
import type { useDownloads } from '../../core/useDownloads'

function formatBytes(bytes: number) {
  if (!bytes) return '0 B'
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / 1024 ** i).toFixed(1)} ${['B', 'KB', 'MB', 'GB', 'TB'][i]}`
}
const timeLeft = (s: number) => s < 90 ? `${Math.round(s)} sec` : s < 5400 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} hr ${Math.round((s % 3600) / 60)} min`
const TONE = { downloading: 'info', completed: 'good', paused: 'warn', pending: 'warn', error: 'bad' } as const

// `actions` is the list's own useDownloads(), so Clear updates the list.
export function DownloadRow({ item, actions }: { item: ReturnType<typeof useDownloads>['items'][number]; actions: ReturnType<typeof useDownloads> }) {
  const { dl, title, percent, done, total, speed, eta, clearable } = item
  return (
    <Row className="p-download-row" title={<>{title} <Badge tone={TONE[dl.status as keyof typeof TONE] ?? 'info'}>{dl.status === 'pending' ? 'queued' : dl.status}</Badge></>}
      below={<>
        <Progress value={percent / 100} label={`${title} progress`} />
        <div className="flex justify-between gap-4">
          <span>{formatBytes(done)} / {formatBytes(total)}</span>
          <span>{speed > 0 && `${formatBytes(speed)}/s · `}{eta != null && `${timeLeft(eta)} left · `}{percent}%</span>
        </div>
        {dl.error && <p data-tone={dl.status === 'error' ? 'bad' : undefined} className="p-download-error">{dl.error}</p>}
        {dl.note && <p data-tone={/^Installed/.test(dl.note) ? 'good' : /^Windows Defender/.test(dl.note) ? 'bad' : undefined} className="p-download-note">{dl.note}</p>}
        {!!dl.ask && dl.status === 'completed' && (
          <div className="flex gap-2">
            <Button kind="main" onClick={() => actions.install(dl.id)}>Yes, install it</Button>
            <Button kind="danger" onClick={() => actions.cancel(dl.id)}>Delete it</Button>
          </div>
        )}
        {dl.note?.startsWith('Windows Defender flagged') && <Button onClick={() => actions.installAnyway(dl.id)}>Install anyway</Button>}
      </>}>
      {dl.status === 'downloading' && <Button size="small" icon="pause" onClick={() => actions.pause(dl.id)}>Pause</Button>}
      {(dl.status === 'paused' || dl.status === 'error') && <Button size="small" icon="resume" onClick={() => actions.resume(dl.id)}>Resume</Button>}
      {dl.status !== 'completed' && <Button size="small" icon="close" onClick={() => actions.cancel(dl.id)}>Cancel</Button>}
      {clearable && <Button size="small" onClick={() => actions.clear(dl.id)}>Clear</Button>}
    </Row>
  )
}
