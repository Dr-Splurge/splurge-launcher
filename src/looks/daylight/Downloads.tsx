import { Link, useNavigate } from 'react-router-dom'
import { useDownloads } from '../../core/useDownloads'
import { DownloadRow } from '../../panels/games'
import { Button, Empty } from '../../ui'
import { Head, Sect } from './common'

export function Downloads() {
  const navigate = useNavigate()
  const actions = useDownloads()
  const { items } = actions
  const ask = items.filter(i => i.dl.ask || /Windows Defender/.test(i.dl.note || ''))
  const done = items.filter(i => !ask.includes(i) && (i.dl.status === 'completed' || i.dl.status === 'error'))
  const now = items.filter(i => !ask.includes(i) && !done.includes(i))
  return (
    <div className="dl-page">
      <Head title="Downloads"><Link to="/settings">Download settings</Link></Head>
      {!items.length && <Empty title="No downloads">Search for games and start downloading<br /><Button onClick={() => navigate('/browse')}>Browse games</Button></Empty>}
      {([['Needs your OK', ask], ['Now', now], ['Failed and finished', done]] as const).map(([title, list]) => list.length > 0 && (
        <section key={title} className="dl-group">
          <Sect title={title} />
          <div className="dl-rows">{list.map(i => <DownloadRow key={i.dl.id} item={i} actions={actions} />)}</div>
        </section>
      ))}
    </div>
  )
}
