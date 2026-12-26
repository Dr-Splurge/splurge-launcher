// The choices that matter from the sofa. Each row steps to its next value when pressed.
import { useConsoleName } from '../components/Filters'
import { setWindow, useStore } from '../store'
import { leaveTv, setTv } from './entry'
import { consoleTabs, tvDefaults, tvSizes } from './logic'

export function TvSettings() {
  const prefs = useStore(s => s.window)
  const library = useStore(s => s.library)
  const tv = { ...tvDefaults, ...prefs.tv }
  const name = useConsoleName()
  const present = [...new Set(library.filter(e => !e.hidden).flatMap(e => e.app?.consoles ?? []))].map(id => ({ id, name: name(id) }))
  const ordered = consoleTabs(present, { order: tv.tabs.order, off: [] })

  const next = <T,>(list: T[], now: T) => list[(list.indexOf(now) + 1) % list.length]
  const row = (id: string, label: string, value: string, onClick: () => void) => (
    <button key={id} data-focus-id={id} onClick={onClick} className="flex w-full items-center gap-4 rounded-lg bg-white/5 px-5 py-3 text-left text-base [scroll-margin:3rem] hover:bg-white/15">
      <span className="flex-1 font-semibold">{label}</span><span className="text-gray-300">{value}</span>
    </button>
  )
  const onOff = (on: boolean) => (on ? 'On' : 'Off')
  const start = { auto: "In Steam's Game Mode", always: 'Always', never: 'Never' }
  const after = { stay: 'Stay on the app', downloads: 'Open Downloads' }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-10 py-4">
      <div className="mx-auto max-w-3xl space-y-2">
        {row('size', 'Size', tv.size ? `${tv.size}%` : 'Automatic', () => setTv({ size: next(tvSizes, tv.size) }))}
        {row('sounds', 'Sounds', onOff(prefs.sounds), () => setWindow({ sounds: !prefs.sounds }))}
        {row('motion', 'Reduce motion', onOff(tv.reduceMotion), () => setTv({ reduceMotion: !tv.reduceMotion }))}
        {row('start', 'Start in TV mode', start[tv.start], () => setTv({ start: next(['auto', 'always', 'never'], tv.start) }))}
        {row('after', 'After Get', after[tv.afterGet], () => setTv({ afterGet: next(['stay', 'downloads'], tv.afterGet) }))}
        {row('other', 'Apps without a console', tv.other ? 'Own tab' : 'Only under All', () => setTv({ other: !tv.other }))}
        {row('swap', 'Swap A and B', onOff(prefs.swapAB), () => setWindow({ swapAB: !prefs.swapAB }))}

        {ordered.length > 0 && <h2 className="pt-4 text-lg font-bold">Console tabs</h2>}
        {ordered.map((c, i) => (
          <div key={c.id} className="flex gap-2">
            {row(`tab-${c.id}`, c.name, tv.tabs.off.includes(c.id) ? 'Hidden' : 'Shown', () => setTv({ tabs: { ...tv.tabs, off: tv.tabs.off.includes(c.id) ? tv.tabs.off.filter(x => x !== c.id) : [...tv.tabs.off, c.id] } }))}
            <button data-focus-id={`up-${c.id}`} aria-label={`Move ${c.name} earlier`} disabled={!i} className="shrink-0 rounded-lg bg-white/5 px-5 text-base disabled:opacity-30"
              onClick={() => { const order = ordered.map(x => x.id); [order[i - 1], order[i]] = [order[i], order[i - 1]]; setTv({ tabs: { ...tv.tabs, order } }) }}>Earlier</button>
          </div>
        ))}

        <h2 className="pt-4 text-lg font-bold">Leave</h2>
        {row('leave', 'Leave TV mode', '', () => leaveTv())}
        {row('games', 'Back to Games', '', () => leaveTv('/'))}
        {row('all', 'All settings', 'Leaves TV mode', () => leaveTv('/recomps/settings'))}
      </div>
    </div>
  )
}
