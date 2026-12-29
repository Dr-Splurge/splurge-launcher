import { useNavigate } from 'react-router-dom'
import { Button } from '../../ui'

export function StoreNotice({ text }: { text: string }) {
  const navigate = useNavigate()
  return (
    <div role="status" className="p-store-notice flex items-center gap-3 px-4 py-3">
      <span className="flex-1">{text}</span>
      <Button kind="quiet" size="small" onClick={() => navigate('/downloads')}>Open Downloads</Button>
    </div>
  )
}
