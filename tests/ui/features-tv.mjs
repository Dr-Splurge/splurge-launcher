// Every TV mode feature (T1-T16, R3 of features.md), with made-up data and the fake pad.
//   node tests/ui/features-tv.mjs [--look hattrick] [--only T1,T6] [--shots dir]
import { runFeatures } from './driver.mjs'
import { app, page, facets, fakes, release } from './features-ports.data.mjs'

const [A, B, X, Y, LB, RB, LT, RT, , START, , , UP, DOWN, LEFT, RIGHT] = Array.from({ length: 16 }, (_, i) => i)
const TV = '/recomps/tv', LIB = '/recomps/library'
const J = JSON.stringify
const answers = {
  ...fakes, 'recomps:shell': { fullscreen: false, tv: false, gameMode: false }, 'recomps:setFullscreen': null,
  'recomps:releases': page([release('r2', '2.0.0'), release('r1', '1.0.0')]),
}

const focusId = d => d.js(`const a=document.activeElement;return a.dataset.focusId||t.name(a)`)
// Waits for what the page shows, and says what it showed instead.
async function wait(d, get, test, what) {
  let now
  await d.until(async () => test(now = await get()), what).catch(() => { throw new Error(`${what}: ${now}`) })
}
const onFocus = (d, id) => wait(d, () => focusId(d), v => v === id, `focus is not ${id}`)
const focus = (d, sel) => d.until(() => d.js(`const el=document.querySelector(${J(sel)});if(!el)return false;el.focus();return true`), `no ${sel}`)
const all = (d, sel) => d.js(`return [...document.querySelectorAll(${J(sel)})].filter(e=>t.shown(e)).map(e=>t.norm(e.textContent))`)
const at = (d, hash) => d.until(async () => (await d.hash()) === hash, `not at ${hash}`)
const dialog = (d, re) => d.until(async () => re.test((await d.dialog()) || ''), `no popup ${re}`)
const noDialog = d => d.until(async () => !(await d.dialog()), 'popup still open')
const has = (d, sel) => d.until(() => d.js(`return !!document.querySelector(${J(sel)})`), `no ${sel}`)
const hints = d => all(d, '.tv-hint')

// By way of the library, so the page is opened fresh and not restored over the old one.
async function tv(d, path = '') {
  await d.go(LIB)
  await d.go(TV + path)
  await has(d, '.tv-tab')
}
// The real settings and library of the made-up profile, to answer with changes.
const own = (d, method) => d.js(`return await window.recomps.call(${J(method)})`)
async function prefs(d, window) {
  const s = await own(d, 'settings')
  d.fake({ 'recomps:settings': { ...s, ui: { ...s.ui, window: { ...s.ui?.window, ...window, tv: { offer: false, ...window.tv } } } } })
  await d.reload()
  d.mark()
}
async function library(d, change) {
  d.fake({ 'recomps:library': change(await own(d, 'library')) })
  await d.reload()
  d.mark()
}
const edit = (d, key, more) => library(d, list => list.map(e => (e.key === key ? { ...e, ...more } : e)))
const saved = (d, test) => d.called('recomps:setSettings', p => p.ui?.window && test(p.ui.window))
const job = (i, more = {}) => ({ id: `j${i}`, key: `port${i}`, name: 'Dino Valley', version: '1.0.0', kind: 'install', state: 'downloading', received: 40, total: 100, startedAt: Date.now(), ...more })
const pushJobs = (d, list) => d.push(['recomps:event', 'jobs', list])
async function appScreen(d, i, more = {}) {
  const e = (await own(d, 'library')).find(x => x.key === `port${i}`)
  d.fake({ 'recomps:app': { data: { entry: { ...e.app, ...more } }, stale: false } })
  await tv(d, `/app/${e.app.slug}`)
  await has(d, '.tv-title')
}

await runFeatures([
  ['T1', async d => {
    await d.go(LIB)
    d.mark()
    await d.go(TV)
    await d.called('recomps:setFullscreen', on => on === true)
    d.mark()
    await d.go(LIB)
    await d.called('recomps:setFullscreen', on => on === false)
  }],

  ['T2', async d => {
    await d.go(LIB)
    await d.click(/^TV( mode \(F11\))?$/)
    await at(d, TV)
    await d.key('F11')
    await at(d, LIB)
    await d.key('F11')
    await at(d, TV)
    await d.click(/^Leave TV mode$/, { sel: '.tv-leave' })
    await at(d, LIB)
    await d.key('F11')
    await at(d, TV)
    await d.pad(START)
    await d.click(/^Back to Games$/)
    await at(d, '/')
    await d.go(LIB)
    d.fake({ 'recomps:shell': { fullscreen: false, tv: false, gameMode: true } })
    await d.reload()
    await at(d, TV)
  }],

  ['T3', async (d, { need }) => {
    await prefs(d, { tv: { tabs: { order: ['snes', 'n64'], off: ['gamecube'] }, other: true } })
    await library(d, list => list.map(e => (e.key === 'port9' ? { ...e, app: { ...e.app, consoles: [] } } : e)))
    await tv(d)
    const tabs = await all(d, '.tv-tab')
    need(J(tabs) === J(['Home', 'All', 'Super Nintendo', 'Nintendo 64', 'Other', 'Playlists', 'Discover', 'Downloads', 'Settings']), `tabs are ${tabs}`)
    for (const name of tabs.slice(1)) {
      await d.pad(RB)
      await d.until(async () => (await all(d, '.tv-tab[aria-current=page]'))[0] === name, `${name} not highlighted`)
      need(await d.js(`const b=document.querySelector('.tv-tab[aria-current]').getBoundingClientRect(),l=document.querySelector('.tv-tablist').getBoundingClientRect();return b.left>=l.left-2&&b.right<=l.right+2&&b.top>=l.top-2&&b.bottom<=l.bottom+2`), `${name} tab is out of sight`)
    }
  }],

  ['T4', async (d, { need }) => {
    await tv(d)
    need(/^\d{1,2}[:.]\d\d/.test((await all(d, '.tv-clock'))[0] || ''), 'no clock')
    await pushJobs(d, [job(6)])
    await d.click(/^1 downloading$/)
    await at(d, `${TV}/downloads`)
    await d.see(/Dino Valley/)
    await d.go('/recomps/downloads')
    await d.see(/Dino Valley/)
  }],

  ['T5', async (d, { need }) => {
    await tv(d)
    await d.see(/Continue playing/)
    const rows = await d.js(`return [...document.querySelectorAll('section[data-row]')].map(s=>s.dataset.row)`)
    need(rows.indexOf('continue') === 0 && rows.includes('updates') && rows.includes('installed') && !rows.includes('pinned'), `rows are ${rows}`)
    await focus(d, '[data-focus-id="continue/port0"]')
    const hero = () => d.js(`return t.norm(document.querySelector('.tv-hero')?.textContent)`)
    await wait(d, hero, h => /Star Hopper 64.*Original Star Hopper 64.*Installed.*1\.5.*Played/.test(h), 'hero')
    await focus(d, '[data-focus-id="continue/port2"]')
    await d.until(async () => /Kart Parade.*Original Kart Parade/.test(await hero()), 'hero did not follow')
    d.fake({ 'recomps:apps': page([]), 'recomps:library': [] })
    await d.reload()
    await d.see(/Nothing here yet/)
    await d.click(/^Open Discover$/)
    await at(d, `${TV}/discover`)
  }],

  ['T6', async (d, { need }) => {
    await tv(d, '/all')
    await has(d, '.tv-tile')
    const names = () => all(d, '.tv-tile .tv-name')
    const first = await names()
    need(first[0] === 'Bomb Buddies' && first[1] === 'Dino Valley', `order: ${first.slice(0, 3)}`)
    await onFocus(d, 'library-name/port4')
    await d.pad(RT)
    await onFocus(d, 'library-name/port6')
    await d.pad(LT)
    await onFocus(d, 'library-name/port4')
    await d.pad(X)
    await dialog(d, /Sort by/)
    await d.click(/^Recently played/)
    await d.until(async () => (await names())[0] === 'Star Hopper 64', 'not sorted by last played')
    await tv(d, '/console/n64')
    await has(d, '.tv-tile')
    const n64 = await names()
    need(n64.length === 4 && n64.includes('Moonlit Castle') && !n64.includes('Temple of Echoes'), `n64: ${n64}`)
    d.fake({ 'recomps:library': [] })
    await d.reload()
    await tv(d, '/all')
    await d.see(/Apps you add from Discover show up here/)
  }],

  ['T7', async (d, { need }) => {
    await tv(d, '/playlists')
    await has(d, 'section[data-row=p2] .tv-tile')
    const titles = await all(d, '.tv-body h2')
    need(titles.includes('Couch night') && titles.includes('Favourites'), `rows: ${titles}`)
    d.fake({ 'recomps:playlists': [{ id: 'e', name: 'Later', kind: 'manual', keys: [] }] })
    await d.reload()
    await d.see(/Later.*Empty\./)
    d.fake({ 'recomps:playlists': [] })
    await d.reload()
    await d.see(/No playlists yet/)
  }],

  ['T8', async (d, { need }) => {
    await tv(d, '/discover')
    await has(d, 'input[aria-label=Search]')
    await has(d, '.tv-shelf .tv-tile')
    await d.pad(Y)
    await has(d, '.p-keyboard')
    await d.pad(B)
    await d.until(async () => !(await d.count(/./, '.p-keyboard button')), 'keyboard stays open')
    await d.click(/All consoles · Newest/)
    await dialog(d, /Console and sort/)
    const choices = await all(d, '[role=dialog] button')
    const order = ['Newest', 'Recently updated', 'Top rated', 'Name', 'All', 'Nintendo 64', 'Super Nintendo']
    need(J(choices.filter(c => order.includes(c))) === J(order), `choices: ${choices}`)
    d.fake({ 'recomps:apps': page([app(0), app(1)], { nextCursor: 'more', isDone: false }) })
    d.mark()
    await d.click(/^Top rated$/)
    await d.called('recomps:apps', q => q.sort === 'rating')
    await d.called('recomps:apps', q => q.cursor === 'more')
    await has(d, '.tv-grid .tv-tile')
    d.fake({ 'recomps:apps': page([app(0), app(1)]) }) // one page only from here, or it pages for ever
    d.mark()
    await d.click(/All consoles · Top rated/)
    await d.click(/^Super Nintendo$/)
    await d.called('recomps:apps', q => q.consoles === 'snes')
    await d.click(/^Clear$/)
    await has(d, '.tv-shelf')
    d.fake({ 'recomps:apps': page([]) })
    d.mark()
    await d.type(/Search/, 'zzz')
    await d.called('recomps:apps', q => q.search === 'zzz')
    await d.see(/Nothing matches/)
    await d.js(`document.querySelector("input[aria-label=Search]").focus()`)
    await d.pad(RIGHT) // with nothing found, the sort button is still in reach
    need(await d.js(`return document.activeElement.dataset.focusId === "panel"`), 'RIGHT does not reach Console and sort')
  }],

  ['T9', async (d, { need }) => {
    await appScreen(d, 0)
    await d.see(/Original Star Hopper 64 · Nintendo 64/)
    await d.see(/Installed 1\.0\.0 · .*Played /)
    await d.see(/Star Hopper 64 is a made-up port/)
    await has(d, '.tv-app-pic')
    await has(d, '.tv-app-info .ui-rating')
    const main = re => d.until(() => d.count(re, '[data-tv-main] button'), `no ${re} button`)
    await main(/^Play$/)
    d.fake({ 'recomps:play': { ok: true } })
    await d.click(/^Play$/, { sel: '[data-tv-main] button' })
    await d.called('recomps:play', k => k === 'port0')
    await appScreen(d, 1)
    await main(/^Update/)
    await main(/^Play$/)
    await edit(d, 'port0', { running: true, withdrawn: 'It was broken.' })
    await appScreen(d, 0)
    await main(/Stop|Running/)
    await d.see(/The installed version was withdrawn: It was broken\./)
    d.fake({ 'recomps:app': { data: { entry: app(3) }, stale: false } })
    await tv(d, '/app/cloud-garden')
    await main(/^Get/)
  }],

  ['T10', async (d, { need, sleep }) => {
    await edit(d, 'port0', { mods: [{ id: 'm1', name: 'Sharper textures', version: '1.0', enabled: true, files: [] }] })
    d.fake({ 'recomps:uninstallInfo': { dir: 'C:\\made-up', bytes: 1000, saves: [] }, 'recomps:uninstall': null, 'recomps:saves': { known: false, places: [], suggestions: [], backups: [], sync: 'off' }, 'recomps:mods': { items: [], more: false }, 'recomps:setup': { slots: [], off: false }, 'recomps:setMeta': null, 'recomps:remove': null, 'recomps:programs': ['one.exe', 'two.exe'], 'recomps:setProgram': null })
    await appScreen(d, 0)
    const options = await all(d, '.tv-option')
    need(J(options) === J(['Choose version', 'Playlists', 'Saves', 'Mods', 'Setup', 'Launch program', 'Pin to Home', 'Hide', 'Uninstall']), `options: ${options}`)
    for (const id of ['versions', 'saves', 'mods', 'setup', 'uninstall']) {
      await focus(d, `[data-focus-id=${id}]`)
      await d.pad(A)
      await has(d, '[data-part]')
      await d.until(() => d.js(`return !!document.querySelector('[data-part]')?.contains(document.activeElement)`), `${id}: focus not in the part`)
      await d.pad(B)
      await onFocus(d, id)
    }
    await d.click(/^Uninstall$/, { sel: '.tv-option' })
    await d.see(/Uninstall Star Hopper 64\?/)
    await d.until(async () => (await focusId(d)) === 'Cancel', 'Cancel is not focused')
    await d.pad(RIGHT)
    await onFocus(d, 'Hold to uninstall')
    await d.pad(A)
    await sleep(1700)
    need(!d.calls('recomps:uninstall').length, 'a tap uninstalled')
    await d.js(`window.__pad.buttons[0].pressed=true`)
    await sleep(2100)
    await d.js(`window.__pad.buttons[0].pressed=false`)
    await d.called('recomps:uninstall', k => k === 'port0')
    await d.click(/^Playlists$/, { sel: '.tv-option' })
    await dialog(d, /Playlists/)
    await d.pad(B)
    await noDialog(d)
    await d.click(/^Launch program$/)
    await d.click(/^two\.exe/)
    await d.called('recomps:setProgram', (k, exe) => k === 'port0' && exe === 'two.exe')
    await d.click(/^Pin to Home$/)
    await saved(d, w => J(w.tv.pinned) === '["port0"]')
    await d.see(/Unpin from Home/)
    await d.click(/^Hide$/)
    await d.called('recomps:setMeta', (k, m) => k === 'port0' && m.hidden === true)
    await appScreen(d, 6)
    await d.click(/^Remove from library$/)
    await dialog(d, /Remove Dino Valley\?/)
    await d.click(/^Remove$/)
    await d.called('recomps:remove', k => k === 'port6')
    await edit(d, 'port0', { hidden: true })
    await appScreen(d, 0)
    need(await d.count(/^Unhide$/, '.tv-option'), 'no Unhide')
    d.fake({ 'recomps:app': { data: { entry: app(3) }, stale: false } })
    await tv(d, '/app/cloud-garden')
    await d.until(() => d.count(/^Hide from Discover$/, '.tv-option'), 'no Hide from Discover')
  }],

  ['T11', async (d, { need }) => {
    await edit(d, 'port2', { running: true })
    await tv(d, '/all')
    await has(d, '.tv-tile')
    const badge = key => d.js(`return document.querySelector('[data-focus-id$="/${key}"] .tv-badge')?.textContent||''`)
    for (const [key, text] of [['port0', 'Installed'], ['port1', 'Update'], ['port2', 'Running'], ['port6', '']]) need((await badge(key)) === text, `${key} badge: ${await badge(key)}`)
    await pushJobs(d, [job(6)])
    await has(d, '[data-focus-id$="/port6"] [aria-label="Installing Dino Valley"]')
    await tv(d)
    await focus(d, '[data-focus-id="continue/port0"]')
    await d.until(async () => (await hints(d)).includes('XPin'), 'no X Pin hint on Home')
    await d.pad(X)
    await saved(d, w => J(w.tv.pinned) === '["port0"]')
    await has(d, 'section[data-row=pinned] [data-focus-id="pinned/port0"]')
    await focus(d, '[data-focus-id="pinned/port0"]')
    await d.pad(X)
    await saved(d, w => J(w.tv.pinned) === '[]')
    await prefs(d, { tv: { pinned: Array.from({ length: 50 }, (_, i) => `other${i}`) } })
    await appScreen(d, 0)
    await d.pad(X)
    await saved(d, w => w.tv.pinned.length === 50 && w.tv.pinned[49] === 'port0')
  }],

  ['T12', async (d, { need }) => {
    await tv(d, '/settings')
    await has(d, '[data-focus-id=size]')
    const value = id => d.js(`return t.norm(document.querySelector('[data-focus-id="${id}"] .tv-soft')?.textContent)`)
    const step = async (id, to) => {
      await focus(d, `[data-focus-id="${id}"]`)
      await d.pad(A)
      await wait(d, () => value(id), v => v === to, `${id} is not ${to}`)
    }
    const size = () => d.js(`return parseFloat(getComputedStyle(document.documentElement).fontSize)`)
    const before = await size()
    need((await value('size')) === 'Automatic', 'size does not start Automatic')
    for (const v of ['80%', '90%', '110%', '120%', '140%', '160%']) await step('size', v)
    need((await size()) > before * 1.4, 'size not applied')
    await step('size', 'Automatic')
    // sounds: count the tones made by a move
    await d.js(`window.__tones=0;const real=AudioContext.prototype.createOscillator;AudioContext.prototype.createOscillator=function(){window.__tones++;return real.call(this)}`)
    const tones = async () => { await d.js(`window.__tones=0`); await d.pad(DOWN); await d.pad(UP); return d.js(`return window.__tones`) }
    const was = await value('sounds')
    const loud = await tones()
    await step('sounds', was === 'On' ? 'Off' : 'On')
    const other = await tones()
    need(was === 'On' ? loud > 0 && !other : !loud && other > 0, `sounds ${was}: ${loud} tones, then ${other}`)
    await step('motion', 'On')
    need(await d.js(`return document.documentElement.classList.contains('reduce-motion')`), 'motion not reduced')
    await step('start', 'Always')
    await step('start', 'Never')
    await step('after', 'Open Downloads')
    await step('other', 'Own tab')
    await step('swap', 'On')
    // swapped: B is now the button that selects
    await focus(d, '[data-focus-id="tab-n64"]')
    await d.pad(B)
    await wait(d, () => value('tab-n64'), v => v === 'Hidden', 'swapped B does not select')
    need(!(await all(d, '.tv-tab')).includes('Nintendo 64'), 'hidden tab still there')
    const names = () => d.js(`return [...document.querySelectorAll('[data-focus-id^="tab-"]')].map(e=>e.dataset.focusId)`)
    const order = await names()
    await d.click(new RegExp(`^Move .* earlier$`), { nth: 1 })
    await d.until(async () => J(await names()) === J([order[1], order[0], ...order.slice(2)]), 'console not moved earlier')
    await saved(d, w => w.sounds === (was !== 'On') && w.swapAB && w.tv.start === 'never' && w.tv.afterGet === 'downloads' && w.tv.other === true && w.tv.tabs.off.includes('n64'))
    for (const [name, to] of [[/^Leave TV mode$/, LIB], [/^Back to Games$/, '/'], [/^All settings/, '/recomps/settings']]) {
      await tv(d, '/settings')
      await d.click(name, { sel: '.tv-setting' })
      await at(d, to)
    }
    await prefs(d, { tv: { afterGet: 'downloads' } })
    d.fake({ 'recomps:app': { data: { entry: app(3) }, stale: false }, 'recomps:install': { ok: true } })
    await tv(d, '/app/cloud-garden')
    await has(d, '.tv-title')
    await pushJobs(d, [job(3, { key: 'cat3', name: 'Cloud Garden' })])
    await at(d, `${TV}/downloads`)
  }],

  ['T13', async (d, { need }) => {
    await tv(d)
    const menu = async () => { await d.pad(START); await dialog(d, /TV mode/) }
    await menu()
    const items = await all(d, '[role=dialog] button')
    for (const i of ['Jump to console…', 'Leave TV mode', 'Back to Games', 'TV settings']) need(items.includes(i), `menu: ${items}`)
    await d.click(/^Jump to console/)
    await dialog(d, /Jump to console/)
    await d.click(/^Super Nintendo$/)
    await at(d, `${TV}/console/snes`)
    await menu()
    await d.click(/^TV settings$/)
    await at(d, `${TV}/settings`)
    await menu()
    await d.click(/^Leave TV mode$/, { sel: '[role=dialog] button' })
    await at(d, LIB)
    const offer = async () => {
      await prefs(d, { tv: { offer: true } })
      await d.go(LIB)
      await d.see(/Library/)
      await d.pad(DOWN)
      await d.pad(A)
      await dialog(d, /Switch to TV mode\?/)
    }
    await offer()
    await d.click(/^Not now$/)
    await noDialog(d)
    await offer()
    await d.click(/^TV mode$/, { sel: '[role=dialog] button' })
    await at(d, TV)
    await d.go(LIB)
    await offer()
    await d.click(/^Don't ask again$/)
    await saved(d, w => w.tv.offer === false)
  }],

  ['T14', async (d, { need }) => {
    await tv(d)
    await has(d, '[data-focus-id="installed/port5"]')
    await onFocus(d, 'continue/port0')
    await d.pad(RIGHT)
    await d.pad(RIGHT)
    await onFocus(d, 'continue/port2')
    await d.pad(DOWN)
    await d.until(async () => (await focusId(d)).startsWith('updates/'), 'not on the next row')
    await d.pad(UP)
    await onFocus(d, 'continue/port2')
    await d.pad(RB)
    await at(d, `${TV}/all`)
    await d.pad(LB)
    await onFocus(d, 'continue/port2')
    await d.pad(A)
    await at(d, `${TV}/app/kart-parade`)
    await d.until(() => d.js(`return !!document.activeElement.closest('[data-tv-main]')`), 'app screen does not start on the big button')
    await d.pad(B)
    await onFocus(d, 'continue/port2')
  }],

  ['T15', async (d, { need }) => {
    const hint = (...want) => wait(d, () => hints(d), h => J(h) === J(want), 'hints')
    await tv(d)
    await focus(d, '[data-focus-id="continue/port0"]')
    await hint('MenuMenu', 'LBRBTabs', 'LTRTJump', 'XPin', 'YSearch', 'BMenu', 'ASelect')
    await d.pad(RT)
    await d.until(async () => (await focusId(d)).startsWith('updates/'), 'RT did not go a row down')
    await d.pad(LT)
    await d.until(async () => (await focusId(d)).startsWith('continue/'), 'LT did not go a row up')
    await d.pad(B)
    await dialog(d, /TV mode/)
    await hint('ASelect', 'BClose')
    await d.pad(RB)
    need((await d.hash()) === TV, 'RB left the page under a popup')
    await d.pad(B)
    await noDialog(d)
    await d.pad(START)
    await dialog(d, /TV mode/)
    await d.pad(B)
    await noDialog(d)
    await d.pad(RB)
    await at(d, `${TV}/all`)
    await wait(d, () => hints(d), h => h.includes('XSort') && h.includes('BHome'), 'hints on All')
    await d.pad(B)
    await at(d, TV)
    await d.pad(A)
    await d.until(async () => (await d.hash()).startsWith(`${TV}/app/`), 'A did not open the app')
    await d.until(async () => (await hints(d)).includes('BBack'), 'no Back hint')
    await d.pad(B)
    await at(d, TV)
    await d.pad(Y)
    await at(d, `${TV}/discover`)
    await has(d, '.p-keyboard')
  }],

  ['T16', async (d, { need }) => {
    const shows = (...want) => wait(d, () => hints(d), h => want.every(w => h.includes(w)), `no ${want} hint`)
    await tv(d)
    await d.js(`window.__pad.id='054c-0ce6-DualSense'`)
    await shows('L1R1Tabs', '○Menu', '✕Select', '△Search')
    await d.js(`window.__pad.id='057e-2009-Pro Controller'`)
    await shows('LRTabs', 'AMenu', 'BSelect', 'XSearch')
    await prefs(d, { swapAB: true })
    await tv(d)
    await shows('AMenu', 'BSelect')
    await prefs(d, { binds: { 3: 4, 4: 3 } })
    await tv(d)
    await shows('LBSearch', 'YRBTabs')
    await d.pad(LB)
    await at(d, `${TV}/discover`)
  }],

  ['R3', async (d, { need }) => {
    await edit(d, 'port2', { running: true })
    for (const path of ['', '/all', '/playlists']) {
      await tv(d, path)
      await has(d, '.tv-tile .ui-rating-word')
      const bad = await d.js(`return [...document.querySelectorAll('.tv-tile')].filter(e=>t.shown(e)).flatMap(e=>{
        const box=s=>e.querySelector(s)?.getBoundingClientRect(),name=box('.tv-name'),word=box('.ui-rating-word'),badge=box('.tv-badge'),id=e.dataset.focusId,out=[]
        if(!word||word.top<name.bottom-2)out.push(id+' rating not under the name')
        else if(Math.abs(word.left-name.left-parseFloat(getComputedStyle(e.querySelector('.tv-name')).paddingLeft))>3)out.push(id+' rating not lined up')
        if(badge&&badge.left<name.right&&badge.right>name.left&&badge.top<name.bottom&&badge.bottom>name.top)out.push(id+' badge covers the name')
        return out})`)
      need(!bad.length, bad.slice(0, 3).join('; '))
    }
  }],

  // Past the end of a long list the focus stays on the last port.
  ['END', async (d, { need }) => {
    await library(d, list => Array.from({ length: 200 }, (_, i) => ({ ...list[6], key: `n${i}`, name: `Port ${String(i).padStart(3, '0')}` })))
    await tv(d, '/all')
    await has(d, '.tv-tile')
    for (let i = 0; i < 80 && (await focusId(d)) !== 'library-name/n199'; i++) await d.pad(RT)
    for (const [name, b] of [['right', RIGHT], ['down', DOWN], ['down again', DOWN], ['RT', RT]]) {
      await d.pad(b)
      await wait(d, () => focusId(d), v => v === 'library-name/n199', `after ${name} focus is not the last port`)
    }
    need(await d.js(`const r=document.activeElement.getBoundingClientRect(),b=document.querySelector('.tv-body').getBoundingClientRect();return r.top>=b.top-2&&r.bottom<=b.bottom+2`), 'the last port is out of sight')
    need(await d.js(`let e=document.querySelector('.tv-scroll').parentElement;for(;e;e=e.parentElement)if(e.scrollTop&&!/(auto|scroll)/.test(getComputedStyle(e).overflowY))return false;return true`), 'something that should not scroll was scrolled')
  }],
], { fakes: answers })
