// Discover (P11-P22) and Library (P23-P35, R1, R2).
import { app, apps, page, LIB, DISCOVER, lib, discover, menu } from './features-ports.data.mjs'

const cards = d => d.js(`return [...document.querySelectorAll('main [data-fav],main [data-app],main button[data-focus-id]')].filter(el=>t.shown(el)).length`)
const main = d => d.js(`return t.norm(document.querySelector('main').innerText)`)
const has = (d, re) => d.until(async () => re.test(await main(d)), `no text ${re} on the page`)
const lacks = (d, re) => d.until(async () => !re.test(await main(d)), `${re} still on the page`)
const popup = d => d.until(() => d.dialog(), 'no popup')
// Hat Trick keeps sort, groups and view options inside one popup.
const filters = d => d.click(d.ht ? /^(Sort and filters|Filters)/ : /^Filters/, { sel: 'main button' })
const view = async d => {
  if (!d.ht) return d.click(/^View$/, { sel: 'main button' })
  await filters(d); await popup(d)
  await d.click(/^Pictures, sizes and layout/)
}
const done = async d => { await d.click(/^Done$/); if (await d.dialog()) await d.esc() }

export default [
  ['P11', async d => {
    d.fake({ 'recomps:appFromLink': 'cloud-garden', 'recomps:app': { data: { entry: app(3), games: [], withdrawn: [] }, stale: false } })
    await lib(d)
    await d.type(/Search your library/, 'Kart')
    await has(d, /Kart Parade/); await lacks(d, /Temple of Echoes/)
    await d.type(/Search your library/, '')
    await discover(d)
    await d.type(/^Search/, 'mole')
    await d.called('recomps:apps', q => q?.search === 'mole')
    await d.type(/^Search/, 'https://quiverlauncher.com/apps/cloud-garden')
    await d.until(async () => (await d.hash()).includes('cloud-garden'), 'link did not open the app')
  }],
  ['P12', async d => {
    await discover(d)
    for (const [label, sort] of [['Recently updated', 'updated'], ['Top rated', 'rating'], ['Name', 'name']]) {
      if (d.ht) { await d.click(/^Filters/, { sel: 'main button' }); await popup(d); await d.click(new RegExp(`^${label}$`)); await d.esc() }
      else await d.choose(/^Sort$/, label)
      await d.called('recomps:apps', q => q?.sort === sort)
    }
  }],
  ['P13', async (d, { need }) => {
    await discover(d)
    await filters(d)
    need((await d.count(/./, 'main select,[role=dialog] select')) > 1, 'no selects in the filters panel')
    await d.click(/^Nintendo 64$/)
    await d.called('recomps:apps', q => q?.consoles === 'n64')
    if (d.ht) await d.esc()
    await d.until(() => d.count(/^Filters \([2-9]\)/, 'button'), 'filter count did not grow')
  }],
  ['P14', async d => {
    await discover(d)
    await filters(d)
    await d.click(/^Hide apps in my library$/)
    await d.click(/^Only hidden$/)
    await has(d, /Nothing is hidden/)
  }],
  ['P15', async d => {
    await discover(d)
    await filters(d)
    await d.click(/^Nintendo 64$/)
    if (d.ht) await d.esc()
    await d.click(/^Remove filter Nintendo 64$/)
    await d.gone(/Clear all/).catch(() => {})
    if (d.ht) await filters(d)
    await d.click(/^Nintendo 64$/)
    if (d.ht) await d.esc()
    await d.click(/^Clear all$/)
    await d.until(async () => !(await d.count(/^Remove filter/, 'button')), 'chips still there')
  }],
  ['P16', async d => {
    await discover(d)
    await d.click(/^All apps$/)
    await d.until(() => d.count(/^Front page$/, 'button'), 'did not leave the front page')
    await d.click(/^Front page$/)
    await d.until(() => d.count(/^All apps$/, 'button'), 'did not come back')
    await d.click(/^Show games$/)
    await d.until(() => d.called('recomps:setSettings', p => JSON.stringify(p).includes('games')), 'games cards not saved')
  }],
  ['P17', async d => {
    await discover(d)
    await d.click(/^All apps$/)
    await d.click(/^Select$/)
    await d.click(/Cloud Garden/, { sel: 'main [data-app],main button[data-focus-id]' })
    await d.see(/1 selected/)
    await d.click(/^Done$/)
    await d.gone(/1 selected/)
  }],
  ['P18', async d => {
    d.fake({ 'recomps:apps': { __delay: 2500, value: apps } })
    await d.reload()
    await d.go(DISCOVER)
    await d.until(() => d.js(`return !!document.querySelector('main [role=status],main [class*=spin],main [class*=skeleton],main [aria-busy=true]')`), 'no loading state')
    d.fake({ 'recomps:apps': { __error: 'The catalog did not answer.' } })
    await d.reload()
    await d.see(/did not answer/)
    d.fake({ 'recomps:apps': apps })
    await d.click(/^(Try again|Retry)$/)
    await has(d, /Star Hopper 64 is made up/)
    d.fake({ 'recomps:apps': page([]) })
    await d.reload()
    await d.type(/^Search/, 'zzz')
    await d.see(/Nothing matches/)
    d.fake({ 'recomps:apps': { ...apps, stale: true } })
    await d.reload()
    await d.see(/could not be reached|can.t reach/i)
  }],
  ['P19', async d => {
    await discover(d)
    await d.until(() => d.js(`return !!document.querySelector('[aria-label=Featured]')`), 'no featured slides')
    await d.click(/^Next$|^Next /)
    await d.click(/^Pause/)
  }],
  ['P20', async d => {
    await discover(d)
    await d.click(/^Edit shelves/)
    await popup(d); await d.esc()
    await d.click(/^See all$/)
    await d.see(/Cloud Garden/)
  }],
  ['P21', async d => {
    await discover(d)
    await has(d, /12 *%|recommend|15 |rating|Very|Positive|Mixed/i)
    await menu(d, 'Cloud Garden')
    await d.see(/Add to library|Get/)
    await d.see(/Hide from Discover|Hide/)
  }],
  ['P22', async d => {
    d.fake({ 'recomps:add': { key: 'cat3' }, 'recomps:install': { ok: true }, 'recomps:play': { ok: true } })
    await discover(d)
    await d.click(/^(Get|Add to library)/, { sel: 'main button' })
    await d.until(async () => d.calls('recomps:add').length || d.calls('recomps:install').length || (await d.dialog()), 'state button did nothing')
    await d.esc()
    await lib(d)
    await d.click(/^Play( |$)/, { sel: 'main button' })
    await d.called('recomps:play')
    await d.push(['recomps:event', 'jobs', [{ id: 'j', key: 'port6', name: 'Dino Valley', version: '1', kind: 'install', state: 'downloading', received: 40, total: 100, startedAt: 1 }]])
    await has(d, /40 ?%/)
  }],
  ['P23', async d => {
    d.fake({ 'recomps:library': [], 'recomps:playlists': [], 'recomps:refreshLists': null })
    await d.reload()
    await d.go(LIB)
    await d.see(/Your library is empty/)
    await d.click(/^Add an app of your own/)
    await popup(d); await d.esc()
    await d.click(/^Follow or import a list/)
    await popup(d); await d.esc()
    await d.click(/^Go to Discover$/)
    await d.until(async () => (await d.hash()) === DISCOVER, 'did not go to Discover')
  }],
  ['P24', async d => {
    await lib(d)
    await d.type(/Search your library/, 'Temple')
    await has(d, /Temple of Echoes/); await lacks(d, /Kart Parade/)
  }],
  ['P25', async (d, { need }) => {
    await lib(d)
    await has(d, /Couch night\D*3/)
    await d.click(/^Couch night/)
    await has(d, /Games for two or more/)
    need((await cards(d)) >= 3, 'playlist shows fewer than 3 apps')
    await d.click(/^Playlist options$/)
    await popup(d)
    await d.see(/Move earlier|Move later/)
  }],
  ['P26', async d => {
    await lib(d)
    await d.until(() => d.js(`return !!document.querySelector('[aria-label="Continue playing"], .ht-carry')`), 'no Continue playing banner')
    await d.see(/update ready|updates ready/)
    await d.click(/^Not now$/)
    await d.gone(/updates? ready/)
    await d.click(/^(Details|Its page)$/, { sel: 'main button' })
    await d.until(async () => (await d.hash()) !== LIB, 'Details did not open the port')
  }],
  ['P27', async (d, { need }) => {
    await lib(d)
    const first = () => d.js(`return document.querySelector('main .dp-grid, main .ht-wall')?.textContent`)
    const ht = async (re) => { await filters(d); await popup(d); await d.click(re); await done(d) }
    if (d.ht) await ht(/^Port name$/)
    else await d.choose(/^Sort$/, 'Port name')
    const before = await first()
    if (d.ht) await ht(/^Reverse order/)
    else await d.click(/^Reverse the order$/)
    need((await first()) !== before, 'order did not reverse')
  }],
  ['P28', async (d, { need }) => {
    await lib(d)
    if (d.ht) { await filters(d); await popup(d); await d.click(/^By console$/); await done(d) }
    else await d.choose(/^Group by$/, 'By console')
    const n = await cards(d)
    await d.click(/^(Nintendo|GameCube|Super|n64|snes|gamecube)/i, { sel: 'main .dl-sect button[aria-expanded], main .ht-grouphead button[aria-expanded]' })
    need((await cards(d)) < n, 'group did not collapse')
    await d.click(/^Pin( to top)?$/)
    await d.until(() => d.count(/^Unpin$/, 'main button'), 'group did not pin')
    await d.called('recomps:setSettings', p => p.ui?.window?.library?.pinned || JSON.stringify(p).includes('pinned'))
  }],
  ['P29', async d => {
    d.fake({ 'recomps:savePlaylist': { id: 'p3', name: 'Mine', kind: 'smart', keys: [] } })
    await lib(d)
    await filters(d)
    await d.choose(/^Installed$/, 'Not installed')
    await d.see(/filters \(1\)/i)
    await d.click(/^Manage tags/)
    await popup(d); await d.see(/Co-op/); await d.esc()
    await d.click(/^Save as smart playlist/)
    await popup(d)
    await d.type(/name/i, 'Mine', { enter: true })
    await d.called('recomps:savePlaylist')
  }],
  ['P30', async (d, { need }) => {
    await lib(d)
    await view(d)
    await popup(d)
    for (const re of [/Layout/, /Pictures/, /Card size/, /Ports/]) await d.see(re)
    await d.choose(/Layout/, 'List').catch(() => d.click(/^List$/))
    await done(d)
    need(await d.js(`return !!document.querySelector('.dl-split, .ht-split')`), 'list layout not applied')
  }],
  ['P31', async d => {
    await lib(d)
    await d.click(/^Select$/, { sel: 'main button' })
    await d.click(/^All$/)
    await d.see(/\d+ selected/)
    for (const re of [/Playlists/, /Tags/, /Hide/, /Uninstall/]) await d.until(() => d.count(re, '[aria-label="Selected apps"] button'), `no bulk ${re}`)
    await d.click(/^Tags/, { sel: '[aria-label="Selected apps"] button' })
    await popup(d); await d.esc()
    await d.click(/^Done$/)
  }],
  ['P32', async (d, { need }) => {
    await lib(d)
    await has(d, /Update/)
    await menu(d, 'Star Hopper')
    await d.esc()
    await d.click(/Temple of Echoes/, { sel: 'main button[data-focus-id]' })
    await d.until(async () => (await d.hash()) !== LIB, 'card click did not open the port')
    need((await d.hash()).includes('temple'), 'opened the wrong port')
  }],
  ['P33', async d => {
    await lib(d)
    await view(d)
    await popup(d)
    await d.choose(/Layout/, 'List').catch(() => d.click(/^List$/))
    await done(d)
    await d.click(/Kart Parade/, { sel: '.dl-list button, .ht-side button' })
    await d.until(() => d.js(`return /Kart Parade/.test(document.querySelector('.dl-pane, .ht-pane')?.textContent||'')`), 'the page beside did not follow')
    const selected = await d.js(`return document.querySelectorAll('.dl-list [aria-current="true"], .ht-side [aria-current="true"]').length`)
    if (selected !== 1) throw new Error(`${selected} rows marked current`)
  }],
  ['P34', async d => {
    d.fake({ 'recomps:playlists': [{ id: 'f1', name: 'Shared list', kind: 'followed', keys: [], owner: 'Ann', url: 'https://example.invalid/l', items: [{ app: app(3) }, { custom: { name: 'Own Thing', provider: 'github', repository: 'a/b' }, url: 'https://example.invalid/p' }] }] })
    await d.reload()
    await lib(d)
    await d.click(/^Shared list/)
    await has(d, /Followed list by Ann/)
    await has(d, /Cloud Garden/); await has(d, /Own Thing/)
    await d.click(/^Playlist options$/)
    await popup(d)
  }],
  ['P35', async d => {
    d.fake({ 'recomps:library': { __delay: 2500, value: [] } })
    await d.reload()
    await d.go(LIB)
    await d.until(() => d.js(`return !!document.querySelector('main [role=status],main [class*=spin]')`), 'no loading state')
    d.clear(); d.fake({ 'recomps:setSettings': null })
    await lib(d)
    await d.reload()
    await d.type(/Search your library/, 'zzzz')
    await has(d, /Nothing here/)
  }],
  // Faults found by comparing with the old Ports look.
  ['X1', async d => {
    await discover(d)
    d.clear()
    await lib(d)
    await d.js('return new Promise(r => setTimeout(r, 500))')
    if (d.calls('recomps:background').length !== 1) throw new Error(`library mounted ${d.calls('recomps:background').length} times`)
  }],
  ['X2', async d => {
    const art = () => d.until(() => d.js(`return !!document.querySelector('img.dp-bg, img.ht-bg')`), 'no background picture')
    d.fake({ 'recomps:background': 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' })
    await d.reload()
    await lib(d); await art()
    await view(d); await popup(d)
    await d.choose(/Layout/, 'List').catch(() => d.click(/^List$/))
    await done(d); await art()
    d.fake({ 'recomps:library': [] })
    await d.reload()
    await lib(d); await art()
  }],
  ['X5', async d => {
    await lib(d)
    if (d.ht) { await filters(d); await popup(d); await d.click(/^Port name$/); await done(d) }
    else await d.choose(/^Sort$/, 'Port name')
    const pick = (i, o) => d.js(`document.querySelectorAll('main .ht-wall button[data-focus-id], main .dp-grid button[data-focus-id]')[${i}].dispatchEvent(new MouseEvent('click',${JSON.stringify({ bubbles: true, ...o })}))`)
    await pick(0, { ctrlKey: true })
    await d.see(/1 selected/)
    await pick(2, { shiftKey: true })
    await d.see(/3 selected/)
  }],
  ['X6', async d => {
    d.fake({ 'recomps:playlists': [{ id: 'f1', name: 'Shared list', kind: 'followed', keys: [], owner: 'Ann', url: 'https://example.invalid/l', items: [] }] })
    await d.reload()
    await lib(d)
    await d.click(/^Shared list/)
    await has(d, /This list is empty/)
    await d.type(/Search your library/, 'zzzz')
    await has(d, /Nothing in this list matches/)
  }],
  ['R1', async d => {
    await lib(d)
    await d.until(() => d.js(`return !!document.querySelector('main .dp-grid .ui-rating, main .ht-wall .ui-rating')`), 'no rating on library cards')
  }],
  ['R2', async d => {
    await lib(d)
    await view(d)
    await popup(d)
    await d.choose(/Layout/, 'List').catch(() => d.click(/^List$/))
    await done(d)
    await d.until(() => d.js(`return !!document.querySelector('.dl-list .ui-rating, .ht-side .ui-rating')`), 'no rating in list rows')
  }],
]
