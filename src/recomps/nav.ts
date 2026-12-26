// Recomps and Ports top-level pages, in LB / RB order.
export const recompsLinks = [
  { to: '/recomps/library', label: 'Library' },
  { to: '/recomps/discover', label: 'Discover' },
  { to: '/recomps/downloads', label: 'Downloads' },
  { to: '/recomps/settings', label: 'Settings' },
]
export const isRecomps = (path: string) => path === '/recomps' || path.startsWith('/recomps/')

// The open tab of each app's page, so coming back keeps it (and a menu can pick one).
export const appTabs = new Map<string, string>()
