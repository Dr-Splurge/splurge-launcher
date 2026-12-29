import lucide from '../looks/daylight/icons'
import phosphor from '../looks/hattrick/icons'
import { useLook } from '../looks/look'

export type IconName = keyof typeof lucide & keyof typeof phosphor
const sets = {
  daylight: { paths: lucide, svg: { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' } },
  hattrick: { paths: phosphor, svg: { viewBox: '0 0 256 256', fill: 'currentColor' } },
} as const

export function Icon({ name, className = '' }: { name: IconName; className?: string }) {
  const { paths, svg } = sets[useLook().look]
  return <svg aria-hidden="true" {...svg} data-name={name} className={`ui-icon ${className}`} dangerouslySetInnerHTML={{ __html: paths[name] }} />
}
