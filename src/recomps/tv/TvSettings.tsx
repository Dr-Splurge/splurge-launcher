// The choices that matter from the sofa. Each row steps to its next value when pressed.
import { useTvSettings } from '../../core/tv/settings'

export function TvSettings() {
  const { tv, rows, tabs, leave } = useTvSettings()

  const row = (id: string, label: string, value: string, onClick: () => void) => (
    <button key={id} data-focus-id={id} onClick={onClick} className="flex w-full items-center gap-4 rounded-lg bg-white/5 px-5 py-3 text-left text-base [scroll-margin:3rem] hover:bg-white/15">
      <span className="flex-1 font-semibold">{label}</span><span className="text-gray-300">{value}</span>
    </button>
  )

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-10 py-4">
      <div className="mx-auto max-w-3xl space-y-2">
        {rows.map(r => row(r.id, r.label, r.value, r.next))}

        {tabs.length > 0 && <h2 className="pt-4 text-lg font-bold">Console tabs</h2>}
        {tabs.map((c, i) => (
          <div key={c.id} className="flex gap-2">
            {row(`tab-${c.id}`, c.name, tv.tabs.off.includes(c.id) ? 'Hidden' : 'Shown', c.toggle)}
            <button data-focus-id={`up-${c.id}`} aria-label={`Move ${c.name} earlier`} disabled={!i} className="shrink-0 rounded-lg bg-white/5 px-5 text-base disabled:opacity-30"
              onClick={c.earlier}>Earlier</button>
          </div>
        ))}

        <h2 className="pt-4 text-lg font-bold">Leave</h2>
        {leave.map(r => row(r.id, r.label, r.value, r.next))}
      </div>
    </div>
  )
}
