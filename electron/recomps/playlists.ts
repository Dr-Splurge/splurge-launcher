// playlists.json: manual, smart and followed playlists.
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import type { LibraryFilter, Playlist } from '../../src/recomps/types'
import { decodeShare, encodeShare, listSlug, type Shared } from './checks'
import { matchesFilter } from '../../src/recomps/rules'
import type { Extra, SharedList } from './extra'
import type { Store } from './store'

interface Deps {
  dir: string; store: Store; extra: Extra
  add: (slug: string) => Promise<string> // puts a catalog app in the library, returns its key
  libraryChanged: () => void
  send: (playlists: Playlist[]) => void
}

const text = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : ''

function cleanFilter(f: any): LibraryFilter {
  const out: LibraryFilter = {}
  if (text(f?.text, 200)) out.text = text(f.text, 200)
  for (const k of ['consoles', 'types', 'genres', 'formats', 'verdicts', 'platforms', 'tags'] as const) {
    if (Array.isArray(f?.[k])) out[k] = f[k].filter((x: unknown) => typeof x === 'string').slice(0, 100).map((x: string) => x.slice(0, 100))
  }
  if (typeof f?.installed === 'boolean') out.installed = f.installed
  if (f?.managed === 'catalog' || f?.managed === 'user') out.managed = f.managed
  return out
}

export function createPlaylists(d: Deps) {
  const file = path.join(d.dir, 'playlists.json')
  const read = (f: string): Playlist[] | null => {
    try {
      const data = JSON.parse(fs.readFileSync(f, 'utf8'))
      return Array.isArray(data?.playlists) ? data.playlists : null
    } catch { return null }
  }
  const main = read(file)
  const all = (main ?? read(file + '.bak') ?? []).filter(p => p && typeof p.id === 'string' && Array.isArray(p.keys))
  let good = !!main // only a readable file may replace the backup

  function changed() {
    try {
      fs.mkdirSync(d.dir, { recursive: true })
      fs.writeFileSync(file + '.tmp', JSON.stringify({ version: 1, playlists: all }, null, 1))
      if (good) fs.copyFileSync(file, file + '.bak')
      fs.renameSync(file + '.tmp', file)
      good = true
    } catch (e) { console.error('recomps save playlists', e) }
    d.send(all)
  }
  const need = (id: unknown) => {
    const p = all.find(x => x.id === id)
    if (!p) throw new Error("That playlist doesn't exist.")
    return p
  }
  const insert = (p: Playlist) => {
    if (all.length >= 200) throw new Error('That is too many playlists (200 at most).')
    all.push(p)
  }
  const fill = (p: Playlist, { data, stale }: { data: SharedList; stale: boolean }) =>
    Object.assign(p, { name: data.name, description: data.description, owner: data.owner, items: data.items, unavailable: data.unavailable }, stale ? {} : { checkedAt: Date.now() })

  return {
    drop(key: string) {
      let found = false
      for (const p of all) if (p.keys.includes(key)) { p.keys = p.keys.filter(k => k !== key); found = true }
      if (found) changed()
    },
    renameTag(from: string, to: string | null) {
      let found = false
      for (const p of all) {
        if (!p.filter?.tags?.includes(from)) continue
        p.filter.tags = [...new Set(p.filter.tags.flatMap(t => t !== from ? [t] : to ? [to] : []))]
        found = true
      }
      if (found) changed()
    },
    methods: {
      async playlists() { return all },
      async savePlaylist(input: any) {
        const old = input?.id === undefined ? undefined : need(input.id)
        const name = text(input?.name, 100)
        if (!name) throw new Error('Type a name.')
        const kind = old?.kind ?? input.kind
        if (!old && kind !== 'manual' && kind !== 'smart') throw new Error('Not a kind of playlist that can be made.')
        const p: Playlist = old ?? { id: randomUUID(), name, kind, keys: [] }
        if (!old) insert(p)
        p.name = name
        p.description = text(input.description, 1000) || undefined
        if (kind !== 'followed' && Array.isArray(input.keys)) p.keys = [...new Set<string>(input.keys.filter((k: unknown) => typeof k === 'string' && d.store.get(k)))].slice(0, 2000)
        if (kind === 'smart' && (input.filter || !p.filter)) p.filter = cleanFilter(input.filter)
        changed()
        return p
      },
      async deletePlaylist(id: string) {
        all.splice(all.indexOf(need(id)), 1)
        changed()
      },
      async orderPlaylists(ids: string[]) {
        if (!Array.isArray(ids)) return
        const at = (p: Playlist) => { const i = ids.indexOf(p.id); return i < 0 ? ids.length : i }
        all.sort((a, b) => at(a) - at(b))
        changed()
      },
      async followList(input: string) {
        const slug = listSlug(input)
        if (!slug) throw new Error("Paste a quiverlauncher.com list link or the list's short name.")
        const answer = await d.extra.list(slug)
        let p = all.find(x => x.kind === 'followed' && x.slug === slug)
        if (!p) insert(p = { id: randomUUID(), name: slug, kind: 'followed', keys: [], slug })
        fill(p, answer)
        changed()
        return p
      },
      async refreshLists() {
        const due = all.filter(p => p.kind === 'followed' && p.slug && (p.checkedAt ?? 0) < Date.now() - 60 * 60_000)
        for (const p of due) {
          try { fill(p, await d.extra.list(p.slug!)) } catch (e) { console.error('recomps list', p.slug, e) }
        }
        if (due.length) changed()
      },
      async sharePlaylist(id: string) {
        const p = need(id)
        const shared: Shared = { name: p.name, apps: [], repos: [] }
        const picked = p.keys.flatMap(k => d.store.get(k) ?? [])
        const matched = p.kind === 'smart' ? d.store.entries.filter(e => !e.hidden && !picked.includes(e) && matchesFilter(e, p.filter ?? {})) : []
        for (const e of [...picked, ...matched]) if (e.kind === 'catalog' && e.app) shared.apps.push(e.app.slug)
        for (const { app, custom } of p.items ?? []) {
          if (app) shared.apps.push(app.slug)
          else if (custom) shared.repos.push({ provider: custom.provider, repository: custom.repository, name: custom.name.slice(0, 100) })
        }
        if (!shared.apps.length && !shared.repos.length) throw new Error('Nothing in this playlist can be shared (only catalog apps and code repositories can).')
        return encodeShare(shared)
      },
      async importPlaylist(code: string) {
        const shared = decodeShare(code)
        const p: Playlist = { id: randomUUID(), name: shared.name, kind: 'manual', keys: [] }
        insert(p)
        let missing = shared.repos.length // the library can't take repositories yet
        for (const slug of shared.apps) {
          try { p.keys.push(await d.add(slug)) } catch (e) { console.error('recomps import', slug, e); missing++ }
        }
        p.keys = [...new Set(p.keys)]
        d.libraryChanged()
        changed()
        return { playlist: p, missing }
      },
    },
  }
}
