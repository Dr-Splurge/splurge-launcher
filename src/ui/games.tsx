import { memo, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { reportTiers } from '../recomps/discover'
import { verdict } from '../recomps/format'
import type { CatalogApp } from '../recomps/types'
import { Button } from './controls'
import { Spinner } from './feedback'
import { Glyph } from './misc'
import { Icon } from './icon'

type CoverProps = { title: string; src?: string | null; sources?: (string | null | undefined)[]; shape?: 'box' | 'wide' | 'icon'; onError?: () => void; className?: string }

// Tries each picture in turn, then draws the name.
export function Cover({ title, src, sources = [src], shape = 'box', onError, className = '' }: CoverProps) {
  const list = sources.filter((s): s is string => !!s && /^(https?:|data:image\/)/.test(s))
  const [bad, setBad] = useState(0)
  useEffect(() => setBad(0), [list.join()])
  return (
    <span data-shape={shape} className={`ui-cover ${className}`}>
      {list[bad]
        ? <img key={list[bad]} src={list[bad]} alt={title} loading="lazy" onError={() => { setBad(bad + 1); onError?.() }} />
        : <span className="ui-cover-name" title={title}><span>{title}</span></span>}
    </span>
  )
}

type TileProps = {
  title: string; cover: string | ReactElement | null; sub?: ReactNode; fav?: boolean; onFav?: () => void
  onOpen: () => void; onSelect?: () => void; size?: 's' | 'm' | 'l'; disabled?: boolean; busy?: boolean; selected?: boolean; className?: string; 'data-state'?: string
}
export function CoverTile({ title, cover, sub, fav, onFav, onOpen, onSelect, size = 'm', disabled, busy, selected, className = '', ...rest }: TileProps) {
  return (
    <button type="button" {...rest} title={title} disabled={disabled} aria-busy={busy || undefined} aria-current={selected || undefined}
      data-size={size} className={`ui-tile ${className}`}
      onClick={busy ? undefined : onOpen} onFocus={onSelect} onMouseEnter={onSelect}
      onKeyDown={e => { if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.altKey && !e.metaKey && !e.repeat) onFav?.() }}>
      <span className="ui-tile-art">
        {cover && typeof cover !== 'string' ? cover : <Cover title={title} src={cover} />}
        {busy && <span className="ui-tile-busy"><Spinner /></span>}
        {onFav && (
          <span data-fav data-on={fav || undefined} className="ui-tile-fav" onClick={e => { e.stopPropagation(); onFav() }}
            title={fav ? 'Remove from favorites (X or F)' : 'Add to favorites (X or F)'}>
            <Icon name={fav ? 'heartFilled' : 'heart'} />
          </span>
        )}
        {onFav && <span className="ui-tile-glyph"><Glyph k="X" /></span>}
      </span>
      <span className="ui-tile-title">{title}</span>
      {sub && <span className="ui-tile-sub">{sub}</span>}
    </button>
  )
}

const names = { runs: 'running well', minor: 'with minor problems', major: 'with major problems', broken: 'not working' } as const
const tiers = Object.keys(names) as (keyof typeof names)[]
const tones: Record<string, string> = { 'Runs well': 'good', 'Has problems': 'warn', 'Not working': 'bad' }
type Reported = Pick<CatalogApp, 'reviewCount' | 'reportIssues' | 'reportMinor' | 'reportBroken'>

export function RatingBar({ app, className = '' }: { app: Reported; className?: string }) {
  const counts = reportTiers(app)
  return (
    <span aria-hidden="true" className={`ui-rating-bar ${className}`}>
      {counts.total > 0 && tiers.map(t => counts[t] > 0 && <span key={t} data-tier={t} style={{ flexGrow: counts[t] }} />)}
    </span>
  )
}

type RatingProps = { app: Reported; variant?: 'card' | 'line' | 'tv' | 'full'; onOpen?: () => void; className?: string; disabled?: boolean; busy?: boolean; 'data-state'?: string }

// What players say: the word, how many said so, and how their reports split. Never colour alone.
export const Rating = memo(function Rating({ app, variant = 'card', onOpen, className = '', disabled, busy, ...rest }: RatingProps) {
  const counts = reportTiers(app), v = verdict(app as CatalogApp)
  const split = tiers.filter(t => counts[t]).map(t => `${counts[t]} ${names[t]}`).join(', ')
  const all = [v.label, v.players, split].filter(Boolean).join(', ')
  const Tag = onOpen ? 'button' : 'span'
  return (
    <Tag {...rest} {...(onOpen && { type: 'button' as const, onClick: busy ? undefined : onOpen, disabled })}
      role={onOpen ? undefined : 'group'} aria-label={`Player reports: ${all}`} aria-busy={busy || undefined}
      title={split ? `Player reports: ${split}` : undefined} data-variant={variant} data-tone={tones[v.label] ?? 'none'} className={`ui-rating ${className}`}>
      <span className="ui-rating-word">{v.label}</span>
      {v.players && <span className="ui-rating-players">{v.players}</span>}
      <RatingBar app={app} />
      {variant === 'full' && counts.total > 0 && (
        <span className="ui-rating-split">
          {tiers.map(t => <span key={t} data-tier={t}><i />{counts[t]} {names[t]}</span>)}
        </span>
      )}
    </Tag>
  )
})

// A titled row that scrolls sideways. The arrows are for the mouse; the pad scrolls by moving along the row.
export function Shelf({ title, onSeeAll, children }: { title: string; onSeeAll?: () => void; children: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const scroll = (dir: number) => row.current?.scrollBy({ left: dir * row.current.clientWidth * 0.8, behavior: 'smooth' })
  return (
    <section className="ui-shelf">
      <div className="ui-section-head">
        <h2>{title}</h2>
        {onSeeAll && <Button kind="quiet" size="small" onClick={onSeeAll}>See all</Button>}
      </div>
      <div className="ui-shelf-frame">
        <button type="button" tabIndex={-1} aria-label="Scroll left" className="ui-shelf-arrow" data-dir="left" onClick={() => scroll(-1)}><Icon name="chevronLeft" /></button>
        <div ref={row} data-row className="ui-shelf-row shelf">{children}</div>
        <button type="button" tabIndex={-1} aria-label="Scroll right" className="ui-shelf-arrow" data-dir="right" onClick={() => scroll(1)}><Icon name="chevronRight" /></button>
      </div>
    </section>
  )
}
