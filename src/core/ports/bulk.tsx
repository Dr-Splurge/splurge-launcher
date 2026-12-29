// What can be done to the apps selected in the library.
import { recomps } from '../../recomps/api'
import { confirm, hide, run, showError } from '../../recomps/actions'
import { addToSteam, removeFromSteam } from '../../recomps/pc'
import { bytes, portName } from '../../recomps/format'
import { appPlaylists, editTags } from '../../recomps/components/menus'
import type { Entry } from '../../recomps/types'

async function uninstallMany(entries: Entry[]) {
  const installed = entries.filter(e => e.installed && !e.running)
  if (!installed.length) return showError('None of the selected apps can be uninstalled now.', 'Nothing to uninstall')
  try {
    const info = await Promise.all(installed.map(e => recomps.uninstallInfo(e.key)))
    const yes = await confirm(`Uninstall ${installed.length} app${installed.length > 1 ? 's' : ''}?`, <>
      <p>This removes {bytes(info.reduce((sum, i) => sum + i.bytes, 0))}. Save files are kept, and the apps stay in your library.</p>
      <ul className="max-h-60 space-y-1 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">
        {installed.map((e, n) => <li key={e.key} className="break-all"><b className="text-white">{portName(e)}</b> · {info[n].dir} · {info[n].saves.length} save files kept{e.mods?.length ? ' · mods kept' : ''}</li>)}
      </ul>
    </>, 'Uninstall', true)
    if (yes) for (const e of installed) await run(recomps.uninstall(e.key))
  } catch (e) { await showError(String(e)) }
}
async function removeMany(entries: Entry[]) {
  const gone = entries.filter(e => !e.installed)
  if (!gone.length) return showError('Installed apps have to be uninstalled first.', 'Nothing to remove')
  const skipped = entries.length - gone.length
  const yes = await confirm(`Remove ${gone.length} app${gone.length > 1 ? 's' : ''}?`, <>
    <p>They are taken off your library list. No files are deleted.{skipped > 0 && ` ${skipped} installed app${skipped > 1 ? 's are' : ' is'} left alone.`}</p>
    <ul className="max-h-60 overflow-y-auto rounded-lg bg-black/30 px-3 py-2 text-xs">{gone.map(e => <li key={e.key}>{portName(e)}</li>)}</ul>
  </>, 'Remove', true)
  if (yes) for (const e of gone) await run(recomps.remove(e.key))
}

export function bulkActions(selected: Entry[], view: string, setSelection: (s: Set<string>) => void) {
  return [['Playlists…', () => appPlaylists(selected)], ['Tags…', () => editTags(selected)],
    view === 'hidden' ? ['Unhide', () => selected.forEach(e => run(recomps.setMeta(e.key, { hidden: false })))] : ['Hide', () => { hide(selected); setSelection(new Set()) }],
    ['Add to Steam…', () => addToSteam(selected)], ...selected.some(e => e.inSteam) ? [['Remove from Steam', () => removeFromSteam(selected.filter(e => e.inSteam))]] : [],
    ['Uninstall…', () => uninstallMany(selected)], ['Remove…', () => removeMany(selected)]] as [string, () => void][]
}
