import { Button, Row, Section } from '../../ui'
import type { useStoreGame } from '../../core/useStoreGame'
import { StoreNotice } from './StoreNotice'

export function Sources({ game: store }: { game: ReturnType<typeof useStoreGame> }) {
  const { game, mirrors, notice, noticeAt, openSite, openMirror, downloadFrom } = store
  if (!game) return null
  const n = game.sources.length
  return (
    <Section className="p-sources" title={<>Download Sources <small>({n} site{n > 1 ? 's' : ''})</small></>}>
      {game.sources.map((s, i) => {
        const links = mirrors[i]
        return (
          <Row key={i} className="p-source" lead={<strong className="p-source-initial">{s.site.charAt(0)}</strong>} title={s.site} note={s.size ? `Size: ${s.size}` : undefined}
            below={(noticeAt === i && notice) || (links && !links.loading) ? <>
              {noticeAt === i && notice && <StoreNotice text={notice} />}
              {links && !links.loading && (
                <div className="flex flex-wrap items-center gap-2">
                  {links.list.length > 0 ? <span>Mirrors:</span> : <span>No direct links found.</span>}
                  {links.list.map((l, j) => (
                    <Button key={j} size="small" onClick={() => openMirror(i, l.url)}>{l.host && !s.url.includes(l.host) ? l.host : l.label}</Button>
                  ))}
                </div>
              )}
            </> : undefined}>
            <Button onClick={() => openSite(s.url)}>View on {s.site}</Button>
            <Button kind="main" busy={links?.loading} onClick={() => downloadFrom(i)}>{links?.loading ? 'Finding links…' : 'Download'}</Button>
          </Row>
        )
      })}
    </Section>
  )
}
