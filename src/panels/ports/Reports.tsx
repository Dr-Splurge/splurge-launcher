import { useCallback, useState } from 'react'
import { recomps } from '../../recomps/api'
import { date } from '../../recomps/format'
import { reportTiers } from '../../recomps/discover'
import { Toggle } from './menus'
import { Badge, Button, Failed, RatingBar, Spinner } from '../../ui'
import { Offline } from '../../recomps/components/ui'
import { usePaged } from '../../recomps/pages/app/usePaged'
import type { CatalogApp, Review } from '../../recomps/types'

const tiers = {
  runs: ['Runs well', 'good'], minor: ['Minor problems', 'warn'],
  major: ['Major problems', 'warn'], broken: ['Not working', 'bad'],
  issues: ['Has problems', 'warn'],
} as const
const filters = ['runs', 'minor', 'major', 'broken'] as const

function Report({ r }: { r: Review }) {
  const [label, color] = tiers[r.tier ?? r.result] ?? ['', 'info' as const]
  const specs = [r.platform, r.specs?.osVersion, r.specs?.cpu, r.specs?.gpu, r.specs?.ramGb && `${r.specs.ramGb} GB RAM`].filter(Boolean).join(' · ')
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        {label && <Badge tone={color}>{label}</Badge>}
        <span>{r.author}</span>
        <span className="text-xs ui-row-note">{[r.version, date(r.createdAt), r.disputed && 'still broken'].filter(Boolean).join(' · ')}</span>
      </p>
      {r.body && <p className="mt-1 whitespace-pre-wrap break-words text-sm">{r.body}</p>}
      {specs && <p className="mt-1 text-xs ui-row-note">{specs}</p>}
      {r.replies?.map((x, i) => (
        <div key={x.id ?? i} className="ui-row !block mt-2 py-1 pl-3">
          <p className="ui-row-note">Developer reply{x.author ? ` · ${x.author}` : ''}</p>
          <p className="whitespace-pre-wrap break-words">{x.body}</p>
        </div>
      ))}
    </>
  )
}

export function Reports({ slug, app }: { slug: string; app: CatalogApp }) {
  const [tier, setTier] = useState('')
  const counts = reportTiers(app)
  const list = usePaged(useCallback((cursor?: string) => recomps.reviews(slug, cursor), [slug]))
  return (
    <div className="p-reports space-y-3">
      {list.stale && <Offline />}
      {counts.total > 0 && <>
        <RatingBar app={app} />
        <div className="flex flex-wrap gap-1.5">
          <Toggle on={!tier} onClick={() => setTier('')}>All {counts.total}</Toggle>
          {filters.map(k => <Toggle key={k} on={tier === k} onClick={() => setTier(tier === k ? '' : k)}>{tiers[k][0]} {counts[k]}</Toggle>)}
        </div>
      </>}
      {list.items.filter(r => !tier || (r.tier ?? r.result) === tier).map(r => (
        <article key={r.id} className="ui-row !block p-4">
          {r.fixed && r.disputed ? <>
              <p className="mb-2 font-semibold"><Badge tone="bad" className="!inline !whitespace-normal">Still broken, though marked fixed in {r.fixed.version}</Badge></p>
              <Report r={r} />
            </>
          : r.fixed ? (
            <details>
              <summary tabIndex={0} className="cursor-pointer text-sm ui-row-note">Fixed in {r.fixed.version} · report by {r.author}</summary>
              <div className="mt-2"><Report r={r} /></div>
            </details>
          ) : <Report r={r} />}
        </article>
      ))}
      {list.error ? <Failed message={list.error} retry={list.retry} /> : list.busy ? <Spinner />
        : list.next ? <Button onClick={list.more}>Show more</Button>
        : !list.items.length && <p className="text-sm ui-row-note">No player reports yet.</p>}
    </div>
  )
}
