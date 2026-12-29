// Made-up catalog answers and short ways around the ports screens.
const DAY = 86400000
const names = ['Star Hopper 64', 'Temple of Echoes', 'Kart Parade', 'Cloud Garden', 'Rocket Mole', 'Brass Harbor']
export const app = (i, more = {}) => ({
  id: `cat${i}`, catalogId: `cat${i}`, slug: names[i].toLowerCase().replace(/\W+/g, '-'), name: names[i], projectName: names[i], description: `${names[i]} is made up.`,
  projectType: 'recomp', consoles: ['n64'], genres: ['Racing'], tags: ['test'], developer: { key: 'testdev', name: 'Test Developer' },
  games: [{ id: `rg${i}`, slug: `original-${i}`, title: `Original ${names[i]}` }], artwork: `https://img.invalid/a${i}.jpg`,
  libraryArt: { capsule: `https://img.invalid/c${i}.jpg`, header: `https://img.invalid/h${i}.jpg`, hero: `https://img.invalid/r${i}.jpg` },
  supportedOS: ['windows'], recommended: 12 + i, reviewCount: 15 + i, lastReleaseVersion: '1.0.0', lastReleaseAt: Date.now() - i * DAY, ...more,
})
export const page = (items, more = {}) => ({ data: { items, nextCursor: null, isDone: true, ...more }, stale: false })
export const apps = page(names.map((_, i) => app(i)))
export const release = (id, version, more = {}) => ({
  releaseId: id, version, releasedAt: Date.now() - DAY, prerelease: false, state: 'verified', notes: `Notes for ${version}`,
  assets: [{ id: `${id}a`, name: 'game-windows.zip', url: 'https://example.invalid/game.zip', size: 1000, os: 'windows' }], ...more,
})
export const facets = { data: { total: 6, projectTypes: ['recomp', 'port'], operatingSystems: ['windows', 'linux'], consoles: [{ id: 'n64', name: 'Nintendo 64', brand: 'Nintendo' }, { id: 'snes', name: 'Super Nintendo', brand: 'Nintendo' }] }, stale: false }

export const fakes = {
  'recomps:apps': apps, 'recomps:facets': facets, 'recomps:games': page([]), 'recomps:setSettings': null,
}

export const LIB = '/recomps/library', DISCOVER = '/recomps/discover'
export async function lib(d) { await d.go(LIB); await d.see(/Library/) }
export async function discover(d) { await d.go(DISCOVER); await d.see(/Cloud Garden/) }
// Opens a port's card menu (right click) in the library or Discover.
export async function menu(d, name) {
  await d.until(() => d.js(`const el=[...document.querySelectorAll('main [data-fav],main [data-app],main [data-focus-id]')].find(e=>t.shown(e)&&t.norm(e.textContent+' '+(e.getAttribute('aria-label')||'')+' '+(e.querySelector('img')?.alt||'')).includes(${JSON.stringify(name)}));if(!el)return false;el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,clientX:300,clientY:300}));return true`), `no card ${name}`)
  await d.until(() => d.dialog(), `no menu for ${name}`)
}
