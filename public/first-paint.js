// Before the first paint: marks <html> with the saved look, so index.css gives the page its colour.
// Same checks as src/looks/saved.ts (tests/first-paint.test.mjs holds them together).
try {
  let v = {}
  try { v = JSON.parse(localStorage.getItem('splurge-look')) ?? {} } catch { /* not JSON */ }
  const d = document.documentElement.dataset
  d.look = v.look === 'hattrick' ? 'hattrick' : 'daylight'
  d.theme = v.theme === 'light' ? 'light' : 'dark'
  if (localStorage.getItem('mode') === 'recomps') d.side = 'ports'
} catch { /* no storage: the default colour */ }
