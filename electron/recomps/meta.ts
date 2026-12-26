// Tags and other per-app choices, "update all" and the queue order.
import type { Entry } from '../../src/recomps/types'
import type { createInstaller } from './install'
import type { Store } from './store'

interface Deps {
  store: Store
  installer: ReturnType<typeof createInstaller>
  isRunning: (key: string) => boolean
  need: (key: unknown) => Entry
  changed: () => void
  tagRenamed: (from: string, to: string | null) => void
}

function tag(v: unknown) {
  const t = typeof v === 'string' ? v.trim() : ''
  if (!t || t.length > 50) throw new Error('A tag is 1 to 50 characters.')
  return t
}
const unique = (tags: string[]) => tags.filter((t, i) => tags.findIndex(x => x.toLowerCase() === t.toLowerCase()) === i)

export function createMeta(d: Deps) {
  return {
    async setMeta(key: string, patch: any) {
      const entry = d.need(key)
      if (!patch || typeof patch !== 'object') return
      if ('tags' in patch) {
        if (patch.tags !== undefined && !Array.isArray(patch.tags)) throw new Error('Tags must be a list.')
        const tags = unique((patch.tags ?? []).map(tag))
        if (tags.length > 20) throw new Error('An app can have 20 tags at most.')
        entry.tags = tags.length ? tags : undefined
      }
      if ('hidden' in patch) entry.hidden = patch.hidden === true || undefined
      if ('prereleases' in patch) entry.prereleases = typeof patch.prereleases === 'boolean' ? patch.prereleases : undefined
      if ('timing' in patch) entry.timing = patch.timing === 'wait' || patch.timing === 'early' ? patch.timing : undefined
      d.changed()
    },
    async renameTag(from: string, to: string | null) {
      const old = tag(from), next = to === null ? null : tag(to)
      for (const e of d.store.entries) if (e.tags?.includes(old)) {
        const tags = unique(e.tags.flatMap(t => t !== old ? [t] : next ? [next] : []))
        e.tags = tags.length ? tags : undefined
      }
      d.tagRenamed(old, next)
      d.changed()
    },
    async updateAll() {
      let started = 0
      for (const e of d.store.entries) {
        if (!e.installed || !(e.app || e.source) || !e.update || e.program || e.updateMode === 'pinned' || e.skipVersion === e.update.version || d.isRunning(e.key) || d.installer.busy(e.key)) continue
        // Not confirmed: anything that would need a yes is left for the user.
        if ((await d.installer.install(e.app?.slug ?? e.key, { releaseId: e.update.releaseId })).ok) started++
      }
      return started
    },
    async moveJob(id: string, by: number) { d.installer.move(id, by) },
  }
}
