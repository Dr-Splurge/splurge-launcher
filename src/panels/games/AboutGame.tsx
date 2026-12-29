import { Badge, Button, Chip, Facts, Section, Skeleton } from '../../ui'

// Steam's own Steam Deck rating.
const DECK: Record<number, [string, 'good' | 'warn' | 'info']> = { 3: ['Deck Verified', 'good'], 2: ['Deck Playable', 'warn'], 1: ['Deck Unsupported', 'info'] }
const PROTON: Record<string, 'good' | 'warn' | 'bad' | 'info'> = { platinum: 'good', native: 'good', gold: 'info', silver: 'warn', bronze: 'warn', borked: 'bad' }

type Props = { meta: any; description?: string | null; size?: string | null; genres?: string[]; loading?: boolean }

export function AboutGame({ meta, description, size, genres = [], loading }: Props) {
  const released = meta?.released
  const metacritic = meta?.metacritic
  const deck = DECK[meta?.deck]
  const proton = meta?.protondb
  const stores: { store: string; url: string }[] = meta?.store_links || (meta?.steam_appid ? [{ store: 'Steam', url: `https://store.steampowered.com/app/${meta.steam_appid}/` }] : [])
  const facts: [string, string][] = []
  if (meta?.developers?.length || meta?.publishers?.length) {
    if (meta.developers?.length) facts.push(['Developer', meta.developers.join(', ')])
    if (meta.publishers?.length) facts.push(['Publisher', meta.publishers.join(', ')])
    if (released) facts.push(['Released', released])
  }
  const requirements = [meta?.requirements_min, meta?.requirements_rec].filter(Boolean)

  return (
    <div className="p-about-game flex flex-col gap-4">
      <div className="p-about-badges flex flex-wrap items-center gap-3">
        {released && <Chip>{released}</Chip>}
        {metacritic && <Badge tone={metacritic >= 75 ? 'good' : metacritic >= 50 ? 'warn' : 'bad'}>Metacritic: {metacritic}</Badge>}
        {size && <Chip>{size}</Chip>}
        {deck && <Badge tone={deck[1]}>{deck[0]}</Badge>}
        {proton && proton.tier !== 'pending' && (
          <span title={`${proton.total} ProtonDB reports`} data-tier={proton.tier}>
            <Badge tone={PROTON[proton.tier] ?? 'info'}>ProtonDB: {proton.tier.charAt(0).toUpperCase() + proton.tier.slice(1)}</Badge>
          </span>
        )}
        {stores.map(l => <Button key={l.store} size="small" data-store={l.store} onClick={() => window.api.openSite(l.url)}>{l.store} ↗</Button>)}
      </div>
      {genres.length > 0 && <div className="flex flex-wrap gap-2">{genres.map(g => <Chip key={g}>{g}</Chip>)}</div>}
      {loading && !description ? <Skeleton shape="text" count={3} /> : description ? <p className="p-about-description">{description}</p> : null}
      {facts.length > 0 && <Facts items={facts} />}
      {meta?.features?.length > 0 && <div className="flex flex-wrap gap-2">{meta.features.map((f: string) => <Chip key={f}>{f}</Chip>)}</div>}
      {meta?.about_html && (
        <Section title="About This Game">
          <div className="p-about-html space-y-3 [&_img]:max-w-full [&_video]:max-w-full [&_ul]:list-disc [&_ul]:pl-5" dangerouslySetInnerHTML={{ __html: meta.about_html }} />
        </Section>
      )}
      {requirements.length > 0 && (
        <Section title="System Requirements">
          <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(18rem,1fr))]">
            {requirements.map((html: string, i: number) => <div key={i} className="p-about-requirements p-4 [&_br]:hidden" dangerouslySetInnerHTML={{ __html: html }} />)}
          </div>
        </Section>
      )}
    </div>
  )
}
