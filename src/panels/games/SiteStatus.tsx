import { Badge, Button } from '../../ui'
import type { useAllGames } from '../../core/useAllGames'

export function SiteStatus({ all }: { all: ReturnType<typeof useAllGames> }) {
  const { status, collect } = all
  return (
    <div className="p-site-status flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {status.map(s => s.collectable
          ? <Button key={s.site} size="small" title="This site blocks apps. Opens its game list so you can collect games while you browse it." onClick={() => collect(s.site)}>
              {s.site}: {s.count ? `${s.count} · Collect more` : 'Collect games'}
            </Button>
          : <span key={s.site} title={s.error || undefined}>
              <Badge tone={s.error ? 'bad' : 'info'}>{s.site}: {s.error ? s.error : `${s.count}${s.crawling ? ' (collecting…)' : ''}`}</Badge>
            </span>)}
      </div>
      {status.some(s => s.collectable && !s.count) && <p>Some sites block apps from reading them. Click Collect games to open the site's list. For SteamRIP, that one page has every game. For AnkerGames, click "Load More Games" on the site to add more.</p>}
    </div>
  )
}
