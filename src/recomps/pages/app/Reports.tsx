import { useCallback } from 'react'
import { recomps } from '../../api'
import { date } from '../../format'
import { Button, Failed, Offline, Spinner } from '../../components/ui'
import { usePaged } from './usePaged'
import type { Review } from '../../types'

const tiers = {
  runs: ['Runs well', 'text-emerald-400'], minor: ['Minor problems', 'text-amber-300'],
  major: ['Major problems', 'text-orange-400'], broken: ['Not working', 'text-red-400'],
  issues: ['Has problems', 'text-amber-300'],
}

function Report({ r }: { r: Review }) {
  const [label, color] = tiers[r.tier ?? r.result] ?? ['', '']
  const specs = [r.platform, r.specs?.osVersion, r.specs?.cpu, r.specs?.gpu, r.specs?.ramGb && `${r.specs.ramGb} GB RAM`].filter(Boolean).join(' · ')
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`font-bold ${color}`}>{label}</span>
        <span>{r.author}</span>
        <span className="text-xs text-muted">{[r.version, date(r.createdAt), r.disputed && 'disputed'].filter(Boolean).join(' · ')}</span>
      </p>
      {r.body && <p className="mt-1 whitespace-pre-wrap break-words text-sm text-gray-200">{r.body}</p>}
      {specs && <p className="mt-1 text-xs text-muted">{specs}</p>}
      {r.replies?.map((x, i) => (
        <div key={x.id ?? i} className="mt-2 border-l-2 border-accent pl-3 text-sm">
          <p className="text-xs text-accent">Developer reply{x.author ? ` · ${x.author}` : ''}</p>
          <p className="whitespace-pre-wrap break-words">{x.body}</p>
        </div>
      ))}
    </>
  )
}

export function Reports({ slug }: { slug: string }) {
  const list = usePaged(useCallback((cursor?: string) => recomps.reviews(slug, cursor), [slug]))
  return (
    <div className="space-y-3">
      {list.stale && <Offline />}
      {list.items.map(r => (
        <article key={r.id} className="rounded-xl bg-black/20 p-4">
          {r.fixed ? (
            <details>
              <summary tabIndex={0} className="cursor-pointer text-sm text-muted">Fixed in {r.fixed.version} · report by {r.author}</summary>
              <div className="mt-2"><Report r={r} /></div>
            </details>
          ) : <Report r={r} />}
        </article>
      ))}
      {list.error ? <Failed message={list.error} retry={list.retry} /> : list.busy ? <Spinner />
        : list.next ? <Button onClick={list.more}>Show more</Button>
        : !list.items.length && <p className="text-sm text-muted">No player reports yet.</p>}
    </div>
  )
}
