import { Badge, Button, Choice, Field, Row } from '../../ui'
import type { useMods } from '../../core/useMods'
import type { ModSort } from '../../types'

const SORTS: [ModSort, string][] = [['downloads', 'Most downloaded'], ['rated', 'Top rated'], ['trending', 'Trending'], ['newest', 'Newest'], ['updated', 'Recently updated']]
const fmt = (n: number) => n >= 1e6 ? `${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `${(n / 1e3).toFixed(1)}K` : String(n)

export function ModSearch({ mods, title, gameId }: { mods: ReturnType<typeof useMods>; title: string; gameId: string | null }) {
  const { has, busy, find } = mods
  const { query, setQuery, sort, category, cats, results, more, loading, communities, community } = find
  return (
    <div className="p-mod-search flex flex-col gap-3">
      <div className="flex gap-3">
        <Field icon="search" className="flex-1" value={query} onChange={e => setQuery(e.target.value)} onKeyDown={e => e.key === 'Enter' && find.run()}
          placeholder={`Search mods for ${title}…`} aria-label={`Search mods for ${title}`} />
        <Button kind="main" busy={loading} onClick={find.run}>{loading ? 'Searching…' : 'Search'}</Button>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Choice label="Sort" value={sort} set={find.setSort} options={SORTS} />
        {cats.length > 0 && <Choice label="Category" value={category} set={find.setCategory} options={[['', 'All categories'], ...cats.map(c => [c, c] as [string, string])]} />}
        {sort === 'trending' && <span>Thunderstore has no trending list, so it shows top rated.</span>}
      </div>

      {communities.length > 0 && (
        <Choice label="Thunderstore game" value={community || ''} set={find.pick}
          options={[...(community ? [] : [['', 'Not matched — pick the game'] as [string, string]]), ...communities.map(c => [c.identifier, c.name] as [string, string])]} />
      )}

      {!gameId && <p>Download the game first to install mods.</p>}
      {results?.length === 0 && !loading && <p>No mods found. This game may not be on Thunderstore (or Nexus Mods, if you've added your key in Settings).</p>}

      <div className="p-mod-results">
        {results?.map(m => (
          <Row key={m.id} className="p-mod-result"
            lead={m.thumbnail
              ? <img src={m.thumbnail} alt="" loading="lazy" className="w-16 h-16 object-cover shrink-0" />
              : <span className="w-16 h-16 shrink-0" />}
            title={<>{m.name} <Badge tone="info">{m.source === 'thunderstore' ? 'Thunderstore' : 'Nexus'}</Badge></>}
            note={`by ${m.author}${m.categories.length > 0 ? ` · ${m.categories.slice(0, 3).join(', ')}` : ''}`}
            below={<>
              <p className="line-clamp-2">{m.description}</p>
              <p>{fmt(m.downloads)} downloads{m.version && ` · v${m.version}`}</p>
            </>}>
            {has(m) ? <Badge tone="good">Installed</Badge>
              : m.installable && gameId
                ? <Button kind="main" size="small" disabled={busy} onClick={() => mods.install(m.id)}>{busy ? 'Working…' : 'Install'}</Button>
                : <Button size="small" onClick={() => mods.openPage(m.page_url)} title={m.source === 'nexus' ? 'Press "Mod Manager Download" there' : undefined}>Open page</Button>}
          </Row>
        ))}
      </div>
      {more && <Button className="self-start" busy={loading} onClick={() => find.loadMore()}>{loading ? 'Loading…' : 'Load more'}</Button>}
    </div>
  )
}
