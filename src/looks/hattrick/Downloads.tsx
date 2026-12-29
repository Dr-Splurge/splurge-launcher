import { useNavigate } from 'react-router-dom'
import { Button, Empty } from '../../ui'
import { useDownloads } from '../../core/useDownloads'
import { DownloadRow } from '../../panels/games'

export function Downloads() {
  const navigate = useNavigate()
  const actions = useDownloads()
  return (
    <div className="ht-screen ht-downloads">
      <div className="ht-head"><h1>Downloads</h1></div>
      {actions.items.length
        ? actions.items.map(item => <DownloadRow key={item.dl.id} item={item} actions={actions} />)
        : <Empty title="Nothing downloading"><p>Games you download show up here.</p><Button kind="main" onClick={() => navigate('/browse')}>Browse games</Button></Empty>}
    </div>
  )
}
