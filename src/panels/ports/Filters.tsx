import { useEffect, useState, type ReactNode } from 'react'
import { recomps } from '../../recomps/api'
import { osName, typeName, words } from '../../recomps/format'
import { verdictOf } from '../../recomps/match'
import { allTags, Toggle } from './menus'
import type { Entry, Facets, LibraryFilter, Os } from '../../recomps/types'

let known: Facets['consoles'] = []
let asking: Promise<Facets['consoles']> | undefined
export function useConsoleName() {
  const [list, setList] = useState(known)
  useEffect(() => {
    if (known.length) return
    asking ??= recomps.facets().then(f => (known = f.data.consoles), () => { asking = undefined; return [] })
    asking.then(setList)
  }, [])
  return (id: string) => list.find(c => c.id === id)?.name ?? id.toUpperCase()
}

const verdictName: Record<string, string> = { runs: 'Runs well', minor: 'Has problems', broken: 'Not working', unrated: 'No reports' }
type ListKey = 'consoles' | 'types' | 'genres' | 'formats' | 'verdicts' | 'platforms' | 'tags'

export const filterCount = (f: LibraryFilter) => Object.values(f).filter(v => (Array.isArray(v) ? v.length : v !== undefined && v !== '')).length

// The choices offered are the ones your library actually has (plus anything already chosen).
export function FilterFields({ value, library, onChange }: { value: LibraryFilter; library: Entry[]; onChange: (f: LibraryFilter) => void }) {
  const consoleName = useConsoleName()
  const group = (key: ListKey, label: string, of: (e: Entry) => (string | undefined)[], name: (v: string) => string) => {
    const chosen = value[key] ?? []
    const values = [...new Set([...chosen, ...library.flatMap(of).filter((v): v is string => !!v)])].sort((a, b) => name(a).localeCompare(name(b)))
    return values.length > 0 && (
      <Row label={label}>
        {values.map(v => <Toggle key={v} on={chosen.includes(v)} onClick={() => onChange({ ...value, [key]: chosen.includes(v) ? chosen.filter(x => x !== v) : [...chosen, v] })}>{name(v)}</Toggle>)}
      </Row>
    )
  }
  return (
    <div className="p-filters space-y-2">
      {group('consoles', 'Console', e => e.app?.consoles ?? [], consoleName)}
      {group('types', 'Type', e => [e.app?.projectType], v => typeName[v] ?? words(v))}
      {group('genres', 'Genre', e => e.app?.genres ?? [], words)}
      {group('formats', 'Format', e => e.app?.releaseFormats ?? [], v => v)}
      {group('verdicts', 'Players say', e => verdictOf(e.app).slice(0, 1), v => verdictName[v] ?? v)}
      {group('platforms', 'Platform', e => e.app?.supportedOS ?? [], v => osName[v as Os] ?? v)}
      {group('tags', 'Your tags', e => allTags([e]), v => v)}
      <Row label="Show">
        <span className="ui-choice"><select aria-label="Installed" value={value.installed === undefined ? '' : String(value.installed)}
          onChange={e => onChange({ ...value, installed: e.target.value ? e.target.value === 'true' : undefined })}>
          <option value="">Installed or not</option><option value="true">Installed</option><option value="false">Not installed</option>
        </select></span>
        <span className="ui-choice"><select aria-label="Where from" value={value.managed ?? ''} onChange={e => onChange({ ...value, managed: (e.target.value || undefined) as LibraryFilter['managed'] })}>
          <option value="">From anywhere</option><option value="catalog">From the catalog</option><option value="user">Added by me</option>
        </select></span>
      </Row>
    </div>
  )
}
const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="flex items-start gap-3"><span className="w-24 shrink-0 pt-1 text-xs ui-row-note">{label}</span><div className="flex flex-1 flex-wrap gap-1.5">{children}</div></div>
)
