// Presses every GAMES feature (features.md G1-G86) in both new looks, on the seeded offline profile.
//   node tests/ui/features-games.mjs [--look daylight-dark|hattrick] [--only G1,G2] [--shots dir]
// Needs a built app. Network, downloads and file windows are faked at the ipc call (see boot.cjs).
import fs from 'node:fs'
import path from 'node:path'
import { start, sleep, tempProfile } from './app.mjs'
import { seed } from './seed.mjs'

const arg = k => process.argv[process.argv.indexOf(k) + 1]
const looks = process.argv.includes('--look') ? [arg('--look')] : ['daylight-dark', 'hattrick']
const only = process.argv.includes('--only') ? arg('--only').split(',') : null

class Skip extends Error {}
const skip = why => { throw new Skip(why) }
const need = (ok, why) => { if (!ok) throw new Error(why) }

// Runs in the page: finds visible controls by role and accessible name, inside the top popup if one is open.
const HELPERS = `window.__t ||= {
  norm: s => (s || '').replace(/\\s+/g, ' ').trim(),
  shown: el => !!el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden',
  name(el) {
    const own = el.getAttribute('aria-label') || (el.labels?.[0] && [...el.labels[0].childNodes].filter(n => n !== el && n.nodeName !== 'SELECT').map(n => n.textContent).join(' '))
    return this.norm(own || (el.matches('input,select,textarea') ? '' : el.textContent) || el.title || el.placeholder || el.querySelector('img')?.alt)
  },
  top() { return [...document.querySelectorAll('[role=dialog]')].pop() || document.body },
  find(src, flags, sel) {
    const re = new RegExp(src, flags)
    return [...this.top().querySelectorAll(sel || 'button,a[href],input,select,textarea,summary,[role=button],[role=tab],[role=switch]')]
      .filter(el => this.shown(el) && (re.test(this.name(el)) || re.test(this.norm(el.title))))
  },
  set(el, v) {
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, v)
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
  },
}`

function driver(app, look) {
  const { dir } = app
  const file = n => path.join(dir, n)
  const js = async code => app.run(`(async()=>{${HELPERS};const t=window.__t;${code}})()`)
  const q = (re, sel) => `t.find(${JSON.stringify(re.source)},${JSON.stringify(re.flags)},${JSON.stringify(sel || '')})`
  const d = {
    app, look, dir, js, ht: look === 'hattrick',
    async until(fn, what, ms = 4000) {
      for (const end = Date.now() + ms; ;) {
        const v = await fn()
        if (v) return v
        if (Date.now() > end) throw new Error(what)
        await sleep(80)
      }
    },
    count: (re, sel) => js(`return ${q(re, sel)}.length`),
    text: () => js(`return t.norm(document.body.innerText)`),
    see: (re, ms) => d.until(async () => re.test(await d.text()), `no text ${re}`, ms),
    async gone(re, ms) { await d.until(async () => !re.test(await d.text()), `text still there ${re}`, ms) },
    async click(re, { nth = 0, sel, ms } = {}) {
      await d.until(() => js(`const el=${q(re, sel)}.at(${nth});if(!el)return false;el.focus();el.click();return true`), `no control ${re}`, ms)
      await app.settle(120, 1500)
    },
    async type(re, value, { enter, blur } = {}) {
      await d.until(() => js(`const el=${q(re, 'input,textarea')}[0];if(!el)return false;el.focus();t.set(el,${JSON.stringify(value)});return true`), `no text box ${re}`)
      await sleep(60)
      if (enter) await js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))`)
      if (blur) await js(`document.activeElement.blur()`)
      await app.settle(120, 1500)
    },
    value: (re, sel = 'input,textarea,select') => js(`return ${q(re, sel)}[0]?.value ?? null`),
    async choose(re, label) {
      await d.until(() => js(`const has=el=>[...el.options].find(o=>o.textContent.includes(${JSON.stringify(label)}));const el=${q(re, 'select')}.find(has);if(!el)return false;const o=has(el);t.set(el,o.value);return true`), `no choice ${re} "${label}"`)
      await app.settle(150, 1500)
    },
    focused: () => js(`return t.name(document.activeElement)+'|'+document.activeElement.tagName`),
    dialog: () => js(`const x=t.top();return x===document.body?null:(x.getAttribute('aria-label')||x.querySelector('h2')?.textContent||'dialog')`),
    hash: () => js(`return location.hash.slice(1)`),
    async go(route) {
      await app.go(route)
      await app.settle(200, 2500)
    },
    async reload() { await app.reload(); await app.settle(250, 3000) },
    async pad(b) { await app.pad(b); await app.settle(150, 1200) },
    async key(k) { await app.key(k); await app.settle(120, 1200) },
    // Faked ipc answers stay until clear(); calls() lists what the window asked for since mark().
    fakes: {},
    fake(o) { Object.assign(d.fakes, o); fs.writeFileSync(file('fakes.json'), JSON.stringify(d.fakes)) },
    clear() { d.fakes = {}; fs.rmSync(file('fakes.json'), { force: true }) },
    from: 0,
    all: () => fs.existsSync(file('calls.jsonl')) ? fs.readFileSync(file('calls.jsonl'), 'utf8').split('\n').filter(Boolean).map(JSON.parse) : [],
    mark() { d.from = d.all().length },
    calls: ch => d.all().slice(d.from).filter(c => c[0] === ch).map(c => c[1]),
    async called(ch, test = () => true) {
      return d.until(async () => d.calls(ch).find(a => test(...a)), `${ch} not called as expected (${JSON.stringify(d.calls(ch)).slice(0, 120)})`)
    },
    async push(...events) {
      fs.writeFileSync(file('push.tmp'), JSON.stringify(events))
      fs.renameSync(file('push.tmp'), file('push.json'))
      await d.until(async () => !fs.existsSync(file('push.json')), 'push not read')
      await app.settle(150, 1200)
    },
    stored: k => js(`return JSON.parse(localStorage.getItem(${JSON.stringify(k)})||'null')`),
    data: n => JSON.parse(fs.readFileSync(path.join(dir, 'userData', n), 'utf8')),
    esc: () => d.key('Escape'),
  }
  return d
}

const features = (await import('./features-games.cases.mjs')).default

let failed = 0
for (const look of looks) {
  console.log(`\n== ${look}`)
  const dir = tempProfile()
  seed(dir)
  const app = await start({ dir, look })
  const d = driver(app, look)
  const tally = { ok: 0, FAIL: 0, SKIP: 0 }
  try {
    // Cases edit favorites and collections; each starts from the seeded ones again.
    const saved = await d.js(`return JSON.stringify(['splurge-favorites','splurge-collections'].map(k=>[k,localStorage.getItem(k)]))`)
    for (const [id, run] of features) {
      if (only && !only.includes(id)) continue
      let line = 'ok'
      try {
        d.clear()
        await d.js(`for(const [k,v] of ${saved})localStorage.setItem(k,v)`)
        await d.reload()
        d.mark()
        await run(d, { skip, need, sleep })
      } catch (e) {
        const logged = app.errors()[0]
        line = e instanceof Skip ? `SKIP ${e.message}` : `FAIL ${e.message.split('\n')[0].slice(0, 200)}${logged ? ` [${String(logged).slice(0, 200)}]` : ''}`
        if (process.argv.includes('--shots') && !(e instanceof Skip)) await app.shot(path.join(arg('--shots'), `${look}-${id}.png`)).catch(() => {})
      }
      tally[line.split(' ')[0]]++
      console.log(`${id} ${line}`)
    }
  } finally {
    await app.close()
  }
  console.log(`-- ${look}: ${tally.ok} ok, ${tally.FAIL} FAIL, ${tally.SKIP} SKIP`)
  failed += tally.FAIL
}
process.exit(failed ? 1 : 0)
