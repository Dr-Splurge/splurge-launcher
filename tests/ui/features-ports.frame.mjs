import { LIB, lib, menu, discover } from './features-ports.data.mjs'

const job = (more = {}) => ({ id: 'j1', key: 'port6', name: 'Dino Valley', version: '1.0.0', kind: 'install', state: 'downloading', received: 40, total: 100, startedAt: Date.now(), ...more })

export default [
  ['P1', async d => {
    await lib(d)
    await d.pad(5)
    await d.until(async () => (await d.hash()) !== LIB, 'RB did not move on')
    await d.pad(4)
    await d.until(async () => (await d.hash()) === LIB, 'LB did not come back')
  }],
  ['P2', async (d, { need }) => {
    d.fake({ 'recomps:checkUpdates': null })
    await lib(d)
    for (const label of ['Add', 'Updates', 'Fullscreen']) need(!(await d.count(new RegExp(`^${label}`), '.dl-side button')), `${label} shown though not chosen`)
    await d.go('/recomps/settings')
    if (!d.ht) await d.click(/^Look$/)
    for (const re of [/^Add an app$/, /^Check for updates$/]) { await d.click(re, { sel: 'main button[aria-pressed],main [role=switch]' }) }
    const [patch] = await d.called('recomps:setSettings', p => p.ui?.window?.bar?.length === 4)
    need(patch, 'bar not saved')
    await d.click(/add an app/i, { sel: '.dl-side button,[data-pad-side] button,.ht-tools button' })
    await d.until(() => d.dialog(), 'Add tool did nothing')
  }],
  ['P3', async d => {
    await lib(d)
    await d.push(['recomps:event', 'jobs', [job()]])
    await d.until(() => d.count(/Downloads\s*[1-9]/, 'a'), 'no badge on Downloads')
    if (!d.ht) await d.see(/Dino Valley\s*40%/) // Hat Trick's bar has only the count
  }],
  ['P4', async (d, { need }) => {
    await lib(d)
    const width = () => d.js(`return document.querySelector('nav[data-pad-side]')?.getBoundingClientRect().width`)
    const wide = await width()
    await d.go('/recomps/settings')
    if (!d.ht) await d.click(/^Look$/)
    const saved = v => d.called('recomps:setSettings', p => p.ui?.window?.barLabels === v)
    if (d.ht) {
      const names = () => d.js(`return [...document.querySelectorAll('.ht-tools .ht-tool span')].filter(t.shown).length`)
      await d.click(/^Top bar labels$/)
      await saved(true)
      need((await names()) === await d.js(`return document.querySelectorAll('.ht-tools .ht-tool').length`), 'labels on did not name the buttons')
      await d.click(/^Top bar labels$/)
      await saved(false)
      need((await names()) === 0, 'labels off left names')
    } else {
      await d.click(/^Top bar labels$/)
      await saved(false)
      need((await width()) < wide / 2, 'sidebar did not slim')
      need((await d.count(/^Library/, 'nav[data-pad-side] a[title]')) === 1, 'no tooltip on slim link')
    }
    await d.click(/^Downloads$/, { sel: 'main button' })
    await d.called('recomps:setSettings', p => p.ui?.window?.bar && !p.ui.window.bar.includes('downloads'))
    need(!(await d.count(/^Downloads/, d.ht ? '.ht-band a' : 'nav[data-pad-side] a')), 'Downloads still in the bar')
  }],
  ['P5', async (d, { skip }) => {
    await lib(d)
    if (!(await d.count(/^(Play|Pause) music$/, 'button'))) skip('no music folder in the seeded profile, so the controls are hidden')
    await d.click(/^Play music$/)
    await d.click(/^Next track$/)
  }],
  ['P6', async d => {
    await lib(d)
    await d.click(/^TV/, { sel: d.ht ? '.ht-tools button' : 'nav[data-pad-side] button' })
    await d.until(async () => /tv/i.test(await d.hash()), 'TV mode not entered')
    await d.key('F11')
  }],
  ['P7', async d => {
    await lib(d)
    await d.click(/^Games$/)
    await d.until(async () => !(await d.hash()).startsWith('/recomps'), 'did not go to Games')
    await d.click(/^Recomps and Ports$/)
    await d.until(async () => (await d.hash()).startsWith('/recomps'), 'did not come back')
  }],
  ['P8', async d => {
    await lib(d)
    await d.push(['recomps:event', 'notice', { key: 'port0', message: 'Star Hopper 64 closed at once.', detail: 'missing dll' }])
    await d.see(/closed at once/)
    await d.click(/details/i)
    await d.see(/missing dll/)
    await d.esc()
    await d.click(/dismiss|close notice/i)
    await d.gone(/closed at once/)
  }],
  ['P9', async (d, { need }) => {
    d.fake({ 'recomps:setMeta': null, 'recomps:setEntry': null })
    await lib(d)
    await menu(d, 'Star Hopper 64')
    need((await d.js(`return document.querySelectorAll('[role=dialog]').length`)) === 1, 'more than one popup')
    await d.click(/^Hide/)
    await d.click(/^Undo$/)
    await d.gone(/\bUndo\b/)
  }],
  ['P10', async (d, { skip }) => skip('new looks may drop the art behind the page (the row says design may omit)')],
  // The four faults known before this run (the first is P4).
  ['F2', async (d, { need }) => {
    d.fake({ 'recomps:settings': { ...await d.js(`return window.recomps.call('settings')`), setupDone: false }, 'recomps:setSettings': null })
    await d.go('/recomps')
    d.mark()
    await d.reload()
    await d.until(() => d.dialog(), 'no welcome')
    need((await d.hash()).includes('/recomps/library'), 'not redirected')
    need(await d.dialog(), 'welcome closed itself')
    need(!d.calls('recomps:setSettings').some(([p]) => p?.setupDone), 'counted as done')
    d.fake({ 'recomps:settings': undefined, 'recomps:setSettings': undefined })
    await d.reload()
  }],
  ['F3', async (d, { need }) => {
    await lib(d)
    need(!(await d.js(`return document.querySelectorAll('[aria-current="false"]').length`)), 'aria-current="false" written')
  }],
  ['F5', async (d, { need, skip }) => {
    if (!d.ht) return skip('Hat Trick covers only')
    await discover(d)
    for (let i = 0; i < 3; i++) {
      const name = await d.js(`const u=document.querySelectorAll('main .ht-under')[${i}];u.querySelector('button').focus();return u.querySelector(':scope > button').getAttribute('aria-label')`)
      need(await d.js(`return [...document.querySelectorAll('main .ht-under')[${i}].querySelectorAll('button')].every(b=>b.scrollWidth<=b.clientWidth)`), `text cut off on the button under cover ${i + 1}`)
      // a cover with an update has two buttons before its menu
      for (let n = await d.js(`return document.querySelectorAll('main .ht-under')[${i}].querySelectorAll(':scope > div button').length`); n > 0; n--) await d.pad(15)
      need(await d.js(`return document.activeElement.getAttribute('aria-label')`) === name, `right from the button under cover ${i + 1} missed "${name}"`)
    }
  }],
  ['F4', async (d, { need, skip }) => {
    const at = () => d.js(`const a=document.activeElement;return a.closest('main nav[data-pad-side]')?'side':a.closest('main')?'content':'out'`)
    const ran = []
    for (const route of ['/recomps/settings', '/settings']) {
      await d.go(route)
      const items = await d.js(`return document.querySelectorAll('main nav[data-pad-side] button, main nav[data-pad-side] a').length`)
      for (let i = 0; i < items; i++) {
        await d.js(`const b=document.querySelectorAll('main nav[data-pad-side] button, main nav[data-pad-side] a')[${i}];b.focus();b.click()`)
        await d.pad(15)
        need((await at()) === 'content', `${route} item ${i + 1}: right went to ${await at()}`)
      }
      ran.push(items)
    }
    if (d.ht && !ran.some(n => n)) return skip('Hat Trick settings pages have no side list')
    need(ran.some(n => n), 'no side list on either settings page')
  }],
]
