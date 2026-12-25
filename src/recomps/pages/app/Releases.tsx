import { useCallback } from 'react'
import { recomps } from '../../api'
import { confirm, install, run } from '../../actions'
import { bytes, canInstall, date } from '../../format'
import { Markdown } from '../../components/Markdown'
import { Button, Failed, Offline, Spinner } from '../../components/ui'
import { usePaged } from './usePaged'
import type { Entry, Release } from '../../types'

const badges = {
  verified: 'bg-emerald-500/20 text-emerald-300',
  unverified: 'bg-amber-400/20 text-amber-200',
  blocked: 'bg-red-500/25 text-red-300',
}

export function Releases({ slug, entry }: { slug: string; entry?: Entry }) {
  const list = usePaged(useCallback((cursor?: string) => recomps.releases(slug, cursor), [slug]))

  const choose = async (r: Release) => {
    const older = r.releasedAt < (entry?.installed?.releasedAt ?? 0)
    if (!await install(slug, { releaseId: r.releaseId }) || !older) return
    const pin = await confirm('Keep this older version?', <p>Keep it on {r.version} and ignore newer ones? Otherwise you are asked before each update.</p>, 'Keep this version')
    await run(recomps.setEntry(entry!.key, { updateMode: pin ? 'pinned' : 'ask' }))
  }

  return (
    <div className="space-y-3">
      {list.stale && <Offline />}
      {list.items.map(r => (
        <article key={r.releaseId} className="rounded-xl bg-black/20 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{r.version}</h3>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${badges[r.state]}`}>{r.state}</span>
            {r.prerelease && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs">Pre-release</span>}
            <span className="text-xs text-muted">{date(r.releasedAt)}</span>
            <span className="flex-1" />
            {entry?.installed?.version === r.version ? <span className="text-xs text-accent">Installed</span>
              : r.state !== 'blocked' && r.assets.length > 0 && canInstall(entry?.app) && <Button className="!py-1.5 !text-xs" onClick={() => choose(r)}>Install</Button>}
          </div>
          {!!r.reasons?.length && <ul className="mt-2 list-disc pl-5 text-xs text-amber-200">{r.reasons.map(x => <li key={x}>{x}</li>)}</ul>}
          {r.notes && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-accent" tabIndex={0}>Notes</summary>
              <div className="mt-2"><Markdown text={r.notes} /></div>
            </details>
          )}
          <ul className="mt-2 space-y-0.5 text-xs text-muted">
            {r.assets.map(a => <li key={a.id} className="flex gap-2"><span className="min-w-0 flex-1 break-all">{a.filename}</span><span className="shrink-0">{a.os} · {bytes(a.size)}</span></li>)}
          </ul>
        </article>
      ))}
      {list.error ? <Failed message={list.error} retry={list.retry} /> : list.busy ? <Spinner />
        : list.next ? <Button onClick={list.more}>Show more</Button>
        : !list.items.length && <p className="text-sm text-muted">No releases are listed.</p>}
    </div>
  )
}
