import type { AppDetail, CatalogApp, Job, Os } from './types'

export const thisOs = (): 'windows' | 'linux' => (window.api?.deck || /Linux/.test(navigator.userAgent) ? 'linux' : 'windows')
// Linux can run Windows builds through Wine. Unknown is left for the main process to decide.
export const canInstall = (app?: CatalogApp) =>
  !app?.supportedOS?.length || app.supportedOS.some(o => o === thisOs() || o === 'unknown' || (thisOs() === 'linux' && o === 'windows'))

export const osName: Record<Os, string> = { windows: 'Windows', linux: 'Linux', macos: 'macOS', android: 'Android', ios: 'iOS', unknown: 'Other' }
export const typeName: Record<string, string> = { port: 'Port', tool: 'Tool', emulator: 'Emulator', game: 'Game' }
export const aiName = (level?: string) => (level === 'generated' ? 'AI generated' : level === 'assisted' ? 'AI assisted' : null)
export const words = (s: string) => s.split('-').map(w => (w === 'rpg' ? 'RPG' : w[0].toUpperCase() + w.slice(1))).join(' ')

export function bytes(n: number) {
  if (!n) return '0 MB'
  if (n >= 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`
  return `${Math.max(0.1, n / 1024 ** 2).toFixed(n < 10 * 1024 ** 2 ? 1 : 0)} MB`
}

export function ago(ms?: number) {
  if (!ms) return ''
  const days = Math.floor((Date.now() - ms) / 86400000)
  if (days < 1) return 'today'
  if (days < 2) return 'yesterday'
  if (days < 14) return `${days} days ago`
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`
  if (days < 730) return `${Math.floor(days / 30)} months ago`
  return `${Math.floor(days / 365)} years ago`
}
export const date = (ms?: number) => (ms ? new Date(ms).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' }) : '')
export const computerName = (b: { from: 'here' | 'sync'; computer?: string }) =>
  b.from === 'here' ? 'This computer' : `Another computer${b.computer ? ` (${b.computer})` : ''}`
export const playtime = (ms?: number) => {
  if (!ms) return 'Not played yet'
  const min = Math.round(ms / 60000)
  return min < 60 ? `${min} min` : `${(min / 60).toFixed(1)} hours`
}

export function verdict(app: CatalogApp): { text: string; label: string; players: string; color: string } {
  const n = app.reviewCount ?? 0
  if (!n) return { text: 'No player reports yet', label: 'No reports yet', players: '', color: 'text-muted' }
  const players = `${n} player${n > 1 ? 's' : ''}`
  const broken = app.reportBroken ?? 0
  const trouble = broken + (app.reportIssues ?? 0)
  const [label, color] = broken * 2 > n ? ['Not working', 'text-red-400'] : trouble * 3 > n ? ['Has problems', 'text-amber-300'] : ['Runs well', 'text-emerald-400']
  return { text: `${label} · ${players}`, label, players, color }
}

export { gameName, portName } from './match'
export const artFor = (app?: CatalogApp) => [app?.libraryArt?.capsule, app?.games?.[0]?.art, app?.artwork]
export const heroFor = (app?: CatalogApp) => [app?.libraryArt?.hero, app?.libraryArt?.header, app?.artwork]

export const jobLabel = (j: Job) =>
  j.state === 'queued' ? 'Waiting' : j.state === 'checking' ? 'Checking' : j.state === 'unpacking' ? 'Unpacking'
  : j.total ? `${Math.floor((j.received / j.total) * 100)}%` : bytes(j.received)
export const jobFraction = (j: Job) => (j.state === 'checking' || j.state === 'unpacking' ? 1 : j.total ? Math.min(1, j.received / j.total) : 0)

export function projectUrl(project: AppDetail['project']) {
  const repo = project?.repository
  if (!repo) return undefined
  if (/^https?:/.test(repo)) return repo
  return `https://${(project!.host ?? (project!.provider === 'gitlab' ? 'gitlab.com' : 'github.com')).replace(/^https?:\/\//, '')}/${repo}`
}
export const catalogUrl = (slug: string) => `https://quiverlauncher.com/apps/${encodeURIComponent(slug)}`
