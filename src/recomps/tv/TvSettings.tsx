// The choices that matter from the sofa. Each row steps to its next value when pressed.
import { useTvSettings } from '../../core/tv/settings'

export function TvSettings() {
  const { tv, rows, tabs, leave } = useTvSettings()

  const row = (id: string, label: string, value: string, onClick: () => void) => (
    <button key={id} data-focus-id={id} onClick={onClick} className="tv-setting">
      <span>{label}</span><span className="tv-soft">{value}</span>
    </button>
  )

  return (
    <div className="tv-scroll">
      <div className="tv-settings">
        {rows.map(r => row(r.id, r.label, r.value, r.next))}

        {tabs.length > 0 && <h2 className="tv-h2">Console tabs</h2>}
        {tabs.map((c, i) => (
          <div key={c.id} className="flex gap-2">
            {row(`tab-${c.id}`, c.name, tv.tabs.off.includes(c.id) ? 'Hidden' : 'Shown', c.toggle)}
            <button data-focus-id={`up-${c.id}`} aria-label={`Move ${c.name} earlier`} disabled={!i} className="tv-setting tv-earlier"
              onClick={c.earlier}>Earlier</button>
          </div>
        ))}

        <h2 className="tv-h2">Leave</h2>
        {leave.map(r => row(r.id, r.label, r.value, r.next))}
      </div>
    </div>
  )
}
