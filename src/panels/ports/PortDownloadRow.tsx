import type { ReactNode } from 'react'
import { Cover, Progress } from '../../ui'
import { Picture } from './Picture'
import type { Entry } from '../../recomps/types'

export function PortDownloadRow({ entry, art, name, note, bar, under, children }: { entry?: Entry; art?: string; name: string; note: string; bar?: number; under?: ReactNode; children?: ReactNode }) {
  return (
    <li className="p-port-download ui-row !block p-3">
      <div className="flex items-center gap-4">
        {entry ? <Picture entry={entry} name="" className="h-14 !w-10 shrink-0" /> : <Cover title="" sources={[art]} className="h-14 !w-10 shrink-0" />}
        <div className="min-w-0 flex-1">
          <p className="ui-row-title truncate">{name}</p>
          <p className="ui-row-note break-words">{note}</p>
          {bar != null && <div className="mt-1.5"><Progress value={bar} label={name} /></div>}
        </div>
        {children}
      </div>
      {under}
    </li>
  )
}
