// One case per GAMES feature row, for features-games.mjs. d is its driver; a case passes by not throwing.
import fs from 'node:fs'
import path from 'node:path'

const F = []
export default F
const t = (id, fn) => F.push([id, fn])
const sleep = ms => new Promise(r => setTimeout(r, ms))

const pic = n => `https://img.test/${n}.jpg`
const res = (title, site, n) => ({ title, url: `https://${site.toLowerCase()}.test/${n}`, image_url: pic(n), source_site: site, size: '4.2 GB', genre: 'Action' })
const ZETA = res('Zeta Quest', 'SteamRIP', 1)
const CATALOG = [ZETA, res('Zeta Quest', 'Kryoto', 2), res('Yonder Keep', 'GameBounty', 3),
  ...Array.from({ length: 80 }, (_, i) => res(`Filler Game ${String.fromCharCode(65 + i % 26)}${i}`, 'SteamRIP', 100 + i))]
const site = (name, count, over) => ({ site: name, count, crawling: false, complete: true, error: null, collectable: false, ...over })
const STATUS = [site('SteamRIP', 81), site('Kryoto', 1, { crawling: true, complete: false }), site('AnkerGames', 0, { collectable: true }), site('GameBounty', 1, { error: 'HTTP 503' })]
const META = {
  released: 'May 1, 2024', metacritic: 81, deck: 3, protondb: { tier: 'gold', total: 12 }, developers: ['Dev House'], publishers: ['Pub House'],
  features: ['Single-player'], genre: 'Action, Indie', description: 'A made up description.', about_html: '<p>About body text.</p>', requirements_min: '<p>Needs a potato.</p>',
  store_links: [{ store: 'Steam', url: 'https://store.test/1' }, { store: 'GOG', url: 'https://gog.test/1' }],
  screenshots: [pic(11), pic(12), pic(13)], cover_url: pic(1), background: pic(2),
}
const BROWSE = {
  'catalog:get': CATALOG, 'catalog:status': STATUS,
  'catalog:features': { features: [{ key: 'coop', label: 'Co-op' }, { key: 'vr', label: 'VR' }], ready: ['coop'], byUrl: { [ZETA.url]: ['coop'] } },
  'catalog:genres': { genres: [{ key: 'action', label: 'Action', count: 2 }, { key: 'other', label: 'Other', count: 1 }], byUrl: { [ZETA.url]: ['action'] } },
  'catalog:trending': [ZETA, res('Yonder Keep', 'GameBounty', 3)],
  'homepage:get': [{ site: 'SteamRIP', sections: [{ label: 'Latest uploads', games: CATALOG.slice(4, 34) }] }],
  'metadata:batchCovers': {}, 'metadata:fetch': META,
  'gamepage:get': { description: 'Page text', screenshots: [], download_links: [{ label: 'Pixeldrain', url: 'https://pixeldrain.com/u/x', host: 'pixeldrain.com' }, { label: 'Mega', url: 'https://mega.nz/x', host: 'mega.nz' }] },
  'search:query': [ZETA, res('Zeta Quest 2', 'Kryoto', 5)],
  'site:open': null, 'catalog:collect': null,
}
const mod = (n, over) => ({ id: `ts-${n}`, name: `Fake Mod ${n}`, author: 'Someone', description: 'Does things.', version: '1.0.0', page_url: `https://thunderstore.test/${n}`, thumbnail: null, downloads: 1500, rating: 5, created: '2024-01-01', updated: '2024-02-01', categories: ['Libraries'], source: 'thunderstore', installable: true, ...over })
const MODS = {
  'mods:search': { mods: [mod(1), mod(2, { installable: false, source: 'nexus' })], more: true, note: null, community: null },
  'mods:categories': ['Libraries', 'Suits'], 'mods:communities': [{ identifier: 'lethal-company', name: 'Lethal Company' }], 'mods:setCommunity': null, 'mods:openPage': null,
}
const popular = i => ({ id: `p${i}`, name: i ? `Popular Thing ${i}` : 'Lethal Company', cover: null, mods: 900, downloads: 100000, wiki: 'https://wiki.test', discord: 'https://discord.test', page: `https://thunderstore.test/c/${i}`, owned: i ? null : 'g0' })
const OVERVIEW = {
  mine: [{ id: 'g0', title: 'Lethal Company', cover_url: pic(0), community: 'lethal-company', nexus: null, mods: 4, on: 3, profile: 'Default', profiles: 3 },
    { id: 'g2', title: 'Hollow Lantern', cover_url: pic(2), community: 'hollow', nexus: null, mods: 0, on: 0, profile: 'Default', profiles: 1 }],
  popular: Array.from({ length: 30 }, (_, i) => popular(i)),
}
const dl = (id, status, over) => ({ id, game_id: `g${Number(id.slice(1)) + 8}`, url: 'https://files.test/a.zip', file_path: `C:/x/${id}.zip`, total_bytes: 2e9, downloaded_bytes: 5e8, status, error: null, started_at: '2026-01-01T00:00:00Z', ...over })

/* ---------- shortcuts that differ between the looks ---------- */
const spinner = d => d.js(`return !!document.querySelector('[aria-label=Loading]')||/Loading|Collecting|Getting/.test(document.querySelector('main').innerText)`)
const store = async (d, extra = {}, title = 'Zeta Quest') => {
  await d.go('/settings') // so the same game loads again
  d.fake({ ...BROWSE, ...extra })
  await d.go(`/unified/x?title=${encodeURIComponent(title)}`)
  await d.see(new RegExp(title))
}
// Opens a tab (Daylight) or fold-out section (Hat Trick) if it isn't open yet.
const open = async (d, name) => {
  const re = new RegExp(`^${name}`), sel = 'button[aria-expanded],button[aria-selected],button[aria-pressed],[role=tab]'
  await d.until(() => d.count(re, sel), `no ${name} section`)
  const is = await d.js(`return t.find(${JSON.stringify(re.source)},'',${JSON.stringify(sel)}).some(e=>['aria-expanded','aria-selected','aria-pressed'].some(a=>e.getAttribute(a)==='true'))`)
  if (!is) await d.click(re, { sel })
}
// Sections a look may show straight on the page instead.
const maybe = (d, name) => open(d, name).catch(() => {})
const game = async (d, id, section, extra = {}) => {
  d.fake({ 'metadata:fetch': META, ...extra })
  await d.go(`/game/${id}`)
  await d.see(/Back/)
  if (section) await open(d, section)
}
const uninstallArea = d => open(d, 'Files') // Hat Trick's first press opens the popup already armed
const search = async (d, q) => {
  await d.go('/search')
  await d.type(/^Search every site/, q, { enter: true })
}
const all = async (d, extra = {}, query = '') => {
  await d.go('/settings')
  d.fake({ ...BROWSE, ...extra })
  await d.go('/all' + query)
  await d.see(/Zeta Quest|No games match|Collecting games/)
}
// Hat Trick keeps the filters and site status behind a button, Daylight the status behind "Game sites".
const filters = async d => {
  if (d.ht) { if (!(await d.dialog())) await d.click(/^Filters/) } else if (!(await d.count(/Collect games$/))) await d.click(/^Game sites$/)
}
const shut = async d => { if (await d.dialog()) { await d.key('Escape'); await d.until(async () => !(await d.dialog()), 'Escape did not close the popup') } }
// Popup closes with Escape and with controller B, and each time focus goes back to what opened it.
const trapReturns = async (d, opener, name) => {
  for (const [how, shutIt] of [['Escape', () => d.key('Escape')], ['B', () => d.pad(1)]]) {
    await d.js(`t.find(${JSON.stringify(opener.source)})[0]?.focus()`)
    await d.click(opener)
    await d.until(() => d.dialog(), `${name} popup did not open`)
    await shutIt()
    await d.until(async () => !(await d.dialog()), `${name}: ${how} did not close it`)
    await d.until(async () => opener.test((await d.focused()).split('|')[0]), `${name}: focus not returned after ${how} (on ${await d.focused()})`, 1000)
  }
}

/* ---------- frame ---------- */
t('G1', async d => {
  await d.go('/settings')
  for (const [name, hash] of [['Library', /^\/library/], ['Mods', /^\/mods/], ['Downloads', /^\/downloads/], ['Settings', /^\/settings/]]) {
    await d.click(new RegExp(`^${name}( ?\\d+)?$`), { sel: 'a[href],nav button' })
    await d.until(async () => hash.test(await d.hash()), `${name} tab did not open`)
  }
})
t('G2', async d => {
  await d.go('/library')
  await d.pad(5)
  await d.until(async () => !(await d.hash()).startsWith('/library'), 'RB did nothing')
  await d.pad(4)
  await d.until(async () => (await d.hash()).startsWith('/library'), 'LB did not go back')
})
t('G3', async d => {
  await d.go('/library')
  await d.click(/^Recomps and Ports$/)
  await d.until(async () => (await d.hash()).startsWith('/recomps'), 'did not switch to Recomps and Ports')
  await d.click(/^Games$/)
  await d.until(async () => !(await d.hash()).startsWith('/recomps'), 'did not switch back to Games')
})
t('G4', async (d, { need }) => {
  d.fake({ 'window:minimize': true, 'window:maximize': true, 'window:close': true })
  await d.go('/library')
  need(/\b\d{1,2}:\d{2}\b/.test(await d.text()), 'no clock')
  for (const name of ['minimize', 'maximize', 'close']) {
    await d.click(new RegExp(`^${name}$`, 'i'))
    await d.called(`window:${name}`)
  }
  need(await d.js(`return [...document.querySelectorAll('*')].some(e=>getComputedStyle(e).webkitAppRegion==='drag')`), 'nothing drags the window')
})
t('G5', async d => {
  d.fake({ 'updater:download': null, 'updater:install': null, 'updater:check': null })
  await d.go('/library')
  await d.push(['updater:available', { version: '9.9.9', notes: '' }])
  await d.see(/9\.9\.9 is available/)
  await d.click(/^Update$/)
  await d.called('updater:download')
  await d.push(['updater:progress', 42])
  await d.see(/42%/)
  await d.push(['updater:error', 'disk full'])
  await d.see(/Update failed/)
  await d.push(['updater:ready'])
  await d.see(/Restart to install/)
  await d.click(/^Restart Now$/)
  await d.called('updater:install')
  await d.click(/^Later$/)
  await d.gone(/Restart to install/)
})
t('G6', async d => {
  await d.go('/library')
  await d.push(['mods:status', { gameId: 'g0', message: 'Installed Cool Mod from the website', link: true }])
  await d.see(/Installed Cool Mod from the website/)
  await d.gone(/Installed Cool Mod from the website/, 11000)
})
t('G7', async (d, { need }) => {
  await d.go('/library')
  await d.see(/Lethal Company/)
  if (!d.ht) await d.click(/^Grid view$/)
  const pick = n => d.js(`const b=[...document.querySelectorAll('main button')].filter(b=>b.querySelector('.ui-cover img'))[${n}];b?.focus();return b?.querySelector('.ui-cover img').src`)
  for (const n of [0, 1]) {
    const src = await pick(n)
    need(src, 'no cover to pick')
    await d.until(() => d.js(`return document.querySelector('.ui-behind img')?.src===${JSON.stringify(src)}`), 'the picked cover is not behind the app')
  }
})
t('G8', async (d, { need }) => {
  await d.go('/library')
  await d.see(/Lethal Company/)
  if (!d.ht) await d.click(/^Grid view$/)
  need(await d.js(`return document.querySelectorAll('main [data-fav]').length`) >= 16, 'no hearts on the tiles')
  need(await d.js(`return document.querySelectorAll('main img').length`) > 0, 'no covers')
  need(/Vault 9/.test(await d.js(`return document.querySelector('main').textContent+[...document.querySelectorAll('main [aria-label]')].map(e=>e.getAttribute('aria-label')).join()`)), 'the game without a cover is not named')
  const before = (await d.stored('splurge-favorites')).length
  await d.js(`document.querySelector('main [data-fav]').click()`)
  await d.until(async () => (await d.stored('splurge-favorites')).length !== before, 'heart did not change the favorites')
})
t('G9', async (d, { need }) => {
  await d.go('/settings')
  await d.go('/library')
  const s = await d.text()
  for (const w of ['Select', 'Back', 'Search', 'Favorite']) need(s.includes(w), `hint bar lacks ${w}`)
  await d.click(/^(B ?)?Back$/)
  await d.until(async () => (await d.hash()) === '/settings', 'Back hint did not go back')
  await d.click(/^(Y ?)?Search$/)
  await d.until(async () => (await d.hash()).startsWith('/search'), 'Search hint did not open search')
})

/* ---------- home and browse ---------- */
const browsePage = async (d, extra = {}) => {
  await d.go('/settings')
  d.fake({ ...BROWSE, ...extra })
  await d.reload() // drop results cached from before the fakes
  await d.go(d.ht ? '/browse' : '/')
}
// The store front: the Browse page in both looks.
const front = async (d, extra) => {
  await browsePage(d, extra)
  if (!d.ht) await d.go('/browse')
}
t('G10', async (d, { need }) => {
  await front(d)
  await d.see(/Zeta Quest/)
  need(await d.count(/View Game/), 'no featured block with View Game')
  const next = d.ht ? 'Yonder Keep' : 'Filler Game C2$' // Daylight's cards are the shelves; the ranked rows do not pick
  await d.until(() => d.count(new RegExp(next)), 'no second game')
  await d.js(`const el=t.find(${JSON.stringify(next)},'','button,a').find(e=>!e.closest('[aria-label="Featured game"]'));el.focus();el.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}))`)
  await d.until(() => d.js(`return [...document.querySelectorAll('h2,h1')].some(h=>h.textContent.startsWith(${JSON.stringify(next.replace('$', ''))}))`), 'featured block did not follow the selection')
  await d.click(/View Game/)
  await d.until(async () => (await d.hash()).startsWith('/unified/'), 'View Game did not open the game')
})
t('G11', async d => {
  await browsePage(d)
  if (!d.ht) { // design: Browse sorted by popularity is the trending list
    await d.go('/browse')
    await d.see(/best sellers/i)
    await d.see(/#1 ·/)
    return d.see(/Zeta Quest/)
  }
  await d.see(/Popular right now|Trending/i)
  await d.click(/See all/)
  await d.until(async () => /^\/(trending|all)/.test(await d.hash()), 'See all did not open the list')
})
t('G12', async (d, { need }) => {
  await front(d)
  await d.see(/New Releases/i)
  need(await d.count(/Filler Game/) > 8, 'new releases shelf is short')
  if (d.ht) return
  await d.click(/^See all/, { nth: 0 })
  await d.until(async () => (await d.hash()) === '/all', 'See all did not open All Games')
})
t('G13', async d => {
  await front(d)
  await d.see(/Latest uploads on SteamRIP/i)
  await d.click(/See all/, { nth: -1 })
  await d.until(async () => /^\/all\?site=SteamRIP/.test(await d.hash()), 'shelf See all did not filter All Games by site')
})
t('G14', async (d, { need }) => {
  await front(d)
  await d.until(() => d.count(/Filler Game/), 'no shelf games')
  const pos = () => d.js(`return [...document.querySelectorAll('main, main *')].reduce((n,e)=>n+e.scrollLeft,0)`)
  need(await d.count(/Scroll right|^Next|^›$|^More /i), 'no shelf arrows')
  const before = await pos()
  await d.click(/Scroll right|^Next|^›$|^More /i, { nth: -1 })
  await d.until(async () => (await pos()) > before, 'arrow did not scroll the shelf')
})
t('G15', async (d, { need }) => {
  await d.go('/settings') // so the lists are asked for again
  const names = ['Action', 'Adventure', 'Horror', 'RPG', 'Shooter', 'Simulation', 'Strategy', 'Racing', 'Sports', 'Indie', 'Open World', 'Survival']
  d.fake({ ...BROWSE, 'catalog:genres': { genres: names.map((label, i) => ({ key: label.toLowerCase().replace(' ', '-'), label, count: 20 - i })), byUrl: {} } })
  await d.go(d.ht ? '/browse' : '/categories')
  if (!d.ht) { // design: a genre picker with counts
    for (const c of names) await d.until(() => d.js(`return [...document.querySelectorAll('option')].some(o=>o.textContent.startsWith(${JSON.stringify(c + ' (')}))`), `no ${c} choice`)
    await d.choose(/^Showing$/, 'Action (')
    return d.until(async () => /action/.test(await d.hash()), 'choosing a category did nothing')
  }
  await d.until(() => d.count(/^Action/), 'no category buttons')
  for (const c of names) need(await d.count(new RegExp(`^${c}`)), `no ${c} button`)
  await d.click(/^Action/)
  await d.until(async () => /action/.test(await d.hash()), 'category button did nothing')
})
t('G16', async d => {
  await browsePage(d, { 'homepage:get': { __delay: 1500, value: BROWSE['homepage:get'] }, 'catalog:trending': { __delay: 1500, value: BROWSE['catalog:trending'] } })
  await d.until(() => spinner(d), 'no loading state', 1200)
  await d.see(d.ht ? /Zeta Quest/ : /Filler Game/, 6000) // Daylight Home leaves trending to Browse
  d.fake({ 'homepage:get': { __delay: 4000, value: [] }, 'catalog:trending': { __delay: 4000, value: [] } })
  await d.go('/library')
  await d.go(d.ht ? '/browse' : '/')
  await d.see(d.ht ? /Zeta Quest/ : /Filler Game/, 1000)
  if (d.ht) return
  await front(d, { 'homepage:get': { __delay: 1500, value: [] }, 'catalog:trending': { __delay: 1500, value: [] } })
  await d.until(() => spinner(d), 'no loading state on Browse', 1200)
})
t('G17', async d => {
  await browsePage(d, { 'homepage:get': [], 'catalog:trending': [], 'catalog:get': [] })
  await d.see(/Couldn't load any games\. Check your internet connection and try again\./)
  d.mark()
  await d.click(d.ht ? /^(Retry|Try again)$/ : /^Retry$/) // Daylight Home also lists failed downloads with "Try again"
  await d.called('homepage:get')
  if (d.ht) return
  await d.go('/browse')
  await d.see(/Couldn't load any games/)
  d.fake(BROWSE)
  await d.click(/^Retry$/)
  await d.see(/New releases[\s\S]*Zeta Quest|Zeta Quest[\s\S]*New releases/i)
})
t('G18', async d => {
  await d.go('/settings')
  d.fake({ 'library:getAll': { __delay: 1500, value: [] } })
  await d.go('/library')
  await d.until(() => d.js(`return !!document.querySelector('[aria-label=Loading]')||/Loading library/.test(document.body.innerText)`), 'no loading state', 1200)
  await d.see(/Your library is empty/, 6000)
})
t('G19', async d => {
  await d.go('/settings')
  d.fake({ ...BROWSE, 'library:getAll': [] })
  await d.go('/library')
  await d.see(/Your library is empty/)
  await d.click(/^Browse games$/i)
  await d.until(async () => /^\/(browse|search)/.test(await d.hash()), 'Browse games did not open browsing')
})

/* ---------- installed game ---------- */
t('G20', async (d, { need }) => {
  await d.go('/library')
  await game(d, 'g0', 'Files')
  need(/Lethal Company/.test(await d.text()), 'no title')
  need((await d.text()).includes(path.join('games', 'game0')), 'no folder path')
  await open(d, 'About')
  await d.see(/A made up description|Action/)
  await d.click(/^Back$/, { sel: 'main button' })
  await d.until(async () => (await d.hash()) === '/library', 'Back did not go back')
})
t('G21', async (d, { need }) => {
  await game(d, 'g9')
  await d.click(/^(Collection|In \d+ collections?)$/)
  await d.click(/^✓? ?Short ones/)
  await d.until(async () => (await d.stored('splurge-collections'))[1].games.length === 5, 'not added')
  await d.click(/^Close$/, { sel: '[role=dialog] button' })
  need(await d.count(/^In \d+ collections?$/), 'button does not show the count')
})
t('G22', async (d, { need }) => {
  await game(d, 'g0', null, { 'library:launch': null, 'library:exeChoices': { files: [{ path: 'C:/x/other.exe', name: 'other.exe', size: 1048576 }], reinstall: null }, 'dialog:selectFile': null })
  await d.click(/^play$/i)
  await d.called('library:launch', id => id === 'g0')
  await open(d, 'Files')
  await d.click(/^(Change Exe|Change program)$/)
  await d.until(async () => d.calls('dialog:selectFile').length || /Which file starts the game\?/.test(await d.text()), 'no way to pick another exe opened')
})
t('G23', async d => {
  await game(d, 'g0', 'Files', { 'folder:open': null })
  await d.click(/^(Browse Local Files|Open folder)$/)
  await d.called('folder:open', p => /game0$/.test(p))
})
t('G24', async (d, { need }) => {
  await game(d, 'g15', null, { 'library:uninstall': null, 'library:remove': null })
  await uninstallArea(d)
  await d.click(/^(Uninstall|Remove)$/)
  need(await d.count(/^Press again to delete$/), 'first press did not arm')
  need(!d.calls('library:uninstall').length && !d.calls('library:remove').length, 'first press already removed it')
  await d.until(async () => !(await d.count(/^Press again to delete$/)), 'did not disarm after 5 s', 6500)
  await d.click(/^(Uninstall|Remove)$/, { nth: -1 })
  await d.click(/^Press again to delete$/)
  await d.until(() => d.calls('library:uninstall').concat(d.calls('library:remove')).some(a => a[0] === 'g15'), 'second press did not delete')
  await d.until(async () => (await d.hash()) === '/library', 'did not return to the library')
})
const bare = { id: 'g13', title: 'Starbound Couriers', exe_path: null, install_path: 'C:/x', genre: 'Indie', added_at: '2026-01-01' }
t('G25', async d => {
  await game(d, 'g0', null, { 'library:launch': { __error: 'The exe is missing' } })
  await d.click(/^play$/i)
  await d.see(/The exe is missing/)
  await d.go('/library')
  d.fake({ 'library:get': bare, 'library:autoExe': { __delay: 1500, value: bare }, 'library:exeChoices': { files: [], reinstall: null } })
  await d.go('/game/g13')
  await d.see(/Finding the file that starts the game/)
})
t('G26', async d => {
  await d.go('/library') // the page only asks again when it opens
  const files = [{ path: 'C:/x/game.exe', name: 'game.exe', size: 5242880 }, { path: 'C:/x/setup.exe', name: 'setup.exe', size: 1048576, unlikely: true }]
  d.fake({ 'library:get': bare, 'library:autoExe': bare, 'library:exeChoices': { files, reinstall: 'd9' }, 'library:setExePath': { ...bare, exe_path: 'C:/x/game.exe' }, 'download:install': null, 'dialog:selectFile': null, 'metadata:fetch': META })
  await d.go('/game/g13')
  await d.see(/Which file starts the game\?/)
  await d.see(/Best guess/)
  await d.see(/setup or helper program/i)
  await d.see(/5(\.0)? MB/)
  await d.click(/^Browse files/)
  await d.called('dialog:selectFile')
  await d.click(/^Unpack and install$/)
  await d.called('download:install', id => id === 'd9')
  await d.click(/^game\.exe/)
  await d.called('library:setExePath', (id, p) => id === 'g13' && p === 'C:/x/game.exe')
})
t('G27', async (d, { need }) => {
  const section = d.ht ? 'Files' : 'Settings'
  await game(d, 'g1', section)
  await d.type(/^Launch options$/, '-windowed -dx11', { blur: true })
  await d.called('library:setOptions', (id, o) => id === 'g1' && o.launch_options === '-windowed -dx11')
  await d.reload()
  await game(d, 'g1', section)
  need((await d.value(/^Launch options$/)) === '-windowed -dx11', 'launch options not saved')
  if (!d.ht) await open(d, 'Files')
  need(/game\.exe/.test(await d.text()), 'exe path not shown')
})
t('G28', async d => {
  await d.go('/game/nope')
  await d.see(/Not in your library\./)
  d.fake(BROWSE)
  await d.click(/^Search for it$/)
  await d.until(async () => (await d.hash()).startsWith('/search'), 'Search for it did not open search')
})

/* ---------- store game ---------- */
t('G29', async (d, { need }) => {
  await d.go('/library')
  d.fake(BROWSE)
  await d.go('/unified/x?title=Zeta%20Quest')
  await d.see(/Zeta Quest/)
  need(await d.count(/^Download$/), 'no status button')
  await d.click(/^Back$/, { sel: 'main button' })
  await d.until(async () => (await d.hash()) === '/library', 'Back did not go back')
})
t('G30', async (d, { need }) => {
  await store(d, { 'download:auto': { __delay: 1500, value: null } })
  await d.click(/^Download$/)
  await d.see(/Finding fastest link/)
  const [info, sources] = await d.called('download:auto')
  need(info.title === 'Zeta Quest' && sources.length === 2, 'wrong download:auto arguments')
  const lib = [{ id: 'z1', title: 'Zeta Quest', exe_path: null, source_url: ZETA.url, added_at: '2026-01-01' }]
  for (const [status, label, over] of [['pending', /Queued/], ['paused', /Paused/], ['downloading', /Downloading[^]*25%/], ['error', /Try again/, { error: 'The server closed the link.' }]]) {
    await store(d, { 'library:getAll': lib, 'download:getAll': [dl('z9', status, { game_id: 'z1', ...over })] })
    await d.see(label)
  }
})
t('G31', async d => {
  const g = exe => [{ id: 'z1', title: 'Zeta Quest', exe_path: exe, source_url: ZETA.url, added_at: '2026-01-01' }]
  await store(d, { 'library:getAll': g(null), 'download:getAll': [dl('z9', 'completed', { game_id: 'z1', note: 'Unpacking…' })] })
  await d.see(/Installing…/)
  await store(d, { 'library:getAll': g(null), 'download:getAll': [dl('z9', 'completed', { game_id: 'z1' })] })
  await d.see(/Downloaded/)
  await store(d, { 'library:getAll': g('C:/x/z.exe'), 'library:get': g('C:/x/z.exe')[0], 'library:launch': null })
  await d.see(/Installed/)
  await d.click(/^play$/i)
  await d.called('library:launch', id => id === 'z1')
  await d.click(/^In your Library$/i)
  await d.until(async () => (await d.hash()) === '/game/z1', 'In your Library did not open the game')
})
t('G32', async d => {
  await store(d, { 'download:auto': null })
  await d.click(/^Download$/)
  await d.push(['download:status', { title: 'Zeta Quest', message: 'Nothing found on that host.' }])
  await d.see(/Nothing found on that host\./)
  await d.click(/^Open Downloads$/)
  await d.until(async () => (await d.hash()) === '/downloads', 'Open Downloads did nothing')
})
t('G33', async (d, { need }) => {
  await store(d)
  await maybe(d, 'About')
  await d.see(/Metacritic/)
  const s = await d.text()
  for (const w of [/May 1, 2024/, /Metacritic:? ?81/, /4\.2 GB/, /Deck Verified/i, /ProtonDB:? ?Gold/i]) need(w.test(s), `missing badge ${w.source}`)
  need(await d.count(/^(Collection|\+ Collection|In \d+ collections?)$/), 'no collection button')
  for (const [n, url] of [['Steam', 'https://store.test/1'], ['GOG', 'https://gog.test/1']]) {
    await d.click(new RegExp(`^${n} ↗$`))
    await d.called('site:open', u => u === url)
  }
})
t('G34', async (d, { need }) => {
  await store(d)
  await maybe(d, 'About')
  await d.see(/A made up description\./)
  const s = await d.text()
  for (const w of ['Indie', 'Dev House', 'Pub House', 'Single-player']) need(s.includes(w), `missing ${w}`)
})
t('G35', async d => {
  await store(d, { 'download:auto': null, 'download:start': null })
  await maybe(d, 'Files')
  await d.see(/Download Sources/i)
  await d.click(/^View on SteamRIP/)
  await d.called('site:open', u => u === ZETA.url)
  await d.click(/^Download$/, { sel: '.p-source button' })
  await d.called('download:auto', (info, s) => info.source_site === 'SteamRIP' && s.length === 1)
  await d.see(/Mirrors:/)
  await d.click(/^mega(\.nz)?$/i)
  await d.called('download:start', info => info.url === 'https://mega.nz/x')
  await d.reload()
  await store(d, { 'download:auto': null, 'gamepage:get': { download_links: [] } })
  await maybe(d, 'Files')
  await d.click(/^Download$/, { sel: '.p-source button' })
  await d.see(/No direct links found\./)
})
const pictures = async d => { await store(d); if (!(await d.count(/^Screenshot \d$/))) await maybe(d, 'Pictures'); if (!(await d.count(/^Screenshot \d$/))) await maybe(d, 'About') }
t('G36', async (d, { need }) => {
  await pictures(d)
  await d.until(async () => (await d.count(/^Screenshot \d$/)) === 3, 'no screenshot grid')
  await d.click(/^Screenshot 1$/)
  await d.see(/1 \/ 3/)
  await d.click(/^Next screenshot$/)
  await d.see(/2 \/ 3/)
  await d.key('ArrowRight')
  await d.see(/3 \/ 3/)
  await d.click(/^Previous screenshot$/)
  await d.see(/2 \/ 3/)
  await shut(d)
  need(true)
  await trapReturns(d, /^Screenshot 1$/, 'screenshot viewer')
})
t('G37', async d => {
  await store(d)
  await maybe(d, 'About')
  await d.see(/About This Game/i)
  await d.see(/About body text\./)
  await d.see(/System Requirements/i)
  await d.see(/Needs a potato\./)
})
t('G38', async d => {
  await store(d, { 'metadata:fetch': { __delay: 2500, value: { genre: 'Action' } }, 'gamepage:get': { __delay: 2500, value: {} } })
  if (d.ht) await maybe(d, 'About')
  await d.until(() => d.js(`return !!document.querySelector('main [aria-label=Loading],main [role=status]')||/Loading/.test(document.querySelector('main').innerText)`), 'no placeholder while loading', 1500)
  await d.go('/settings')
  d.fake({ 'catalog:get': [], 'search:query': [] })
  await d.go('/unified/x?title=Does%20Not%20Exist')
  await d.see(/Game not found\./)
  await d.click(/^Go home$/)
  await d.until(async () => (await d.hash()) === '/', 'Go home did nothing')
})

/* ---------- mods on a game ---------- */
const modPanel = async d => {
  await open(d, 'Mods')
  if (!(await d.count(/^Search mods for/, 'input'))) await d.click(/^Mods( \(\d+ installed\))?$/, { sel: '.p-game-mods button[aria-expanded]' })
  await d.until(() => d.count(/^Search mods for/, 'input'), 'mods did not open')
}
const mods = async (d, extra = {}, id = 'g0') => {
  await d.go('/library')
  await game(d, id, null, { ...MODS, ...extra })
  await modPanel(d)
}
const state = d => d.js(`return window.api.getInstalledMods('g0')`)
t('G39', async (d, { need }) => {
  await game(d, 'g0', null, MODS)
  await modPanel(d)
  await d.until(() => d.count(/^Mods.*\b4\b/), 'heading does not count the installed mods')
  await d.see(/BepInExPack/)
})
t('G40', async (d, { need }) => {
  await mods(d)
  await d.choose(/^Profile$/, 'Vanilla')
  await d.called('mods:profileSwitch', (g, p) => g === 'g0' && p === 'Vanilla')
  await d.click(/^New profile$/)
  await d.type(/^Profile name$/, 'Tested')
  await d.click(/^Save copy$/)
  await d.called('mods:profileCreate', (g, p) => p === 'Tested')
  await d.until(async () => (await d.value(/^Profile$/)) === 'Tested', 'new profile not shown')
  await d.click(/^New profile$/)
  await d.click(/^Cancel$/)
  need(!(await d.count(/^Profile name$/, 'input')), 'Cancel left the name box')
  await d.click(/^Delete profile$/)
  need(!d.calls('mods:profileDelete').length, 'first press deleted')
  await d.click(/^Press again to delete$/)
  await d.called('mods:profileDelete', (g, p) => p === 'Tested')
  await d.until(async () => (await d.value(/^Profile$/)) !== 'Tested', 'profile still shown')
  await d.choose(/^Profile$/, 'Default')
  await d.until(async () => (await state(d)).profile === 'Default', 'could not switch back')
})
t('G41', async d => {
  await mods(d, { 'mods:checkUpdates': {} })
  const now = await state(d), id = now.mods.find(m => !m.framework).id
  await d.click(/^Check for updates$/)
  await d.see(/All up to date/)
  d.fake({ 'mods:checkUpdates': { [id]: '2.0.0' }, 'mods:update': now })
  await d.click(/^All up to date$/)
  await d.click(/^Update all \(1\)$/)
  await d.called('mods:update', (g, ids) => g === 'g0' && ids.includes(id))
})
t('G42', async d => {
  await d.go('/library')
  await game(d, 'g0', null, MODS)
  const now = await state(d)
  d.fake({ 'mods:installed': { ...now, unused: [now.mods[1]], clashes: ['MoreSuits and HookLib both change a.dll'] }, 'mods:delete': now })
  await d.go('/library')
  await d.go('/game/g0')
  await modPanel(d)
  await d.see(/Nothing else needs/)
  await d.see(/both change a\.dll/)
  await d.click(/^Keep$/)
  await d.gone(/Nothing else needs/)
})
t('G43', async (d, { need }) => {
  await mods(d)
  const rows = () => d.js(`return document.querySelectorAll('.p-mod').length`)
  await d.until(async () => (await rows()) >= 3, 'installed mods not listed')
  await d.choose(/^Show$/, 'Name')
  need(/Load order/.test(await d.text()), 'no note that moving needs Load order')
  await d.choose(/^Show$/, 'Load order')
  await d.click(/^Info$/)
  await d.see(/Less/)
  await d.click(/^Page ↗$/)
  await d.called('mods:openPage')
  const off = async () => (await state(d)).mods.filter(m => !m.enabled).length
  const before = await off()
  await d.click(/^Turn off$/)
  await d.called('mods:toggle')
  await d.until(async () => (await off()) > before, 'Turn off did not save')
  await d.click(/^▼$|^Move down$/)
  await d.called('mods:move', (g, id, by) => by === 1)
  const n = await rows()
  await d.click(/^Delete$/, { nth: -1 })
  need(!d.calls('mods:delete').length, 'first press deleted')
  await d.click(/^(Press again|Again: removes ALL mods)$/)
  await d.until(async () => (await rows()) < n, 'mod not deleted')
})
t('G44', async d => {
  await mods(d)
  await d.type(/^Search mods for/, 'suits', { enter: true })
  await d.called('mods:search', (title, o) => o.query === 'suits')
  d.mark()
  await d.click(/^Search$/, { sel: '.p-mod-search button, .p-game-mods button' })
  await d.called('mods:search')
  await d.choose(/^Sort$/, 'Top rated')
  await d.called('mods:search', (title, o) => o.sort === 'rated' || o.sort === 'top')
  for (const s of ['Trending', 'Newest', 'Recently updated', 'Most downloaded']) await d.choose(/^Sort$/, s)
  await d.choose(/^Category$/, 'Suits')
  await d.called('mods:search', (title, o) => o.category === 'Suits')
  await d.choose(/^Thunderstore game$/, 'Lethal Company')
  await d.called('mods:setCommunity', (title, id) => id === 'lethal-company')
})
t('G45', async d => {
  await mods(d)
  await d.see(/Fake Mod 1/)
  d.fake({ 'mods:install': { __delay: 1200, value: await state(d) } })
  await d.click(/^Install$/)
  await d.see(/Working…/)
  await d.called('mods:install', (g, id) => g === 'g0' && id === 'ts-1')
  await sleep(1400)
  await d.click(/^Open page$/)
  await d.called('mods:openPage', u => u === 'https://thunderstore.test/2')
  d.mark()
  await d.click(/^Load more$/)
  await d.called('mods:search', (title, o) => o.page === 2)
  await store(d, { ...MODS, 'mods:search': { mods: [], more: false, note: null, community: null } })
  await maybe(d, 'Mods')
  if (!(await d.count(/^Search mods for/, 'input'))) await d.click(/^Mods$/, { sel: '.p-game-mods button[aria-expanded]' })
  await d.see(/Download the game first to install mods/)
  await d.see(/No mods fo/)
})

/* ---------- search and lists ---------- */
t('G46', async d => {
  await d.go('/settings')
  d.fake({ ...BROWSE, 'search:query': { __delay: 1000, value: BROWSE['search:query'] } })
  await d.go(d.ht ? '/browse' : '/search')
  await d.type(/^Search every site/, 'zeta', { enter: true })
  await d.see(/Searching…|Searching every site/)
  await d.called('search:query', q => q === 'zeta')
  await d.see(/Zeta Quest 2/, 5000)
})
t('G47', async d => {
  await d.go('/search')
  await d.see(/With a controller, select the box and press/)
})
t('G48', async d => {
  await d.go('/settings')
  d.fake({ ...BROWSE, 'search:query': { __delay: 1200, value: [] } })
  await search(d, 'qqqq')
  await d.see(/Searching every site…/)
  await d.see(/No results found for .qqqq./, 5000)
  d.fake({ 'search:query': { __error: 'offline' } })
  await d.type(/^Search every site/, 'wwww', { enter: true })
  await d.see(/Search failed, try again\./)
})
t('G49', async (d, { need }) => {
  const many = CATALOG.map((g, i) => ({ ...g, title: `Result ${i}` }))
  d.fake({ ...BROWSE, 'search:query': many })
  await search(d, 'result')
  await d.see(/83 games found/)
  const top = () => d.js(`return document.querySelector('main').scrollTop`)
  await d.js(`const m=document.querySelector('main');m.scrollTop=600;m.dispatchEvent(new Event('scroll'))`)
  await sleep(500)
  const at = await top()
  need(at > 100, 'results do not scroll')
  await d.js(`const m=document.querySelector('main').getBoundingClientRect();t.find('Result [0-9]','','main button,main a').find(e=>{const r=e.getBoundingClientRect();return r.top>m.top&&r.bottom<m.bottom}).click()`)
  await d.until(async () => (await d.hash()).startsWith('/unified/'), 'result did not open')
  await d.click(/^Back$/, { sel: 'main button' })
  await d.see(/83 games found/)
  need((await d.value(/^Search every site/)) === 'result', 'query lost after Back')
  await d.until(async () => Math.abs((await top()) - at) < 60, `scroll place lost (was ${at}, now ${await top()})`, 3000)
})
t('G50', async (d, { need }) => {
  await all(d)
  need(/All Games/i.test(await d.text()), 'no All Games heading')
  need(/still collecting from.*Kryoto/i.test(await d.text()), 'no still collecting note')
  await all(d, {}, '?genre=action')
  await d.see(/Action games/i)
  await all(d, { 'catalog:genres': { genres: [{ key: 'other', label: 'Other', count: 1 }], byUrl: { [ZETA.url]: ['other'] } } }, '?genre=other')
  await d.click(/^(Other categories|All categories)$/)
  await d.until(async () => !(await d.hash()).includes('genre=other'), 'no way back to the categories')
})
t('G51', async d => {
  await all(d)
  if (!d.ht) await filters(d) // Hat Trick shows site status on the page
  await d.see(/SteamRIP: 81/)
  await d.see(/Kryoto: 1 .*collecting…/)
  await d.see(/GameBounty: HTTP 503/)
  await d.click(/Collect games$/)
  await d.called('catalog:collect', s => s === 'AnkerGames')
  await shut(d)
})
t('G52', async d => {
  await all(d)
  if (!d.ht) await filters(d)
  await d.see(/block apps[^]*SteamRIP[^]*AnkerGames/i)
  await shut(d)
})
t('G53', async d => {
  await all(d)
  if (d.ht && !(await d.count(/^Filter (all )?games/, 'input'))) await filters(d)
  await d.type(/^Filter (all )?games/, 'yonder')
  await d.until(async () => !(await d.count(/Zeta Quest/, 'main button,main a')), 'name filter did not filter')
  await d.type(/^Filter (all )?games/, '')
  if (d.ht) await filters(d)
  await d.choose(/^(Site|from)$/, 'GameBounty')
  await shut(d)
  await d.until(async () => !(await d.count(/Zeta Quest/, 'main button,main a')), 'site dropdown did not filter')
  await d.see(/Yonder Keep/)
})
t('G54', async (d, { need }) => {
  await all(d)
  if (d.ht) {
    await filters(d)
    await d.see(/half an hour/)
    need(await d.count(/loading…/), 'no (loading…) on a list still coming')
    await d.click(/^Co-op/)
    need(await d.count(/✓ Co-op|^Co-op ✓/) || await d.count(/^Co-op/, '[aria-pressed=true]'), 'chosen filter not marked')
    await shut(d)
  } else {
    need(await d.js(`return [...document.querySelectorAll('option')].some(o=>/loading…/.test(o.textContent))`), 'no (loading…) on a list still coming')
    await d.choose(/^with$/, 'Co-op')
    await d.see(/half an hour/)
  }
  await d.until(async () => !(await d.count(/Yonder Keep/, 'main button,main a')), 'feature filter did not filter')
  if (d.ht) await filters(d)
  await d.click(/^Clear/)
  await shut(d)
  await d.see(/Yonder Keep/)
})
t('G55', async (d, { need }) => {
  await all(d)
  const n = () => d.js(`return document.querySelectorAll('main .grid > *').length`)
  need((await n()) <= 60, 'all games drawn at once')
  await d.js(`const m=document.querySelector('main');m.scrollTop=m.scrollHeight;m.dispatchEvent(new Event('scroll'))`)
  await d.until(async () => (await n()) > 60, 'scrolling did not load more')
  if (d.ht && !(await d.count(/^Filter (all )?games/, 'input'))) await filters(d)
  await d.type(/^Filter (all )?games/, 'zzzz')
  await shut(d)
  await d.see(/No games match that filter\./)
  await d.reload()
  await all(d, { 'catalog:get': [], 'catalog:status': [] })
  await d.see(/Collecting games from the sites/)
})
t('G56', async (d, { need }) => {
  await d.go('/settings')
  d.fake(BROWSE)
  await d.go('/trending')
  await d.see(/Zeta Quest/)
  await d.called('catalog:trending', n => n === 300)
  const s = await d.text()
  need(/SteamRIP|GameBounty/.test(s), 'no sites on the results')
  need(/(^|\s|#)1(\s|$)/.test(await d.js(`return document.querySelector('main .grid')?.innerText||document.querySelector('main').innerText`)), 'no rank')
})
t('G57', async d => {
  await d.go('/settings')
  d.fake({ ...BROWSE, 'catalog:trending': { __delay: 1500, value: [] } })
  await d.reload() // drop the cached list
  await d.go('/trending')
  await d.until(() => spinner(d), 'no spinner', 1200)
  await d.see(/Couldn't reach Steam's best-seller list right now\./, 5000)
})
t('G58', async (d, { need }) => {
  await d.go('/settings') // so the lists are asked for again
  d.fake(BROWSE)
  await d.go('/categories')
  if (d.ht) await d.until(() => d.count(/^Action ?2/), 'no category count')
  else await d.until(() => d.js(`return [...document.querySelectorAll('option')].some(o=>/Action \\(2\\)/.test(o.textContent))`), 'no category count')
  await d.go('/category/action')
  await d.until(async () => (await d.hash()) === '/all?genre=action', 'old link not redirected')
  await d.go('/settings')
  await d.reload()
  d.fake({ 'catalog:genres': { __delay: 3000, value: BROWSE['catalog:genres'] } })
  await d.go('/categories')
  await d.until(() => d.js(`return /Getting the category lists/.test(document.body.innerText)||!!document.querySelector('[aria-label=Loading]')`), 'nothing says the category lists are coming', 2000)
})

/* ---------- collections and favorites ---------- */
const coll = [{ id: 'c0', name: 'Co-op', color: '#c252ff', games: ['Lethal Company', 'Valheim', 'Hollow Lantern', 'Ashfall Tactics', 'Deep Orbit', 'Paper Kingdoms', 'Rustline Racing'].map((title, i) => ({ title, cover_url: pic(i), game_id: `g${i}` })) }]
const keep = async (d, key, value) => { await d.js(`localStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify(value))})`); await d.reload() }
const withCollections = async (d, route, value = coll) => { await keep(d, 'splurge-collections', value); await d.go(route) }
const nameBox = d => d.count(/^(Collection name|Name)$/, 'input')
t('G59', async d => {
  await d.go('/collections')
  await d.click(/New collection$/i, { sel: 'main button' })
  await d.until(() => nameBox(d), 'no name box')
  await d.key('Escape')
  await d.until(async () => !(await nameBox(d)), 'Escape did not cancel')
  await d.click(/New collection$/i, { sel: 'main button' })
  await d.type(/^(Collection name|Name)$/, 'Made by test', { enter: true })
  await d.until(async () => (await d.stored('splurge-collections')).some(c => c.name === 'Made by test'), 'collection not saved')
  await withCollections(d, '/collections', [])
  await d.see(/No collections yet/)
})
t('G60', async (d, { need }) => {
  await withCollections(d, '/collections')
  await d.see(/7 games/)
  const c = await d.js(`const b=t.find('Co-op','','main button,main a')[0];return {dot:[b,...b.querySelectorAll('*')].some(e=>/--(dot|c|colou?r)/.test(e.getAttribute('style')||'')||/dot/.test(e.className)),text:b.textContent,thumbs:b.querySelectorAll('img').length}`)
  need(c.dot, 'no colour dot')
  need(c.thumbs > 0 && c.thumbs <= 5, `${c.thumbs} thumbnails`)
  need(/\+2/.test(c.text), 'no +N')
})
t('G61', async (d, { need }) => {
  await withCollections(d, '/collections?id=c0')
  const saved = async () => (await d.stored('splurge-collections'))[0]
  await d.click(/^Change color$/)
  await d.click(/^Color /, { nth: 2 })
  await d.until(async () => (await saved()).color !== '#c252ff', 'colour not saved')
  await d.click(/^Co-op$/, { sel: '.p-collection-options button' })
  await d.type(/^Collection name$/, 'Renamed')
  await d.click(/^Cancel$/)
  need((await saved()).name === 'Co-op', 'Cancel renamed it')
  await d.click(/^Co-op$/, { sel: '.p-collection-options button' })
  await d.type(/^Collection name$/, 'Renamed')
  await d.click(/^Save$/)
  await d.until(async () => (await saved()).name === 'Renamed', 'rename not saved')
})
t('G62', async d => {
  d.fake({ 'search:query': [ZETA], 'metadata:batchCovers': {} })
  await withCollections(d, '/collections?id=c0')
  await d.click(/Add Games$/i)
  await d.until(() => d.dialog(), 'no popup')
  await d.type(/^Search for a game$/, 'zeta', { enter: true })
  await d.click(/\+ Add$/, { sel: '[role=dialog] button' })
  await d.until(async () => (await d.stored('splurge-collections'))[0].games.some(g => g.title === 'Zeta Quest'), 'not added')
  await d.see(/Added/)
  await d.click(/^Done$/)
  await d.until(async () => !(await d.dialog()), 'Done did not close')
  await trapReturns(d, /Add Games$/i, 'Add games')
})
t('G63', async (d, { need }) => {
  await withCollections(d, '/collections?id=c0')
  await d.click(/^Remove (Valheim from this collection|from this list)$/, d.ht ? {} : { nth: 0 })
  await d.until(async () => (await d.stored('splurge-collections'))[0].games.length === 6, 'game not removed')
  await d.click(/^Delete$/, { sel: '.p-collection-options button' })
  need((await d.stored('splurge-collections')).length === 1, 'first press deleted')
  await d.click(/^Press again to delete$/)
  await d.until(async () => !(await d.stored('splurge-collections')).length, 'collection not deleted')
  await withCollections(d, '/collections?id=c0', [{ ...coll[0], games: [] }])
  await d.see(/No games yet|This list is empty/)
})
const hearts = async d => (await d.stored('splurge-favorites')).length
t('G64', async d => {
  await d.go('/favorites')
  await d.see(/Lethal Company/)
  if (!d.ht) await d.click(/^Grid view$/)
  const before = await hearts(d)
  await d.js(`document.querySelector('main [data-fav]').click()`)
  await d.until(async () => (await hearts(d)) === before - 1, 'heart did not remove')
})
t('G65', async d => {
  d.fake(BROWSE)
  await keep(d, 'splurge-favorites', [])
  await d.go('/favorites')
  await d.see(/No favorites yet/)
  await d.click(/^Browse games$/i)
  await d.until(async () => /^\/(browse|search)/.test(await d.hash()), 'Browse games did nothing')
})

/* ---------- mods page ---------- */
const modsPage = async (d, extra = {}) => {
  await d.go('/settings')
  d.fake({ 'mods:overview': OVERVIEW, 'mods:checkUpdates': { 'ts-1': '2.0' }, 'mods:openPage': null, ...extra })
  await d.go('/mods')
  await d.see(/Lethal Company/)
}
t('G66', async (d, { need }) => {
  await modsPage(d, { 'mods:checkUpdates': { __delay: 1000, value: { 'ts-1': '2.0' } } })
  need(/\b4\b/.test(await d.text()), 'no mod count')
  await d.click(/^Check all for updates$/)
  await d.see(/Checking/)
  await d.see(/\d+ updates? ready/, 5000)
  await d.click(/^Mod settings$/)
  await d.until(async () => (await d.hash()).startsWith('/settings'), 'Mod settings did nothing')
  await modsPage(d, { 'mods:checkUpdates': {} })
  await d.click(/^Check all for updates$/)
  await d.see(/(All (mods )?|everything )up to date/i)
})
t('G67', async (d, { need }) => {
  await modsPage(d)
  const s = await d.text()
  for (const w of [/4/, /3 (of \d )?(turned )?on/, /Default/]) need(w.test(s), `modded game card lacks ${w.source}`)
  await d.click(/^Check all for updates$/)
  await d.see(/1 update/)
})
t('G68', async d => {
  await modsPage(d)
  await d.see(/Ready to mod/i)
  await d.see(/Hollow Lantern[^]*Thunderstore|Thunderstore[^]*Hollow Lantern/i)
  await modsPage(d, { 'mods:overview': { ...OVERVIEW, mine: [OVERVIEW.mine[0]] } })
  await d.see(/None of your other installed games/)
  await d.go('/settings')
  d.fake({ 'mods:overview': { ...OVERVIEW, mine: [] } })
  await d.go('/mods')
  await d.see(/Install a game first/)
})
t('G69', async (d, { need }) => {
  await modsPage(d)
  await d.click(d.ht ? /^Find popular games/ : /^Popular games for modding/)
  need(await d.count(/Show all 30 games/), 'no Show all')
  need(!/Popular Thing 29\b/.test(await d.text()), 'more than 24 shown at first')
  for (const [n, url] of [['Mods site', 'https://thunderstore.test/c/0'], ['Wiki', 'https://wiki.test'], ['Discord', 'https://discord.test']]) {
    await d.click(new RegExp(`^${n}`))
    await d.called('mods:openPage', u => u === url)
  }
  await d.click(/Show all 30 games/)
  await d.see(/Popular Thing 29\b/)
  await d.type(/^Find (a popular game|a moddable game|one of)/, 'zzzz')
  await d.see(/No popular game has that name|No game matches/)
  await d.type(/^Find (a popular game|a moddable game|one of)/, 'Thing 7')
  d.fake(BROWSE)
  await d.click(d.ht ? /Popular Thing 7/ : /^Find$/) // Daylight rows carry their own Find button
  await d.until(async () => (await d.hash()).startsWith('/search'), 'a game you do not own did not search')
})
t('G70', async d => {
  await d.go('/settings')
  d.fake({ 'mods:overview': { __delay: 1500, value: OVERVIEW } })
  await d.go('/mods')
  await d.until(async () => (await spinner(d)) || /Looking up/.test(await d.text()), 'no loading state', 1200)
  await d.see(/Nexus/, 5000)
  await d.go('/settings')
  d.fake({ 'mods:overview': { __error: 'Thunderstore is down' } })
  await d.go('/mods')
  await d.see(/Thunderstore is down/)
})

/* ---------- downloads ---------- */
const DLS = [dl('d0', 'downloading'), dl('d1', 'pending'), dl('d2', 'paused'), dl('d3', 'error', { error: 'The server closed the link.' }),
  dl('d4', 'completed', { ask: true, note: 'Ready to install?' }), dl('d5', 'completed', { note: 'Windows Defender flagged this file' }), dl('d6', 'completed', { note: 'Installed to your library' })]
const downloads = async (d, extra = {}) => {
  await d.go('/settings')
  d.fake({ 'download:getAll': DLS, 'download:pause': null, 'download:resume': null, 'download:cancel': null, 'downloads:clear': null, 'download:install': null, 'download:installAnyway': null, ...extra })
  await d.go('/downloads')
  await d.see(/Nightjar/)
}
t('G71', async (d, { need }) => {
  await downloads(d)
  await d.push(['download:progress', { downloadId: 'd0', downloaded: 5e8, total: 2e9, percent: 25 }])
  await sleep(1100)
  await d.push(['download:progress', { downloadId: 'd0', downloaded: 6e8, total: 2e9, percent: 30 }])
  await d.see(/30%/)
  const s = await d.text()
  for (const w of [/downloading/i, /queued|pending/i, /paused/i, /error|failed/i, /1\.9 GB/, /[KM]B\/s/, /left/]) need(w.test(s), `download row lacks ${w.source}`)
})
t('G72', async d => {
  await downloads(d)
  for (const [name, ch, id] of [['Pause', 'download:pause', 'd0'], ['Resume', 'download:resume', 'd2'], ['Cancel', 'download:cancel', 'd0'], ['Clear', 'downloads:clear', null]]) {
    await d.click(new RegExp(`^${name}$`))
    await d.called(ch, x => !id || x === id)
  }
})
t('G73', async d => {
  await downloads(d)
  for (const [name, ch, id] of [['Yes, install it', 'download:install', 'd4'], ['Delete it', 'download:cancel', 'd4'], ['Install anyway', 'download:installAnyway', 'd5']]) {
    await d.click(new RegExp(`^${name}$`))
    await d.called(ch, x => x === id)
  }
})
t('G74', async (d, { need }) => {
  await downloads(d)
  const color = re => d.js(`const e=[...document.querySelectorAll('main *')].filter(e=>/${re}/.test(e.textContent)).pop();return e&&(e.closest('[data-tone]')?.dataset.tone||getComputedStyle(e).color)`)
  need(await color('Installed to your') !== await color('Defender flagged'), 'good and bad notes look the same')
  await d.go('/settings')
  d.fake({ 'download:getAll': [] })
  await d.go('/downloads')
  await d.see(/No downloads|Nothing downloading/)
})

/* ---------- settings ---------- */
const settings = async (d, section) => {
  await d.go('/library')
  await d.go('/settings')
  const nav = 'main nav button,main nav a,main [role=tab]', re = new RegExp(`^${section}$`, 'i')
  if (await d.count(re, nav)) await d.click(re, { sel: nav })
}
t('G75', async (d, { need }) => {
  d.fake({ 'settings:drives': [{ path: 'Q:\\', label: 'Big drive (Q:)', games: 'Q:\\Games', free: 5e11, total: 1e12 }], 'dialog:selectFolder': 'Q:\\Picked' })
  await settings(d, 'Downloads')
  need(await d.js(`return t.find('^Download Location$','','input')[0]?.readOnly`), 'no read-only location box')
  await d.click(/Put games here$/)
  await d.called('settings:set', (k, v) => k === 'download_path' && v === 'Q:\\Games')
  await d.see(/Games go here/)
  await d.click(/^Browse$/, { sel: 'main button' })
  await d.until(async () => (await d.value(/^Download Location$/)) === 'Q:\\Picked', 'Browse did not set the folder')
  for (const n of ['1', '2', '3', '5']) await d.choose(/^Max Concurrent Downloads$/, n)
  await d.called('settings:set', (k, v) => k === 'max_concurrent_downloads' && v === '5')
})
t('G76', async (d, { need }) => {
  d.fake({ 'sites:list': [{ key: 'steamrip', name: 'SteamRIP', url: 'https://steamrip.test', custom: false }, { key: 'mine', name: 'My Site', url: 'https://mine.test', custom: true }], 'sites:add': { __delay: 1000, value: { ok: true, count: 12 } }, 'sites:remove': null })
  await settings(d, 'Game sites')
  need(/FMHY ⭐/.test(await d.text()), 'no FMHY mark')
  await d.click(/^Show games from SteamRIP$/)
  await d.called('settings:set', (k, v) => k === 'disabled_sites' && v.includes('SteamRIP'))
  await d.click(/^Remove$/)
  await d.called('sites:remove', k => k === 'mine')
  await d.type(/^Site address/, 'new.test')
  await d.type(/^Site name/, 'New', { enter: true })
  await d.see(/Checking…/)
  await d.called('sites:add', (u, n) => u === 'new.test' && n === 'New')
  await d.see(/\b12\b/, 5000)
})
t('G77', async (d, { need }) => {
  d.fake({ 'mods:links': null })
  await settings(d, 'Mods')
  const sw = 'main [role=switch],main input[type=checkbox]'
  const on = re => d.js(`const e=t.find(${JSON.stringify(re)},'',${JSON.stringify(sw)})[0];return e&&String(e.getAttribute('aria-checked')??e.checked)`)
  need(await on('install.*(need|depend)|depend') === 'true', 'dependency box not on by default')
  need(await on('Mod Manager|website') === 'false', 'mod links box not off by default')
  await d.type(/^Nexus Mods API key/, ' abc123 ', { blur: true })
  await d.called('settings:set', (k, v) => k === 'nexus_api_key' && v === 'abc123')
  await d.click(/install.*(need|depend)|depend/i, { sel: sw })
  await d.called('settings:set', (k, v) => k === 'mods_auto_deps' && v === '0')
  await d.click(/Mod Manager|website/i, { sel: sw })
  await d.called('mods:links', v => v === true)
})
t('G78', async d => {
  d.fake({ 'profile:export': { ok: true, path: 'C:\\x\\profile.json' }, 'profile:import': { ok: true, data: { favorites: ['Imported Game'], collections: [] } } })
  await settings(d, 'Profile')
  await d.click(/^Export Profile$/)
  await d.called('profile:export', x => Array.isArray(x.favorites) && Array.isArray(x.collections) && !!x.look)
  await d.see(/C:\\x\\profile\.json/)
  await d.click(/^Import Profile$/)
  await d.called('profile:import')
  await d.until(async () => (await d.stored('splurge-favorites'))[0] === 'Imported Game', 'favorites not imported')
})
t('G79', async d => {
  await settings(d, 'Downloads')
  await d.choose(/^Max Concurrent Downloads$/, '3')
  await d.see(/Settings saved/)
  await d.gone(/Settings saved/, 3500)
})

/* ---------- popups and controller ---------- */
const COLLECTION = /^(Collection|\+ Collection|In \d+ collections?)$/
t('G80', async (d, { need }) => {
  await game(d, 'g0')
  await d.click(COLLECTION)
  const rows = await d.js(`return [...t.top().querySelectorAll('[aria-pressed]')].map(b=>({dot:[b,...b.querySelectorAll('*')].some(e=>e.getAttribute('style')||/dot/.test(e.className)),on:b.getAttribute('aria-pressed'),mark:b.textContent.includes('✓')||!!b.querySelector('svg')}))`)
  need(rows.length === 4 && rows.every(r => r.dot), `rows ${JSON.stringify(rows)}`)
  need(rows.every(r => (r.on === 'true') === r.mark), 'checks do not match')
  await d.click(/New collection$/i, { sel: '[role=dialog] button' })
  await d.type(/^Collection name$/, 'From menu', { enter: true })
  await d.until(async () => (await d.stored('splurge-collections')).some(c => c.name === 'From menu' && c.games.length), 'not created with the game in it')
  await d.click(/^Close$/, { sel: '[role=dialog] button' })
  await trapReturns(d, COLLECTION, 'Collections')
  await keep(d, 'splurge-collections', [])
  await game(d, 'g0')
  await d.click(COLLECTION)
  await d.see(/No collections yet\./)
})
t('G81', async (d, { need }) => {
  await pictures(d)
  await d.click(/^Screenshot 2$/)
  need(await d.dialog() === 'Screenshot', 'no viewer')
  await d.see(/2 \/ 3 · Esc or Ⓑ to close/)
  await d.pad(15)
  await d.see(/3 \/ 3/)
  await d.pad(14)
  await d.see(/2 \/ 3/)
  await d.pad(1)
  await d.until(async () => !(await d.dialog()), 'B did not close it')
})
t('G82', async (d, { need }) => {
  d.fake({ 'ui-deck': true, 'folder:open': null, 'metadata:fetch': META })
  await d.reload()
  const at = () => d.js(`return document.querySelector('[role=dialog] h2')?.textContent`)
  const focused = () => d.js(`return document.activeElement.textContent`)
  const browse = async () => {
    await d.click(/^(Browse Local Files|Open folder)$/)
    await d.until(async () => (await d.dialog()) === 'Files' && !(await d.count(/Loading…/, '[role=dialog] p')), 'no file browser')
  }
  await game(d, 'g0', 'Files', { 'ui-deck': true, 'folder:open': null })
  await browse()
  const root = await at()
  fs.mkdirSync(path.join(root, 'Empty one'), { recursive: true })
  fs.writeFileSync(path.join(root, 'notes.txt'), 'x'.repeat(2048))
  await d.click(/^Close$/)
  await d.until(async () => !(await d.dialog()), 'Close did not close')

  await browse() // mouse
  await d.see(/game\.exe/)
  await d.see(/notes\.txt\s*2(\.0)? KB/)
  need(await d.count(/^Empty one/, '[role=dialog] [data-row] svg, [role=dialog] [data-row]'), 'no folder row')
  need(await d.js(`return [...document.querySelectorAll('[role=dialog] [data-row]')].every(r => r.querySelector('svg'))`), 'a row without an icon')
  await d.click(/^Open in File Manager$/)
  await d.called('folder:open', p => p === root)
  await d.click(/^Empty one/)
  await d.see(/Empty folder/)
  await d.click(/^\.\.$/)
  await d.until(async () => (await at()) === root, '.. did not go up')
  await d.click(/^Empty one/)
  await d.see(/Empty folder/)
  await d.esc()
  await d.until(async () => (await at()) === root, 'Escape did not go up')
  await d.esc()
  await d.until(async () => !(await d.dialog()), 'Escape did not close')

  await browse() // pad: folders come first, A opens, B goes up then closes
  need(/^Empty one/.test(await focused()), `first row not focused: ${await focused()}`)
  await d.pad(0)
  await d.see(/Empty folder/)
  need((await focused()) === '..', `".." not focused: ${await focused()}`)
  await d.pad(1)
  await d.until(async () => (await at()) === root, 'B did not go up')
  await d.pad(13)
  need(!/^Empty one/.test(await focused()), 'down did not move')
  await d.pad(1)
  await d.until(async () => !(await d.dialog()), 'B did not close')
})
t('G83', async (d, { need }) => {
  await d.go('/search')
  const box = () => d.js(`t.find('^Search every site','','input')[0].focus()`)
  const typed = () => d.value(/^Search every site/)
  await d.until(() => d.count(/^Search every site/, 'input'), 'no box')
  d.fake({ 'search:query': [] })
  await box()
  await d.pad(0)
  await d.until(async () => await d.dialog() === 'Keyboard', 'A did not open the keyboard')
  for (const k of [/^H$/i, /^I$/i, /^Space$/, /^X$/i]) await d.click(k, { sel: '[role=dialog] button' })
  await d.click(/Delete$/, { sel: '[role=dialog] button' })
  await d.pad(2)
  await d.click(/^Done$/)
  await d.until(async () => !(await d.dialog()), 'Done did not close')
  need(/^hi$/i.test(await typed()), `keyboard typed "${await typed()}"`)
  await box()
  await d.pad(0)
  await d.until(() => d.dialog(), 'did not reopen')
  await d.pad(1)
  await d.until(async () => !(await d.dialog()), 'B did not cancel')
  await box()
  await d.pad(0)
  await d.until(() => d.dialog(), 'did not reopen for Start')
  await d.pad(9)
  await d.until(async () => !(await d.dialog()), 'Start did not finish')
})
t('G84', async d => {
  await d.go('/settings')
  await d.go('/library')
  await d.pad(1)
  await d.until(async () => (await d.hash()) === '/settings', 'B did not go back')
  await game(d, 'g0')
  await d.js(`t.find(${JSON.stringify(COLLECTION.source)})[0].focus()`)
  await d.pad(0)
  await d.until(() => d.dialog(), 'A did not select')
  await d.pad(1)
  await d.until(async () => !(await d.dialog()), 'B did not close the popup')
})
t('G85', async d => {
  await d.go('/favorites')
  await d.see(/Lethal Company/)
  if (!d.ht) await d.click(/^Grid view$/)
  const n = await hearts(d)
  await d.js(`const h=document.querySelector('main [data-fav]');let e=h;while(e&&!(e!==h&&e.querySelector('button,a,[tabindex]')))e=e.parentElement;(h.closest('button,a,[tabindex]')!==h?h.closest('button,a,[tabindex]'):[...e.querySelectorAll('button,a,[tabindex]')].find(x=>x!==h)||h).focus()`)
  await d.pad(2)
  await d.until(async () => (await hearts(d)) === n - 1, 'X did not toggle the favorite')
  await d.pad(3)
  await d.until(async () => (await d.hash()).startsWith('/search'), 'Y did not open search')
  await d.pad(5)
  await d.until(async () => !(await d.hash()).startsWith('/search'), 'RB did nothing')
})
t('G86', async (d, { need }) => {
  await withCollections(d, '/collections?id=c0')
  await d.click(/^Delete$/, { sel: '.p-collection-options button' })
  need(await d.count(/^Press again to delete$/), 'not armed')
  await d.until(async () => !(await d.count(/^Press again to delete$/)), 'did not disarm after 5 s', 6500)
  need((await d.stored('splurge-collections')).length === 1, 'deleted by one press')
})
// Not a feature row: typed text survives a look change (both ways, so the run stays in its look).
t('LOOK', async (d, { need }) => {
  await d.go('/search')
  d.fake({ 'search:query': [ZETA] })
  await d.type(/^Search every site/, 'keep me', { enter: true })
  await d.see(/Zeta Quest/)
  await d.go('/settings')
  for (const name of d.ht ? ['Daylight', 'Hat Trick'] : ['Hat Trick', 'Daylight']) {
    await d.click(new RegExp(`^${name}$`), { sel: 'main button' })
    await sleep(500)
  }
  await d.go('/search')
  need((await d.value(/^Search every site/)) === 'keep me', 'typed text lost on look change')
})

/* ---------- things a review found lost ---------- */
t('FIX1', async (d, { need }) => {
  const gone = { id: 'g0', title: 'Zeta Quest', exe_path: 'C:/x/game.exe', install_path: null, added_at: '2026-01-01' }
  for (const page of ['game', 'store']) {
    d.mark()
    if (page === 'game') await game(d, 'g0', 'Mods', { ...MODS, 'library:get': gone, 'library:getAll': [gone] })
    else { await store(d, { ...MODS, 'library:getAll': [gone] }); await open(d, 'Mods') }
    await modPanel(d)
    need(!d.calls('mods:installed').length, `${page}: mod actions for a game that is not installed`)
  }
})
t('FIX2', async (d, { need }) => {
  if (!d.ht) return
  await game(d, 'g0', null)
  await d.js(`const o=Element.prototype.scrollIntoView;window.__n=0;Element.prototype.scrollIntoView=function(a){if(this.matches('.ht-opened'))window.__n++;return o.call(this,a)}`)
  await open(d, 'Files')
  await d.click(/^Change program$/)
  await sleep(500)
  need(await d.js(`return window.__n`) === 1, 'the open door scrolled again on redraw')
})
t('FIX4', async d => {
  await withCollections(d, '/collections?id=c0')
  await d.click(/^Delete$/, { sel: '.p-collection-options button' })
  await d.click(/^Press again to delete$/)
  if (!d.ht) await d.until(async () => (await d.hash()) === '/collections', 'did not go back to the lists')
  await d.see(/No collections yet/)
})
t('FIX5', async d => {
  d.fake({ ...BROWSE })
  await withCollections(d, '/collections?id=c0', [{ ...coll[0], games: [{ title: 'Lethal Company', unified_id: 'u1' }] }])
  await d.click(/Lethal Company/, { sel: 'main button,main a' })
  await d.until(async () => /^\/unified\/u1/.test(await d.hash()), 'a store entry opened the local game')
})
t('FIX6', async (d, { need }) => {
  if (d.ht) return
  await all(d)
  need(await d.count(/Collect games$/), 'Collect is hidden while a site has nothing')
})
t('FIX8', async (d, { need }) => {
  await mods(d)
  await d.type(/^Search mods for/, 'kept words')
  await open(d, 'Files')
  await open(d, 'Mods')
  need((await d.value(/^Search mods for/)) === 'kept words', 'mod search text lost')
})
t('FIX12', async (d, { need }) => {
  const [other, back] = d.ht ? ['daylight', 'Hat Trick'] : ['hattrick', 'Daylight']
  d.fake({ 'profile:import': { ok: true, data: { look: { look: other, theme: 'dark' } } } })
  await settings(d, 'Game sites')
  await d.type(/^Site address$/, 'half typed')
  if (!d.ht) {
    for (const name of ['Profile', 'Game sites']) await d.click(new RegExp(`^${name}$`), { sel: 'main nav button' })
    need((await d.value(/^Site address$/)) === 'half typed', 'typed site lost on section switch')
    await d.click(/^Profile$/, { sel: 'main nav button' })
  }
  await d.click(/^Import Profile$/)
  await d.see(/Profile imported/)
  await settings(d, 'Look')
  await d.click(new RegExp(`^${back}$`), { sel: 'main button' })
  await sleep(500)
})
