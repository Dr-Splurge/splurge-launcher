import { memo } from 'react'
import { reportTiers } from '../discover'
import { verdict } from '../format'
import type { CatalogApp } from '../types'

export const tierBars = { runs: 'bg-emerald-500', minor: 'bg-amber-400', major: 'bg-orange-500', broken: 'bg-red-500' }
export const tierNames = { runs: 'running well', minor: 'with minor problems', major: 'with major problems', broken: 'not working' }
type Tier = keyof typeof tierBars
const tiers = Object.keys(tierBars) as Tier[]

export function RatingBar({ app, className }: { app: CatalogApp; className?: string }) {
  const counts = reportTiers(app)
  return (
    <span className={`flex overflow-hidden rounded-full bg-white/10 ${className}`}>
      {counts.total > 0 && tiers.map(t => <span key={t} className={tierBars[t]} style={{ width: `${(counts[t] / counts.total) * 100}%` }} />)}
    </span>
  )
}

// What players say, short enough for a card: the verdict, how many said so, and how their reports split.
export const Rating = memo(function Rating({ app, className = '' }: { app: CatalogApp; className?: string }) {
  const counts = reportTiers(app), v = verdict(app)
  const split = tiers.filter(t => counts[t]).map(t => `${counts[t]} ${tierNames[t]}`).join(', ')
  return (
    <span className={`block ${className}`} title={split ? `Player reports: ${split}` : undefined}>
      <span className="flex items-baseline justify-between gap-1 text-xs">
        <span className={`truncate font-bold ${v.color}`}>{v.label}</span>
        {v.players && <span className="shrink-0 text-muted">{v.players}</span>}
      </span>
      <RatingBar app={app} className="mt-1 h-1" />
    </span>
  )
})
