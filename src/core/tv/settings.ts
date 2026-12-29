// TV mode's settings rows. Each has its value and how to step to the next one.
import { useConsoleName } from '../../recomps/components/Filters'
import { setWindow, useStore } from '../../recomps/store'
import { leaveTv, setTv } from '../../recomps/tv/entry'
import { consoleTabs, tvDefaults, tvSizes } from '../../recomps/tv/logic'

export function useTvSettings() {
  const prefs = useStore(s => s.window)
  const library = useStore(s => s.library)
  const tv = { ...tvDefaults, ...prefs.tv }
  const name = useConsoleName()
  const present = [...new Set(library.filter(e => !e.hidden).flatMap(e => e.app?.consoles ?? []))].map(id => ({ id, name: name(id) }))
  const ordered = consoleTabs(present, { order: tv.tabs.order, off: [] })

  const next = <T,>(list: T[], now: T) => list[(list.indexOf(now) + 1) % list.length]
  const row = (id: string, label: string, value: string, onClick: () => void) => ({ id, label, value, next: onClick })
  const onOff = (on: boolean) => (on ? 'On' : 'Off')
  const start = { auto: "In Steam's Game Mode", always: 'Always', never: 'Never' }
  const after = { stay: 'Stay on the app', downloads: 'Open Downloads' }

  const rows = [
    row('size', 'Size', tv.size ? `${tv.size}%` : 'Automatic', () => setTv({ size: next(tvSizes, tv.size) })),
    row('sounds', 'Sounds', onOff(prefs.sounds), () => setWindow({ sounds: !prefs.sounds })),
    row('motion', 'Reduce motion', onOff(tv.reduceMotion), () => setTv({ reduceMotion: !tv.reduceMotion })),
    row('start', 'Start in TV mode', start[tv.start], () => setTv({ start: next(['auto', 'always', 'never'], tv.start) })),
    row('after', 'After Get', after[tv.afterGet], () => setTv({ afterGet: next(['stay', 'downloads'], tv.afterGet) })),
    row('other', 'Apps without a console', tv.other ? 'Own tab' : 'Only under All', () => setTv({ other: !tv.other })),
    row('swap', 'Swap A and B', onOff(prefs.swapAB), () => setWindow({ swapAB: !prefs.swapAB })),
  ]
  const tabs = ordered.map((c, i) => ({
    ...c,
    toggle: () => setTv({ tabs: { ...tv.tabs, off: tv.tabs.off.includes(c.id) ? tv.tabs.off.filter(x => x !== c.id) : [...tv.tabs.off, c.id] } }),
    earlier: () => { const order = ordered.map(x => x.id); [order[i - 1], order[i]] = [order[i], order[i - 1]]; setTv({ tabs: { ...tv.tabs, order } }) },
  }))
  const leave = [
    row('leave', 'Leave TV mode', '', () => leaveTv()),
    row('games', 'Back to Games', '', () => leaveTv('/')),
    row('all', 'All settings', 'Leaves TV mode', () => leaveTv('/recomps/settings')),
  ]
  return { tv, rows, tabs, leave }
}
