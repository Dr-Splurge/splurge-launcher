import { useCallback, useState } from 'react'
import { recomps } from '../../api'
import { confirm, install, run } from '../../actions'
import { bytes, canInstall, date, thisOs } from '../../format'
import { setDiscover, useStore } from '../../store'
import { discoverDefaults, latestOfEach } from '../../discover'
import { Toggle } from '../../components/menus'
import { Markdown } from '../../components/Markdown'
import { Button, Failed, Link, Offline, Spinner } from '../../components/ui'
import { usePaged } from './usePaged'
import { releaseShown } from '../../pure'
import type { Asset, CatalogApp, Entry, Release, Scan } from '../../types'

const badges = {
  verified: 'bg-emerald-500/20 text-emerald-300',
  unverified: 'bg-amber-400/20 text-amber-200',
  blocked: 'bg-red-500/25 text-red-300',
}

const scanText: Record<Scan['verdict'], [string, string]> = {
  clean: ['Virus scan: clean', 'text-emerald-400'], warning: ['Virus scan: warnings', 'text-amber-300'], flagged: ['Virus scan: flagged', 'text-red-400'],
  pending: ['Virus scan: waiting', 'text-muted'], missing: ['Not scanned', 'text-muted'],
}
const fits = (a: Asset) => a.os === thisOs() || a.os === 'unknown' || (thisOs() === 'linux' && a.os === 'windows')

export function Releases({ slug, entry, app }: { slug: string; entry?: Entry; app: CatalogApp }) {
  const show = useStore(s => s.discover?.releases) ?? discoverDefaults.releases
  const list = usePaged(useCallback((cursor?: string) => recomps.releases(slug, cursor), [slug]))

  const [filtering, setFiltering] = useState(false)
  const [allFiles, setAllFiles] = useState<string[]>([]) // releases showing every file
  // Any other file than the one picked by itself takes a yes first; the engine still asks its own questions.
  const chooseFile = async (r: Release, a: Asset, other: boolean) => {
    if (other && !await confirm('Install this file?', <p><span className="break-all text-white">{a.filename}</span> is not one Splurge would pick for this computer. It may not start.</p>, 'Install it')) return
    await install(slug, { releaseId: r.releaseId, assetId: a.id })
  }

  const choose = async (r: Release) => {
    const older = r.releasedAt < (entry?.installed?.releasedAt ?? 0)
    if (!await install(slug, { releaseId: r.releaseId }) || !older) return
    const pin = await confirm('Keep this older version?', <p>Keep it on {r.version} and ignore newer ones? Otherwise you are asked before each update.</p>, 'Keep this version')
    await run(recomps.setEntry(entry!.key, { updateMode: pin ? 'pinned' : 'ask' }))
  }

  const all = list.items
    .filter(r => releaseShown(r, show, entry?.installed?.version))
    .map(r => (show.platform ? { ...r, assets: r.assets.filter(fits) } : r))
    .filter(r => !show.platform || r.assets.length || r.state === 'blocked' || entry?.installed?.version === r.version)
  const shown = show.latest ? latestOfEach(all, entry?.installed?.version) : all
  const filters = [['platform', 'This computer only'], ['latest', 'Latest of each'], ['unverified', 'Show unverified'], ['blocked', 'Show blocked']] as const

  return (
    <div className="space-y-3">
      {list.stale && <Offline />}
      <div className="flex flex-wrap items-center gap-1.5">
        <Button className="!py-1 !text-xs" aria-expanded={filtering} onClick={() => setFiltering(!filtering)}>Filters {filtering ? '▾' : '▸'}</Button>
        {filtering && filters.map(([k, label]) => <Toggle key={k} on={!!show[k]} onClick={() => setDiscover({ releases: { ...show, [k]: !show[k] } })}>{label}</Toggle>)}
      </div>
      {shown.map(r => (
        <article key={r.releaseId} className="rounded-xl bg-black/20 p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-bold">{r.version}</h3>
            <span className={`rounded-full px-2 py-0.5 text-xs font-semibold capitalize ${badges[r.state]}`}>{r.state}</span>
            {r.prerelease && <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs">Pre-release</span>}
            <span className="text-xs text-muted">{date(r.releasedAt)}</span>
            <span className="flex-1" />
            {entry?.installed?.version === r.version ? <span className="text-xs text-accent">Installed</span>
              : r.state !== 'blocked' && r.assets.length > 0 && canInstall(app) && <Button className="!py-1.5 !text-xs" onClick={() => choose(r)}>Install</Button>}
          </div>
          {(() => {
            const scan = r.scan ?? r.assets.find(a => a.scan)?.scan
            if (!scan) return null
            const [text, color] = scanText[scan.verdict] ?? [scan.verdict, 'text-muted']
            return <p className="mt-1 flex flex-wrap items-center gap-2 text-xs"><span className={color}>{text}</span>{scan.reason && <span className="text-muted">{scan.reason}</span>}{scan.url && <Link url={scan.url}>Scan report</Link>}</p>
          })()}
          {!!r.reasons?.length && <ul className="mt-2 list-disc pl-5 text-xs text-amber-200">{r.reasons.map(x => <li key={x}>{x}</li>)}</ul>}
          {r.notes && (
            <details className="mt-2">
              <summary className="cursor-pointer text-sm text-accent" tabIndex={0}>Notes</summary>
              <div className="mt-2"><Markdown text={r.notes} /></div>
            </details>
          )}
          {(() => {
            const raw = list.items.find(x => x.releaseId === r.releaseId)!
            const every = allFiles.includes(r.releaseId)
            const files = every ? [...raw.assets, ...raw.otherAssets ?? []] : r.assets
            return <>
              <ul className="mt-2 space-y-0.5 text-xs text-muted">
                {files.map(a => <li key={a.id} className="flex items-center gap-2"><span className="min-w-0 flex-1 break-all">{a.filename}</span><span className="shrink-0">{a.os} · {bytes(a.size)}</span>
                  {every && r.state !== 'blocked' && canInstall(app) && <Button className="shrink-0 !px-2 !py-0.5 !text-xs" aria-label={`Install ${a.filename}`} onClick={() => chooseFile(r, a, !fits(a) || !raw.assets.includes(a))}>Install</Button>}</li>)}
              </ul>
              {raw.assets.length + (raw.otherAssets?.length ?? 0) > 0 && <Button kind="quiet" className="mt-1 !px-2 !py-0.5 !text-xs" aria-expanded={every}
                onClick={() => setAllFiles(every ? allFiles.filter(x => x !== r.releaseId) : [...allFiles, r.releaseId])}>{every ? 'Show fewer files' : 'Show all files'}</Button>}
            </>
          })()}
        </article>
      ))}
      {list.error ? <Failed message={list.error} retry={list.retry} /> : list.busy ? <Spinner />
        : list.next ? <Button onClick={list.more}>Show more</Button>
        : !shown.length && <p className="text-sm text-muted">{list.items.length ? 'The filters above hide every release.' : 'No releases are listed.'}</p>}
    </div>
  )
}
