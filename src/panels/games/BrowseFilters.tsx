import { Button, Chip, Choice, Field } from '../../ui'
import type { useAllGames } from '../../core/useAllGames'

export function BrowseFilters({ all }: { all: ReturnType<typeof useAllGames> }) {
  const { filter, setFilter, site, setSite, status, features: feat, want, toggleWant, clearWant } = all
  return (
    <div className="p-browse-filters flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Field icon="filter" value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filter games…" aria-label="Filter games" />
        <Choice label="Site" value={site} set={setSite} options={[['', 'All sites'], ...status.map(s => [s.site, `${s.site} (${s.count})`] as [string, string])]} />
      </div>
      {feat && (
        <div className="flex flex-wrap items-center gap-2">
          <span>Only show:</span>
          {feat.features.map(f => (
            <Chip key={f.key} on={want.includes(f.key)} onClick={() => toggleWant(f.key)}>
              {want.includes(f.key) && '✓ '}{f.label}{!feat.ready.includes(f.key) && ' (loading…)'}
            </Chip>
          ))}
          {want.length > 0 && <Button kind="quiet" size="small" onClick={clearWant}>Clear</Button>}
          {feat.ready.length < feat.features.length && <span>Getting feature lists from Steam. The first time takes up to half an hour.</span>}
        </div>
      )}
    </div>
  )
}
