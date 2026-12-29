import path from 'node:path'
import { LIB, lib, menu, discover } from './features-ports.data.mjs'

const job = (more = {}) => ({ id: 'j1', key: 'port6', name: 'Dino Valley', version: '1.0.0', kind: 'install', state: 'downloading', received: 40, total: 100, startedAt: Date.now(), ...more })

// The first-run welcome, as a fresh profile gets it. Returns a check of which step is up.
async function welcome(d, more = {}) {
  d.fake({ 'recomps:settings': { ...await d.js(`return window.recomps.call('settings')`), setupDone: false }, ...more })
  await d.go('/recomps')
  await d.reload()
  await d.until(() => d.dialog(), 'no welcome')
  d.mark()
  return (n, title = '') => d.until(async () => new RegExp(`${title}.*\\(${n} of 4\\)`).test(await d.dialog()), `not on step ${n} ${title}`)
}
const set = (d, test) => d.called('recomps:setSettings', test)
const mouse = d => d.js(`window.dispatchEvent(new MouseEvent('mousemove'));window.dispatchEvent(new MouseEvent('mousedown'));return true`)
// With a controller the welcome asks through our own browser; by mouse, through the system's.
async function browse(d, to = 'Use this folder') {
  await d.pad(0)
  await d.until(async () => (await d.dialog()) === 'Choose a folder', 'no folder browser')
  if (to !== 'Cancel') {
    await d.pad(0) // into the first place
    await d.until(() => d.count(/^Use this folder$/, 'button'), 'did not open a folder')
  }
  await padTo(d, new RegExp(`^${to}$`))
  await d.pad(0)
  await d.until(async () => /of 4/.test(await d.dialog()), 'folder browser did not close')
}
const done = d => d.calls('recomps:setSettings').some(([p]) => p?.setupDone === true)
const looks = [['Grid', 'layout', 'grid'], ['List', 'layout', 'list'], ['Single row', 'layout', 'row'], ['Box art', 'picture', 'box'], ['Wide cover', 'picture', 'wide'], ['Icon', 'picture', 'icon']]
  .map(([name, key, value]) => [new RegExp(`^${name}$`), key, value])
// Walks the pad around the popup until the named control has focus.
async function padTo(d, re) {
  const at = () => d.js(`return t.name(document.activeElement)`)
  for (const dir of [15, 14, 12, 14, 13, 15, 12, 15, 13, 14]) {
    for (let i = 0, was; i < 20; i++) { // until it stops moving: the folder list can be long
      const now = await at()
      if (re.test(now)) return
      if (now === was) break
      was = now
      await d.pad(dir)
    }
  }
  throw new Error(`the pad cannot reach ${re}, stuck on ${await at()}`)
}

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
  ['P5', async (d, { need }) => {
    // The seeded Music folder sits beside the apps folder. Saving is real here, so the app serves the files.
    const { appsDir } = await d.js(`return window.recomps.call('settings')`)
    const settings = async () => {
      await d.go('/recomps/settings')
      if (!d.ht) await d.click(/^Sound$/, { sel: '[aria-label="Settings sections"] button' })
    }
    const has = () => d.count(/^(Play|Pause) music$/, 'button')
    const title = () => d.js(`return t.find('^Pause music$','','button')[0]?.parentElement.title`)
    d.fake({ 'recomps:setSettings': undefined, 'recomps:pickFolder': path.join(path.dirname(appsDir), 'Music') })
    await lib(d)
    need(!(await has()), 'controls shown with music off')
    await settings()
    await d.click(/^Music$/, { sel: '[role=switch],button[aria-pressed]' })
    await lib(d)
    need(!(await has()), 'controls shown with no tracks')
    await settings()
    // Hat Trick has every folder button on one page, so take the one in the Music folder row.
    const folderButton = () => d.js(`let row=[...document.querySelectorAll('main *')].find(e=>!e.children.length&&e.textContent==='Music folder');while(!row.querySelector('button'))row=row.parentElement;const b=[...row.querySelectorAll('button')].pop();b.focus();b.click();return true`)
    await folderButton() // Choose…
    await d.until(has, 'no controls')
    await lib(d)
    await d.until(async () => (await title()) === 'Song A', 'not playing')
    await d.click(/^Pause music$/)
    await d.until(() => d.count(/^Play music$/, 'button'), 'did not pause')
    await d.click(/^Play music$/)
    await d.until(async () => (await title()) === 'Song A', 'did not play again')
    await d.click(/^Next track$/)
    await d.until(async () => (await title()) === 'Song B', 'did not move on')
    await d.js(`t.find('^Pause music$','','button')[0].focus()`)
    await d.pad(0)
    await d.until(() => d.count(/^Play music$/, 'button'), 'A did not pause')
    await d.pad(15)
    await d.pad(0)
    await d.until(async () => (await title()) === 'Song A', 'A on Next track did nothing')
    await settings()
    await d.click(/^Music$/, { sel: '[role=switch],button[aria-pressed]' })
    await d.until(async () => !(await has()), 'controls stayed with music off')
    // Saving waits a moment; a reload before then would leave music on for the cases after this one.
    await d.until(() => d.js(`return !(await window.recomps.call('settings')).ui.window.music`), 'music off not saved')
    await folderButton() // Remove
    await d.see(/None chosen/)
  }],
  ['W1', async (d, { need }) => {
    const step = await welcome(d, { 'recomps:pickFolder': 'D:\\Picked' })
    // Mouse, every step.
    await mouse(d)
    await step(1, 'Where should apps go')
    await d.see(/Splurge Recomps/)
    await d.click(/^Choose another folder…$/)
    await set(d, p => p.appsDir === 'D:\\Picked')
    await d.click(/^Next$/)
    await step(2, 'Where are your own game files')
    await d.click(/^Add a folder…$/)
    await set(d, p => p.romFolders?.some(f => f.path === 'D:\\Picked'))
    await d.click(/^Back$/)
    await step(1, 'Where should apps go')
    // Pad, every step: A on the focused Next, and the arrows to the others.
    await padTo(d, /^Choose another folder…$/)
    d.mark()
    await browse(d, 'Cancel')
    need(!d.calls('recomps:setSettings').length, 'Cancel saved a folder')
    await browse(d)
    await set(d, p => p.appsDir === 'D:\\Picked')
    await padTo(d, /^Next$/)
    await d.pad(0)
    await step(2, 'Where are your own game files')
    await padTo(d, /^Add a folder…$/)
    d.mark()
    await browse(d)
    await set(d, p => p.romFolders)
    await padTo(d, /^Back$/)
    await d.pad(0)
    await step(1, 'Where should apps go')
    need(!done(d), 'counted as answered while open')
    // Skipped: button by mouse and pad, Escape and B.
    for (const skip of [() => d.click(/^Skip all$/), async () => { await padTo(d, /^Skip all$/); await d.pad(0) }, () => d.esc(), () => d.pad(1)]) {
      await welcome(d)
      d.mark()
      await skip()
      await d.until(async () => !(await d.dialog()) && done(d), 'skip did not count as answered')
    }
  }],
  ['W2', async (d, { need }) => {
    let step = await welcome(d)
    const walk = async press => { for (const n of [2, 3]) { await press(/^Next$/); await step(n) } }
    // Mouse.
    await walk(re => d.click(re))
    await d.see(/Wait for the 48 hour check/)
    await d.click(/^Get updates right away$/)
    await set(d, p => p.timing === 'early')
    await d.click(/^Wait for the 48 hour check$/)
    await set(d, p => p.timing === 'wait')
    await d.click(/^Next$/)
    await step(4, 'How should your library look')
    for (const [name, key, value] of looks) {
      await d.click(name)
      await set(d, p => p.ui?.library?.[key] === value)
    }
    need(!done(d), 'counted as answered while open')
    await d.click(/^Done$/)
    await d.until(async () => !(await d.dialog()) && done(d), 'Done did not finish')
    // Pad.
    step = await welcome(d)
    const press = async re => { await padTo(d, re); d.mark(); await d.pad(0) }
    await walk(press)
    await press(/^Get updates right away$/)
    await set(d, p => p.timing === 'early')
    await press(/^Wait for the 48 hour check$/)
    await set(d, p => p.timing === 'wait')
    await press(/^Back$/)
    await step(2)
    await press(/^Next$/)
    await press(/^Next$/)
    await step(4, 'How should your library look')
    for (const [name, key, value] of looks) {
      await press(name)
      await set(d, p => p.ui?.library?.[key] === value)
    }
    await press(/^Done$/)
    await d.until(async () => !(await d.dialog()) && done(d), 'A on Done did not finish')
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
  ['P10', async (d, { need }) => {
    await d.go('/recomps/library')
    await d.until(() => d.js(`return !!document.querySelector('.ui-behind img')?.naturalWidth`), 'no art behind the page')
    const ports = await d.js(`return document.querySelector('.ui-behind img').src`)
    await d.go('/library')
    await new Promise(r => setTimeout(r, 500))
    need(await d.js(`return document.querySelector('.ui-behind img')?.src`) !== ports, 'the port art stayed in Games')
  }],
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
