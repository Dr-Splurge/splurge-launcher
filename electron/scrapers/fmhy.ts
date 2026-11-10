import { fetchPage } from './http'

export type FmhySite = { name: string; url: string }

export const FMHY_URL = 'https://raw.githubusercontent.com/fmhy/FMHYedit/main/docs/gaming.md'

// Used until the list has been fetched once (first launch with no internet).
export const FMHY_FALLBACK: FmhySite[] = [
  { name: 'AnkerGames', url: 'https://ankergames.net/' },
  { name: 'SteamRIP', url: 'https://steamrip.com/' },
  { name: 'AstralGames', url: 'https://astralgames.net/' },
  { name: 'GameBounty', url: 'https://gamebounty.world/' },
  { name: 'Kryoto', url: 'https://kryo.to/' },
  { name: 'SteamUnderground', url: 'https://steamunderground.net/' },
  { name: 'GOG Revived', url: 'https://gog-rev.com/' },
  { name: 'Online Fix', url: 'https://online-fix.me/' },
  { name: 'ZeiGames', url: 'https://zeigames.com/' },
  { name: 'Ova Games', url: 'https://www.ovagames.com/' },
]

// Starred entries of the "Download Games" section, minus forums and search engines (no game lists to read).
export function parseFmhy(md: string): FmhySite[] {
  const section = md.split(/^# ► Download Games.*$/m)[1]?.split(/^#/m)[0] || ''
  const out: FmhySite[] = []
  for (const m of section.matchAll(/^\* ⭐ \*\*\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)\*\*/gm)) {
    const name = m[1].replace(/[​-‍⁠﻿]/g, '').trim()
    if (/forum|search/i.test(name + ' ' + m[2])) continue
    out.push({ name, url: m[2] })
  }
  return out
}

export async function fetchFmhy(): Promise<FmhySite[]> {
  return parseFmhy(await fetchPage(FMHY_URL))
}
