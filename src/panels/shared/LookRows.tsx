import { Segmented } from '../../ui'
import { setLook, useLook } from '../../looks/look'
import './panels.css'

const LOOKS = [['daylight', 'Daylight'], ['hattrick', 'Hat Trick']] as const

// The Look choice: the Games settings and the Ports settings both show this one.
export function LookRows() {
  const { look, theme } = useLook()
  return (
    <div className="p-look-rows flex flex-col items-start gap-3">
      <h2>Look</h2>
      <div role="group" aria-label="Look" className="flex flex-wrap gap-3">
        {LOOKS.map(([id, name]) => (
          <button key={id} type="button" aria-pressed={look === id} onClick={() => setLook({ look: id })} className="ui-chip p-look-card flex flex-col items-center gap-2 p-2">
            <span aria-hidden="true" data-picture={id === 'daylight' ? theme : id} className="p-look-picture">
              {Array.from({ length: 6 }, (_, i) => <i key={i} />)}
            </span>
            {name}
          </button>
        ))}
      </div>
      {look === 'daylight' && <Segmented items={[{ id: 'dark', label: 'Dark' }, { id: 'light', label: 'Light' }]} at={theme} set={t => setLook({ theme: t })} />}
    </div>
  )
}
