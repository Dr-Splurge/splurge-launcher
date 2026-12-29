import { useEffect } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Button, Empty, Failed, Icon, Shelf } from '../../ui'
import { useSearch } from '../../core/useSearch'
import { useAllGames } from '../../core/useAllGames'
import { useTrending } from '../../core/useTrending'
import { useCategories } from '../../core/useCategories'
import { useHome } from '../../core/useHome'
import { BrowseFilters, SiteStatus } from '../../panels/games'
import type { UnifiedGame } from '../../types'
import { Art, Fan, GameCard, Loading, Popup, useFlag } from './common'

type CardsFrom = { cover: (g: UnifiedGame) => string | null; isFav: (t: string) => boolean; open: (g: UnifiedGame) => void; toggleFav: (g: UnifiedGame) => void }
const sites = (g: UnifiedGame) => g.sources.length > 1 ? `${g.sources.length} sources` : g.sources[0]?.site ?? ''

const cards = (games: UnifiedGame[], from: CardsFrom, sub: (g: UnifiedGame, i: number) => string = sites, select?: (g: UnifiedGame) => void) => games.map((g, i) => (
  <GameCard key={g.id} title={g.title} cover={from.cover(g)} sub={sub(g, i)} fav={from.isFav(g.title)} onFav={() => from.toggleFav(g)} onOpen={() => from.open(g)} onSelect={select && (() => select(g))} />
))
const rank = (g: UnifiedGame, i: number) => `#${i + 1} · ${sites(g)}`

function SearchBox({ value, onChange, onEnter, label, focus }: { value: string; onChange: (v: string) => void; onEnter?: () => void; label: string; focus?: boolean }) {
  return (
    <label className="ht-search">
      <Icon name="search" />
      <input type="search" value={value} placeholder={label} aria-label={label} data-autofocus={focus || undefined}
        onChange={e => onChange(e.target.value)} onKeyDown={e => e.key === 'Enter' && onEnter?.()} />
    </label>
  )
}

// On the front, `top` keeps to the biggest few so the games stay in reach.
function Categories({ cats, open, fan, top }: ReturnType<typeof useCategories> & { fan?: { title: string; cover: string | null }[]; top?: boolean }) {
  if (!cats) return <Loading n={8} />
  if (!cats.length) return <p>Getting the category lists… this takes a few minutes the first time.</p>
  return (
    <div className="ht-cats" role="group" aria-label="Categories" data-top={top || undefined}>
      {(top ? cats.slice(0, 18) : cats).map((c, i) => (
        <button key={c.key} type="button" onClick={() => open(c.key)} data-big={i < 2 || undefined}>
          {i < 2 && fan && <Fan games={fan.slice(i * 3, i * 3 + 3)} />}
          <span><strong>{c.label}</strong> <span>{c.count.toLocaleString()}</span></span>
        </button>
      ))}
    </div>
  )
}

// The front of Browse, and search across every site.
function Front() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const search = useSearch()
  const home = useHome()
  const trending = useTrending()
  const categories = useCategories()
  const { query, setQuery, run, games, searched, loading, failed } = search
  const popular = trending.games ?? []
  const { hero, select } = home
  // Clearing the box brings the front of Browse back.
  const results = searched && query.trim() !== ''

  return (
    <div className="ht-screen ht-browse">
      <div className="ht-head">
        <SearchBox label="Search every site" value={query} onChange={setQuery} onEnter={() => run()} focus={pathname === '/search'} />
        <Button kind="main" busy={loading} onClick={() => run()}>{loading ? 'Searching…' : 'Search'}</Button>
        <Button icon="filter" onClick={() => navigate('/all', { state: { filters: true } })}>Filters</Button>
        <Button kind="quiet" onClick={() => navigate('/all')}>All games</Button>
        <Button kind="quiet" onClick={() => navigate('/categories')}>All categories</Button>
      </div>

      {!searched && <p className="ht-note">With a controller, select the box and press A to type.</p>}

      {loading ? <><p role="status">Searching every site…</p><Loading /></>
        : results ? (games.length ? <>
          <h2>{games.length.toLocaleString()} {games.length === 1 ? 'game' : 'games'} found</h2>
          <div className="ht-grid grid">{cards(games, search)}</div>
        </> : failed
          ? <Failed message="Search failed, try again." retry={() => run()} />
          : <Empty title="Nothing matches"><p>No results found for "{query}"</p></Empty>)
        : <>
          <Categories {...categories} top fan={popular.slice(0, 6).map(g => ({ title: g.title, cover: trending.cover(g) }))} />
          {hero && (
            <section className="ht-feature" aria-label="Featured game">
              <Art key={hero.id} title={hero.title} cover={home.cover(hero)} shape="box" />
              <div>
                <p>{home.featured ? 'Selected' : 'Featured'}</p>
                <h2 title={hero.title}>{hero.title}</h2>
                <p>Available from {hero.sources.map(s => s.site).join(', ')}</p>
                <Button kind="main" onClick={() => home.open(hero)}>View Game</Button>
              </div>
            </section>
          )}
          <div className="ht-head"><h2 className="ht-grow">Popular right now</h2><Button size="small" kind="quiet" onClick={() => navigate('/trending')}>See all</Button></div>
          {!trending.games ? <Loading n={8} />
            : popular.length ? <div className="ht-grid grid">{cards(popular.slice(0, 16), trending, rank, select)}</div>
            : <p>Couldn't reach Steam's best-seller list right now.</p>}
          {home.empty && !home.loading
            ? <Failed message="Couldn't load any games. Check your internet connection and try again." retry={home.reload} />
            : home.empty ? <><p role="status">Loading games from all sites…</p><Loading n={8} /></> : <>
              {home.newGames.length > 0 && <Shelf title="New Releases" onSeeAll={() => navigate('/all')}>{cards(home.newGames, home, sites, select)}</Shelf>}
              {home.shelves.map(s => <Shelf key={s.key} title={`${s.title} on ${s.site}`} onSeeAll={() => navigate(`/all?site=${encodeURIComponent(s.site)}`)}>{cards(s.games, home, sites, select)}</Shelf>)}
            </>}
        </>}
    </div>
  )
}

function All() {
  const navigate = useNavigate()
  const location = useLocation()
  const all = useAllGames()
  const [filtering, openFilters, closeFilters] = useFlag()
  useEffect(() => { if ((location.state as { filters?: boolean } | null)?.filters) openFilters() }, [])
  const { visible, shown, total, loaded, hasMore, moreRef, filter, setFilter, site, want, genre, genreLabel, crawling } = all
  const n = want.length + (site ? 1 : 0)

  return (
    <div className="ht-screen ht-browse">
      <div className="ht-head">
        <SearchBox label="Filter all games" value={filter} onChange={setFilter} />
      </div>
      <div className="ht-head">
        <h1>{genre ? `${genreLabel || 'Category'} games` : 'All games'}</h1>
        {genre && <Button size="small" kind="quiet" icon="close" onClick={() => navigate('/categories')}>All categories</Button>}
        <span>{(genre ? shown.length : total).toLocaleString()} {genre || filter || n ? 'games' : 'games from every site'}
          {crawling.length > 0 && `, still collecting from ${crawling.map(s => s.site).join(', ')}…`}</span>
        <span className="ht-grow" />
        <Button icon="filter" onClick={openFilters}>Filters{n > 0 && ` (${n})`}</Button>
        <Button kind="quiet" onClick={() => navigate('/browse')}>Search every site</Button>
      </div>
      <SiteStatus all={all} />
      {shown.length ? <div className="ht-grid grid">{cards(visible, all)}</div>
        : loaded ? <Empty title="Nothing matches"><p>No games match that filter.</p></Empty>
        : <><p role="status">Collecting games from the sites… this fills in over the next few minutes.</p><Loading /></>}
      {hasMore && <div ref={moreRef} className="ht-more" />}
      {filtering && <Popup label="Filters" onClose={closeFilters}><h2>Show only</h2><BrowseFilters all={all} /></Popup>}
    </div>
  )
}

function Trending() {
  const navigate = useNavigate()
  const trending = useTrending()
  return (
    <div className="ht-screen ht-browse">
      <div className="ht-head"><h1>Trending</h1><Button size="small" kind="quiet" icon="close" onClick={() => navigate('/browse')}>Back to Browse</Button></div>
      <p>Steam's current best sellers that are on your sites, best-selling first.</p>
      {!trending.games ? <Loading />
        : !trending.games.length ? <Empty title="No list"><p>Couldn't reach Steam's best-seller list right now.</p></Empty>
        : <div className="ht-grid grid">{cards(trending.games, trending, rank)}</div>}
    </div>
  )
}

function CategoryList() {
  const navigate = useNavigate()
  const categories = useCategories()
  return (
    <div className="ht-screen ht-browse">
      <div className="ht-head"><h1>Browse by category</h1><Button size="small" kind="quiet" icon="close" onClick={() => navigate('/browse')}>Back to Browse</Button></div>
      <Categories {...categories} />
    </div>
  )
}

export function Browse() {
  const { pathname } = useLocation()
  if (pathname === '/all') return <All />
  if (pathname === '/trending') return <Trending />
  if (pathname === '/categories' || pathname.startsWith('/category/')) return <CategoryList />
  return <Front />
}
