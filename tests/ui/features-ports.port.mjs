// P36-P52 and R4: the port page, game group and developer page.
import { app, apps, page, release, DISCOVER, LIB } from './features-ports.data.mjs'

const full = app(0, {
  launcher: { mods: { sources: [{ sourceUrl: 'https://thunderstore.io/c/test/' }] } },
  reviewCount: 10, reportIssues: 3, reportMinor: 2, reportBroken: 1,
})
const detail = (entry = full, more = {}) => ({
  data: { entry, project: { repository: 'https://example.invalid/repo', website: 'https://example.invalid/site' }, games: entry.games, withdrawn: [], ...more },
  stale: false,
})
const report = (id, result, body) => ({ id, author: `Player ${id}`, createdAt: Date.now() - 1e7, result, body, version: '1.0.0', platform: 'windows' })
const mod = { id: 'Tester-Hats', provider: 'thunderstore', name: 'More Hats', author: 'Tester', version: '1.0.0', web: 'https://example.invalid/mod' }
const saveState = { known: true, places: [{ path: 'C:\\made-up\\saves', from: 'user', exists: true }], suggestions: ['C:\\made-up\\found'], sync: 'off', backups: [{ id: 'b1', key: 'port0', at: Date.now() - 1e7, bytes: 2048, files: 2, why: 'manual', os: 'windows', from: 'here' }] }
const fakes = {
  'recomps:app': detail(), 'recomps:releases': page([release('r2', '2.0.0'), release('r1', '1.0.0'), release('r0', '0.1.0', { state: 'unverified' })]),
  'recomps:readme': { data: { markdown: 'Made-up readme text.' }, stale: false },
  'recomps:reviews': page([report('1', 'runs', 'Works a treat.'), report('2', 'broken', 'Black screen.')]),
  'recomps:uninstallInfo': { bytes: 1234, dir: 'C:\\made-up', saves: [] }, 'recomps:portSettings': [
    { id: 'wide', label: 'Widescreen', kind: 'switch', value: false, initial: false },
    { id: 'res', label: 'Resolution', kind: 'choice', value: '1', initial: '1', options: [{ value: '1', label: 'Native' }, { value: '2', label: 'Double' }] },
  ],
  'recomps:saves': saveState, 'recomps:launcherSkip': null,
  'recomps:mods': { items: [mod], total: 1, more: false },
  'recomps:game': { data: { game: { slug: 'original-0', title: 'Original Star Hopper 64', description: 'A made-up original.', genres: ['Racing'] }, apps: [app(0), app(1)] }, stale: false },
  'recomps:developer': { data: { name: 'Test Developer', bio: 'Makes made-up ports.', verified: true, links: [{ label: 'Home page', url: 'https://example.invalid/dev' }] } },
}
const writes = ['play', 'add', 'install', 'setEntry', 'setMeta', 'setPortSetting', 'installMod', 'toggleMod', 'removeMod', 'checkMods', 'backupNow', 'restoreBackup', 'deleteBackup',
  'pickSavePlace', 'approveSavePlace', 'removeSavePlace', 'setSavesOff', 'openFolder', 'openLink', 'rename', 'uninstall', 'remove', 'setup']
for (const w of writes) fakes[`recomps:${w}`] = null
fakes['recomps:install'] = fakes['recomps:installMod'] = { ok: true }
fakes['recomps:play'] = { ok: true }
fakes['recomps:setup'] = { slots: [], off: false }
fakes['recomps:backupNow'] = true
fakes['recomps:restoreBackup'] = { replaced: 2 }

// The tab, not the sidebar link of the same name.
// Hat Trick has doors with their own names in place of tabs.
const DOORS = { Releases: 'Versions', 'Player reports': 'Reports', 'Port settings': 'Settings', Manage: 'Settings' }
export const pickTab = async (d, name) => {
  if (!d.ht) return d.click(new RegExp(`^${name}$`), { sel: 'main [role=tab]' })
  const door = new RegExp(`^${DOORS[name] || name}`)
  // A door left open would close on a second press.
  if (await d.js(`return [...document.querySelectorAll('.ht-door[aria-expanded="true"]')].some(el => ${door}.test(t.name(el)))`)) return
  await d.click(door, { sel: 'main .ht-door' })
}
async function open(d, slug = 'star-hopper-64', tab, more = {}) {
  d.fake({ ...fakes, ...more })
  await d.go(LIB)
  await d.go(`/recomps/app/${slug}`)
  await d.see(/Catalog page/)
  if (tab) await pickTab(d, tab)
  d.mark()
}
const yes = async (d, re) => { await d.until(() => d.dialog(), 'no popup asked'); await d.click(re) }

export default [
  ['P36', async d => {
    await open(d)
    await d.see(/Original Star Hopper 64 by Test Developer/)
    await d.see(/Nintendo 64/)
    for (const [name, url] of [['Project page', /repo$/], ['Website', /site$/], ['Catalog page', /star-hopper-64/]]) {
      await d.click(new RegExp(`^${name}$`))
      await d.called('recomps:openLink', u => url.test(u))
    }
  }],
  ['P37', async (d, { need }) => {
    await open(d, 'cloud-garden', undefined, { 'recomps:app': detail(app(3)) })
    await d.click(/^Add to library$/)
    await d.called('recomps:add', s => s === 'cloud-garden')
    await open(d)
    await d.click(/^Play$/)
    await d.called('recomps:play', k => k === 'port0')
    for (const name of [/^Playlists…$/, /^More…$/]) {
      await d.click(name)
      need(await d.dialog(), `no popup from ${name}`)
      await d.esc()
    }
    if (d.ht) await pickTab(d, 'Releases') // installed: Hat Trick offers it as the Versions door only
    else await d.click(/^Choose a version…$/)
    await d.see(/2\.0\.0/)
  }],
  ['P38', async d => {
    await open(d, undefined, undefined, { 'recomps:app': detail(full, { withdrawn: [{ version: '1.0.0', reason: 'bad build', at: 1 }] }) })
    await d.see(/version you have installed \(1\.0\.0\) was withdrawn: bad build/)
    for (const [tab, proof] of [['Releases', /2\.0\.0/], ['Player reports', /Works a treat/], ['Mods', /More Hats/], ['Saves', /Where the saves are/], ['Port settings', /Widescreen/], ['Manage', /Launch options/], ['About', /Made-up readme/]]) {
      if (d.ht && tab === 'About') await d.click(/^Settings/, { sel: 'main .ht-door' }) // no About tab: it is what shows with every door shut
      else await pickTab(d, tab)
      await d.see(proof)
    }
  }],
  ['P39', async d => {
    await open(d)
    await d.see(/Made-up readme text/)
    d.fake({ 'recomps:readme': { __error: 'No readme today.' } })
    await open(d, undefined, undefined, { 'recomps:readme': { __error: 'No readme today.' } })
    await d.see(/No readme today/)
    await open(d, undefined, undefined, { 'recomps:readme': null })
    await d.see(/No readme|no description|Nothing/i)
  }],
  ['P40', async d => {
    await open(d, undefined, 'Releases')
    await d.click(/^Install$/)
    await d.called('recomps:install', (s, o) => s === 'star-hopper-64' && o.releaseId === 'r2')
    await d.click(/^Filters/)
    await d.click(/^Show unverified$/)
    await d.called('recomps:setSettings', p => p.ui?.discover?.releases?.unverified !== undefined)
    await open(d, undefined, 'Releases', { 'recomps:releases': page([]) })
    await d.see(/No releases are listed/)
    await open(d, undefined, 'Releases', { 'recomps:releases': { __error: 'Releases broke.' } })
    await d.see(/Releases broke/)
  }],
  ['P41', async d => {
    await open(d, undefined, 'Player reports')
    await d.see(/Works a treat/)
    await d.see(/All 10/)
    await d.click(/^Not working 1$/)
    await d.gone(/Works a treat/)
    await d.see(/Black screen/)
    await open(d, undefined, 'Player reports', { 'recomps:reviews': page([]) })
    await d.see(/No player reports yet/)
  }],
  ['P42', async d => {
    await open(d, undefined, 'Mods')
    await d.see(/More Hats/)
    await d.type(/^Search mods$/, 'hat')
    await d.called('recomps:mods', (k, q) => k === 'port0' && q.text === 'hat')
    await d.click(/^Install$/)
    await d.called('recomps:installMod', (k, p, id) => id === 'Tester-Hats')
  }],
  ['P43', async d => {
    const lib = await d.js(`return window.recomps.call('library')`)
    d.fake({ 'recomps:library': lib.map(e => e.key === 'port0' ? { ...e, mods: [{ ...mod, enabled: true }] } : e) })
    await d.reload()
    await open(d, undefined, 'Mods')
    await d.click(/^Check for updates$/)
    await d.called('recomps:checkMods', k => k === 'port0')
    await d.click(/^Tester-.* on$| on$/)
    await d.called('recomps:toggleMod', k => k === 'port0')
    await d.click(/^Remove$/)
    await yes(d, /^Remove$/)
    await d.called('recomps:removeMod', k => k === 'port0')
  }],
  ['P44', async d => {
    await open(d, undefined, 'Saves')
    await d.click(/^Back up now$/)
    await d.called('recomps:backupNow', k => k === 'port0')
    await d.click(/^Add folder…$/)
    await d.called('recomps:pickSavePlace')
    await d.click(/^Use this folder$/)
    await d.called('recomps:approveSavePlace')
    await d.click(/^Back up and sync this app$/)
    await d.called('recomps:setSavesOff', (k, off) => off === true)
    await d.click(/^Restore$/)
    await yes(d, /^Restore$/)
    await d.called('recomps:restoreBackup', (k, id) => id === 'b1')
    await d.click(/^Delete$/)
    await yes(d, /^Delete$/)
    await d.called('recomps:deleteBackup', (k, id) => id === 'b1')
    await open(d, undefined, 'Saves', { 'recomps:saves': { __error: 'Saves broke.' } })
    await d.see(/Saves broke/)
  }],
  ['P45', async d => {
    await open(d, undefined, 'Port settings')
    await d.click(/^Widescreen$/)
    await d.called('recomps:setPortSetting', (k, id, v) => id === 'wide' && v === true)
    await d.choose(/^Resolution$/, 'Double')
    await d.called('recomps:setPortSetting', (k, id, v) => id === 'res' && v === '2')
  }],
  ['P46', async d => {
    await open(d, undefined, 'Manage')
    await d.click(/^Rename$/)
    await d.until(() => d.dialog(), 'no rename popup')
    await d.esc()
    await d.click(/^Open folder$/)
    await d.called('recomps:openFolder', k => k === 'port0')
    await d.choose(/./, 'Keep this version')
    await d.called('recomps:setEntry', (k, p) => p.updateMode === 'pinned')
    await d.choose(/./, 'Get updates right away')
    await d.called('recomps:setMeta', (k, p) => p.timing === 'early')
    await d.choose(/./, 'Include test versions')
    await d.called('recomps:setMeta', (k, p) => p.prereleases === true)
    await d.type(/^Launch options$/, '-made-up', { enter: true })
    await d.called('recomps:setEntry', (k, p) => p.launchOptions === '-made-up')
    for (const name of [/^Add to Steam…$/, /^Desktop shortcut$/, /^Tags…$/]) {
      await d.click(name)
      await d.until(async () => (await d.dialog()) || d.calls('recomps:shortcut').length, `nothing from ${name}`)
      await d.esc()
    }
  }],
  ['P47', async d => {
    await open(d, undefined, 'Manage')
    await d.click(/^Uninstall$/)
    await yes(d, /^Uninstall$/)
    await d.called('recomps:uninstall', k => k === 'port0')
  }],
  ['P48', async d => {
    d.fake(fakes)
    await d.go(DISCOVER)
    await d.click(/Star Hopper 64/, { sel: 'main [data-app=star-hopper-64]' })
    await d.see(/Ways to play/)
    await d.see(/1 of \d/)
    await d.click(/^Next app$/)
    await d.until(async () => !(await d.hash()).includes('star-hopper'), 'Next did nothing')
    await d.click(/^Previous app$/)
    await d.until(async () => (await d.hash()).includes('star-hopper'), 'Previous did nothing')
    await d.see(/Ways to play/)
    await d.until(() => d.js(`return !!document.querySelector('main [data-app=temple-of-echoes]')`), 'no other way to play')
  }],
  ['P49', async d => {
    await open(d)
    await d.click(/^Original Star Hopper 64$/)
    await d.see(/A made-up original/)
    await d.click(/^Back$/)
    await d.see(/Catalog page/)
    d.fake({ 'recomps:game': { __error: 'Game broke.' } })
    await d.go('/recomps/game/other')
    await d.see(/Game broke/)
  }],
  ['P50', async d => {
    d.fake(fakes)
    await d.go('/recomps/game/original-0')
    await d.see(/Ports 2/)
    await d.see(/Racing/)
    await d.see(/Temple of Echoes/)
  }],
  ['P51', async d => {
    d.fake(fakes)
    await d.go('/recomps/developer/testdev')
    await d.see(/Makes made-up ports/)
    await d.see(/Verified/)
    await d.click(/^Home page$/)
    await d.called('recomps:openLink', u => u.endsWith('/dev'))
    await d.click(/^Hide from Discover$/)
    if (await d.dialog()) await d.click(/^Hide/)
    await d.click(/^Show in Discover again$/)
    await d.see(/Hide from Discover/)
  }],
  ['P52', async d => {
    d.fake({ ...fakes, 'recomps:apps': page([app(0)], { nextCursor: 'c2', isDone: false }) })
    await d.go(LIB)
    await d.go('/recomps/developer/testdev')
    await d.see(/Star Hopper 64/)
    d.fake({ 'recomps:apps': page([app(3)]) })
    await d.click(/^Show more$/)
    await d.called('recomps:apps', q => q.cursor === 'c2')
    await d.see(/Cloud Garden/)
    d.fake({ 'recomps:apps': page([]) })
    await d.go('/recomps/developer/nobody')
    await d.see(/No apps are listed/)
  }],
  ['R4', async d => {
    await open(d)
    await d.click(/10|Runs well/, { sel: 'main .ui-rating, main button[class*=rating], main .dp-head button:has(.ui-rating), main .ui-rating button' })
    await d.see(/Works a treat/)
  }],
]
