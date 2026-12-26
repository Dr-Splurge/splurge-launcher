import type { ReactNode } from 'react'

const icon = (paths: ReactNode) => ({ className = 'w-4 h-4' }: { className?: string }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>{paths}</svg>
)
export const DownloadIcon = icon(<path d="M12 4v11m-5-4l5 5 5-5M5 20h14" />)
export const GearIcon = icon(<><circle cx="12" cy="12" r="3" /><circle cx="12" cy="12" r="7" /><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10l2 2m0-14l-2 2M7 17l-2 2" /></>)
export const BackIcon = icon(<path d="M19 12H5m6-6l-6 6 6 6" />)
export const SearchIcon = icon(<><circle cx="11" cy="11" r="6" /><path d="M16 16l4 4" /></>)
export const PlayIcon = icon(<path d="M8 5l11 7-11 7z" fill="currentColor" />)
export const MoreIcon = icon(<path d="M5 12h.01M12 12h.01M19 12h.01" strokeWidth="3" />)
export const AddIcon = icon(<path d="M12 5v14M5 12h14" />)
export const RefreshIcon = icon(<path d="M20 11a8 8 0 10-2 6m2 3v-4h-4" />)
export const FullscreenIcon = icon(<path d="M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5" />)
export const PauseIcon = icon(<path d="M9 5v14M15 5v14" strokeWidth="3" />)
export const NextIcon = icon(<path d="M6 6l9 6-9 6zM18 6v12" />)
