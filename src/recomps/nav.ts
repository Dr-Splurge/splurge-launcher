// Recomps and Ports top-level pages, in LB / RB order.
export const recompsLinks = [
  { to: '/recomps/library', label: 'Library' },
  { to: '/recomps/discover', label: 'Discover' },
  { to: '/recomps/downloads', label: 'Downloads' },
  { to: '/recomps/settings', label: 'Settings' },
]
export const isRecomps = (path: string) => path === '/recomps' || path.startsWith('/recomps/')
