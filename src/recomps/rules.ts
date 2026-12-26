// Rules both sides go by (type-only imports, so the main process and node can load it).
import type { Entry, LibraryFilter } from './types'

// Same thresholds as the window's verdict line.
export function verdictOf(app: Entry['app']) {
  const n = app?.reviewCount ?? 0
  if (!n) return ['unrated']
  const broken = app!.reportBroken ?? 0
  return broken * 2 > n ? ['broken'] : (broken + (app!.reportIssues ?? 0)) * 3 > n ? ['minor', 'major'] : ['runs']
}

// Each thing the filter asks for must hold; within one list any value will do.
export function matchesFilter(e: Entry, f: LibraryFilter) {
  const any = (want: string[] | undefined, have: (string | undefined)[] | undefined) =>
    !want?.length || want.some(w => have?.some(h => h?.toLowerCase() === w.toLowerCase()))
  const text = f.text?.trim().toLowerCase()
  return (!text || [e.name, e.app?.name, e.app?.projectName].some(n => n?.toLowerCase().includes(text)))
    && any(f.consoles, e.app?.consoles) && any(f.types, [e.app?.projectType]) && any(f.genres, e.app?.genres)
    && any(f.formats, e.app?.releaseFormats) && any(f.verdicts, verdictOf(e.app)) && any(f.platforms, e.app?.supportedOS) && any(f.tags, e.tags)
    && (f.installed === undefined || f.installed === !!e.installed)
    && (!f.managed || (f.managed === 'catalog') === (e.kind === 'catalog'))
}
