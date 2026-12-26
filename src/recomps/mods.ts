// Which mod sites an app uses (type-only imports, so node can test it). The same rule as electron/recomps/mods.ts.
import type { LauncherInfo, ModItem } from './types'

export interface ModSites { providers: ModItem['provider'][]; links: { name: string; url: string }[] }

export function modSites(launcher?: LauncherInfo): ModSites {
  const found = new Set<ModItem['provider']>()
  const provider = (link: string): ModItem['provider'] | undefined => {
    let u: URL
    try { u = new URL(link) } catch { return }
    if (u.protocol !== 'https:') return
    const host = u.hostname.replace(/^www\./, '')
    if (host === 'thunderstore.io' && /^\/c\/[a-z0-9-]+(\/|$)/i.test(u.pathname)) return 'thunderstore'
    if (host === 'gamebanana.com' && /^\/(?:mods\/)?games\/\d+\/?$/.test(u.pathname)) return 'gamebanana'
  }
  for (const s of launcher?.mods?.sources ?? []) { const p = provider(s.sourceUrl); if (p) found.add(p) }
  const links = (launcher?.modSources ?? []).filter(s => { const p = provider(s.url); if (p) found.add(p); return !p })
  return { providers: (['thunderstore', 'gamebanana'] as const).filter(p => found.has(p)), links }
}
export const hasMods = (launcher?: LauncherInfo) => { const s = modSites(launcher); return s.providers.length + s.links.length > 0 }
