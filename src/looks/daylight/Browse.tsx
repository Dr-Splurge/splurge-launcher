import { useState, type ReactNode } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { useAllGames } from '../../core/useAllGames'
import { useCategories } from '../../core/useCategories'
import { useHome } from '../../core/useHome'
import { useSearch } from '../../core/useSearch'
import { useTrending } from '../../core/useTrending'
import { useRemembered } from '../../hooks/usePageMemory'
import { SiteStatus } from '../../panels/games'
import type { UnifiedGame } from '../../types'
import { Button, Choice, Empty, Failed, Field, Shelf, Skeleton } from '../../ui'
import { Head, RowButton, Sect, Thumb } from './common'

type Cats = ReturnType<typeof useCategories>
type Actions = { cover: (g: UnifiedGame) => string | null; open: (g: UnifiedGame) => void; isFav: (t: string) => boolean; toggleFav: (g: UnifiedGame) => void }

export function Browse() {
  const { pathname } = useLocation()
  const cats = useCategories()
  if (pathname === '/search') return <Search />
  return pathname === '/all' ? <All cats={cats} /> : <Popular cats={cats} />
}

function Results({ games, a, rank }: { games: UnifiedGame[]; a: Actions; rank?: boolean }) {
  return (
    <div className="dl-results grid">
      {games.map((g, i) => {
        const sites = [...new Set(g.sources.map(s => s.site))].join(', ')
        return (
          <RowButton key={g.id} className="dl-result" title={g.title} fav={a.isFav(g.title)} onFav={() => a.toggleFav(g)} onClick={() => a.open(g)}>
            <Thumb title={g.title} url={a.cover(g)} />
            <span className="dl-what"><b>{g.title}</b>
              <span>{rank && `#${i + 1} · `}{sites}</span>
              <span>{[g.genres?.slice(0, 3).join(', '), g.size].filter(Boolean).join(' · ')}</span></span>
          </RowButton>
        )
      })}
    </div>
  )
}

function SearchBox({ value, set, run, busy }: { value: string; set: (v: string) => void; run: () => void; busy?: boolean }) {
  return (
    <form className="dl-search" onSubmit={e => { e.preventDefault(); run() }}>
      <Field icon="search" value={value} onChange={e => set(e.target.value)} placeholder="Search every site…" aria-label="Search every site"
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); run() } }} />
      {/* The search page only: under the box, where arrows and the d-pad reach it. */}
      {busy !== undefined && <Button type="submit" busy={busy}>{busy ? 'Searching…' : 'Search'}</Button>}
    </form>
  )
}

// The box on the two list pages: Enter goes to the search page, which runs it.
function JumpSearch() {
  const navigate = useNavigate()
  const [q, setQ] = useRemembered('jump', '')
  return <SearchBox value={q} set={setQ} run={() => q.trim() && navigate(`/search?q=${encodeURIComponent(q.trim())}`)} />
}

function Sentence({ cats, genre, site, sites, sort, setSite, children }: { cats: Cats; genre: string; site: string; sites: [string, string][]; sort: 'popular' | 'all'; setSite: (s: string) => void; children?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <div className="dl-sentence">
      <Choice label="Showing" value={genre} set={k => k ? cats.open(k) : navigate('/all')}
        options={[['', 'all genres'], ...(cats.cats || []).map(c => [c.key, `${c.label} (${c.count})`] as [string, string])]} />
      <Choice label="from" value={site} set={setSite} options={[['', 'all sites'], ...sites]} />
      {children}
      <Choice label="sorted by" value={sort} set={v => navigate(v === 'popular' ? '/trending' : '/all')} options={[['popular', 'popularity on Steam'], ['all', 'a mix of sites']]} />
      {!cats.cats && <p role="status">Getting the category lists… this takes a few minutes the first time.</p>}
    </div>
  )
}

// The store's pick and what is new, above the ranked list. Focus or hover picks the game shown.
function Front({ home }: { home: ReturnType<typeof useHome> }) {
  const navigate = useNavigate()
  const { hero } = home
  const cards = (games: UnifiedGame[]) => games.map(g => (
    <button key={g.id} type="button" className="dl-card" title={g.title} onClick={() => home.open(g)} onFocus={() => home.select(g)} onMouseEnter={() => home.select(g)}>
      <Thumb title={g.title} url={home.cover(g)} /><span>{g.title}</span>
    </button>
  ))
  if (home.empty) return <Skeleton shape="cover" count={6} />
  return (
    <>
      {hero && (
        <section className="dl-feature" aria-label="Featured game">
          <Thumb key={hero.id} title={hero.title} url={home.cover(hero)} />
          <div>
            <p>{home.featured ? 'Selected' : 'Featured'}</p>
            <h2 title={hero.title}>{hero.title}</h2>
            <p>Available from {hero.sources.map(s => s.site).join(', ')}</p>
            <Button kind="main" onClick={() => home.open(hero)}>View Game</Button>
          </div>
        </section>
      )}
      {home.newGames.length > 0 && <Shelf title="New releases" onSeeAll={() => navigate('/all')}>{cards(home.newGames)}</Shelf>}
      {home.shelves.map(s => <Shelf key={s.key} title={`${s.title} on ${s.site}`} onSeeAll={() => navigate(`/all?site=${encodeURIComponent(s.site)}`)}>{cards(s.games)}</Shelf>)}
    </>
  )
}

function Popular({ cats }: { cats: Cats }) {
  const navigate = useNavigate()
  const t = useTrending()
  const home = useHome()
  // A retry reloads `home` only, so its list stands in when ours came back empty.
  const games = t.games && (t.games.length ? t.games : home.trending)
  const sites = [...new Set((games || []).flatMap(g => g.sources.map(s => s.site)))].sort()
  return (
    <div className="dl-page">
      <Head title="Browse" note="Steam's current best sellers that are on your sites, best-selling first."><JumpSearch /></Head>
      <Sentence cats={cats} genre="" site="" sites={sites.map(s => [s, s])} sort="popular" setSite={s => navigate(s ? `/all?site=${encodeURIComponent(s)}` : '/all')} />
      {home.empty && !home.loading ? <Failed message="Couldn't load any games. Check your internet connection and try again." retry={home.reload} /> : <>
        <Front home={home} />
        {!games ? <Skeleton shape="row" count={6} />
          : !games.length ? <Failed message="Couldn't reach Steam's best-seller list right now." />
            : <><Sect title="Best sellers" /><Results games={games} a={t} rank /></>}
      </>}
    </div>
  )
}

function All({ cats }: { cats: Cats }) {
  const [sites, setSites] = useState<boolean | null>(null)
  const all = useAllGames()
  // Open by itself while a site has nothing, so Collect and the errors are in sight.
  const sitesShown = sites ?? (!all.total || all.status.some(s => !s.count || s.error))
  const { features: feat, want, toggleWant, genre, crawling } = all
  const navigate = useNavigate()
  const count = genre || all.shown.length !== all.total ? `${all.shown.length} games` : `${all.total} games from every site`
  return (
    <div className="dl-page">
      <Head title={genre ? `${all.genreLabel || 'Category'} games` : 'All Games'}
        note={<>{count}{genre && <> · <Button kind="quiet" size="small" onClick={() => navigate('/categories')}>Other categories</Button></>}
          {crawling.length > 0 && ` · still collecting from ${crawling.map(s => s.site).join(', ')}…`}</>}><JumpSearch /></Head>
      <Sentence cats={cats} genre={genre} site={all.site} sites={all.status.map(s => [s.site, `${s.site} (${s.count})`])} sort="all" setSite={all.setSite}>
        {feat && <Choice label="with" value="" set={k => k && toggleWant(k)}
          options={[['', want.length ? 'and also…' : 'any features'], ...feat.features.filter(f => !want.includes(f.key)).map(f => [f.key, f.label + (feat.ready.includes(f.key) ? '' : ' (loading…)')] as [string, string])]} />}
      </Sentence>
      <div className="dl-filters">
        <Field icon="filter" value={all.filter} onChange={e => all.setFilter(e.target.value)} placeholder="Filter games…" aria-label="Filter games" />
        {want.map(k => <Button key={k} size="small" icon="close" onClick={() => toggleWant(k)}>{feat?.features.find(f => f.key === k)?.label || k}</Button>)}
        {want.length > 0 && <Button kind="quiet" size="small" onClick={all.clearWant}>Clear</Button>}
      </div>
      {feat && feat.ready.length < feat.features.length && <p className="dl-note">Getting feature lists from Steam. The first time takes up to half an hour.</p>}
      {/* Not <details>: the controller can't land on a summary. */}
      <div className="dl-sites">
        <Button aria-expanded={sitesShown} onClick={() => setSites(!sitesShown)}>Game sites</Button>
        {sitesShown && <SiteStatus all={all} />}
      </div>
      {!all.shown.length
        ? <Empty title={all.loaded ? 'No games match that filter.' : 'Collecting games from the sites… this fills in over the next few minutes.'} />
        : <Results games={all.visible} a={all} />}
      {all.hasMore && <div ref={all.moreRef} className="dl-more" />}
    </div>
  )
}

function Search() {
  const s = useSearch()
  return (
    <div className="dl-page">
      <Head title="Search" note={s.searched && !s.loading && !s.failed && s.games.length ? `${s.games.length} games found` : 'Every site at once.'}>
        <SearchBox value={s.query} set={s.setQuery} run={() => s.run()} busy={s.loading} />
      </Head>
      {!s.searched && !s.loading && <p className="dl-note">With a controller, select the box and press A to type.</p>}
      {s.loading ? <><p role="status" className="dl-note">Searching every site…</p><Skeleton shape="row" count={6} /></>
        : s.failed ? <Failed message="Search failed, try again." retry={() => s.run()} />
          : s.searched && !s.games.length ? <Empty title={`No results found for "${s.query}"`} />
            : <Results games={s.games} a={s} />}
    </div>
  )
}
