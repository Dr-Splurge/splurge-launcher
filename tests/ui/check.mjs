// node tests/ui/check.mjs [--look daylight-dark|daylight-light|hattrick] [--sizes 1280x800,1920x1080] [--routes /all,/recomps/tv] [--shots dir]
// Audits every screen of the built app on a seeded, offline, throwaway profile. Exit 1 on failures.
// By design, so not failures: keyboard Escape never goes back (it only closes popups and menus); Home has nowhere to go
// back to and TV home answers B with its menu; text over a picture, a reach search that ran out of time and offline
// network errors are only listed to check by eye. Controls beside a search box (TAB_ONLY) are reached from it by Tab or
// the pad: keyboard left/right stay in the box to move the cursor.
import fs from 'node:fs'
import path from 'node:path'
import { start, tempProfile, sleep, SCRATCH } from './app.mjs'
import { seed } from './seed.mjs'

const opt = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1] }
const look = opt('look')
const sizes = (opt('sizes') || '1280x800,1440x900,1920x1080').split(',')
const shots = opt('shots') && path.resolve(opt('shots'))
if (shots) fs.mkdirSync(shots, { recursive: true })
const TAB_ONLY = {
  '/recomps/library': ['Sort', 'Reverse the order', 'Filters'],
  '/recomps/discover': ['Sort', 'Filters (1)', 'Show games', 'All apps'],
  '/recomps/tv/discover': ['All consoles · Newest'],
}
const WORKERS = 4
const started = Date.now()

// Where each screen is reached from, so B have somewhere to go back to.
const games = ['/', '/library', '/mods', '/search', '/favorites', '/collections', '/all', '/trending', '/categories', '/category/action', '/downloads', '/settings', '/game/g0', '/unified']
const recomps = ['/library', '/discover', '/app/star-hopper-64', '/game/original-1', '/developer/testdev', '/downloads', '/settings'].map(r => '/recomps' + r)
const tv = ['', '/all', '/console/n64', '/playlists', '/discover', '/downloads', '/settings', '/app/star-hopper-64'].map(r => '/recomps/tv' + r)
const from = r => r === '/unified' ? '/all'
  : r.startsWith('/recomps/tv') ? (r === '/recomps/tv' ? '/recomps/library' : '/recomps/tv')
  : r.startsWith('/recomps') ? (r === '/recomps/library' ? '/recomps/downloads' : '/recomps/library')
  : r === '/library' ? '/' : '/library'
const routes = opt('routes')?.split(',') || [...games, ...recomps, ...tv]
const unknown = routes.filter(r => ![...games, ...recomps, ...tv, '/gallery'].includes(r)) // the parts gallery only when asked for
if (unknown.length) { console.log('unknown routes: ' + unknown.join(', ') + ' (in Git Bash set MSYS_NO_PATHCONV=1)'); process.exit(2) }

/* ---------- runs inside the page ---------- */
function audit(minFont) {
  const out = [];
  const add = (type, el, extra = '', warn = false) => out.push({ type, what: name(el) + (extra && ' ' + extra), warn });
  const name = el => {
    const cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/)[0] : '';
    return el.tagName.toLowerCase() + cls + ' "' + (el.textContent || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"';
  };
  const W = innerWidth, H = innerHeight, doc = document.scrollingElement;
  if (doc.scrollWidth > W + 1) add('sideways-scroll', document.body, `${doc.scrollWidth} > ${W}`);
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const rgba = c => { canvas.clearRect(0, 0, 1, 1); canvas.fillStyle = c; canvas.fillRect(0, 0, 1, 1); const d = canvas.getImageData(0, 0, 1, 1).data; return [d[0], d[1], d[2], d[3] / 255]; };
  const lum = c => { const [r, g, b] = c.map(n => (n /= 255) <= 0.03928 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const mix = (top, under) => under.map((u, i) => top[i] * top[3] + u * (1 - top[3]));
  const hit = document.head.appendChild(document.createElement('style'));
  hit.textContent = '*{pointer-events:auto!important}';
  const rootStyles = [document.documentElement, document.body].map(e => getComputedStyle(e));
  const pageCan = axis => doc[axis === 'X' ? 'scrollWidth' : 'scrollHeight'] > (axis === 'X' ? W : H) + 1 && !rootStyles.some(s => /hidden|clip/.test(s['overflow' + axis]));

  const texts = [];
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node; (node = walk.nextNode());) {
    const el = node.parentElement;
    if (!node.data.trim() || !el || el.closest('script,style,svg,option,[inert]')) continue;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter(r => r.width > 1 && r.height > 1);
    if (!rects.length) continue;
    let opacity = 1, fixed = false, clamped = false, tiny = false, cut = null, scrollX = false, scrollY = false;
    let clip = { left: -1e6, top: -1e6, right: 1e6, bottom: 1e6 };
    const box = { left: Math.min(...rects.map(r => r.left)), right: Math.max(...rects.map(r => r.right)), top: Math.min(...rects.map(r => r.top)), bottom: Math.max(...rects.map(r => r.bottom)) };
    for (let a = el; a && a !== document.body && a !== document.documentElement; a = a.parentElement) {
      const s = getComputedStyle(a), r = a.getBoundingClientRect();
      opacity *= +s.opacity;
      if (/fixed|sticky/.test(s.position)) fixed = true;
      if (s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none') clamped = true;
      const hx = /hidden|clip/.test(s.overflowX), hy = /hidden|clip/.test(s.overflowY);
      if ((hx || hy) && (r.width <= 2 || r.height <= 2)) tiny = true;
      /* text boxes run a little taller than tight lines, so allow some of the font size vertically */
      const slack = parseFloat(style.fontSize) * 0.2;
      if (!clamped && !scrollX && hx && (box.right > r.right + 1 || box.left < r.left - 1)) cut = cut || a;
      if (!clamped && !scrollY && hy && (box.bottom > r.bottom + slack || box.top < r.top - slack)) cut = cut || a;
      if (/auto|scroll/.test(s.overflowX)) scrollX = true;
      if (/auto|scroll/.test(s.overflowY)) scrollY = true;
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') clip = { left: Math.max(clip.left, r.left), top: Math.max(clip.top, r.top), right: Math.min(clip.right, r.right), bottom: Math.min(clip.bottom, r.bottom) };
    }
    if (tiny || opacity < 0.05) continue;
    if (cut) add('text-cut', el, 'inside ' + name(cut).split(' ')[0]);
    if (!scrollX && !pageCan('X') && (box.right > W + 1 || box.left < -1)) add('text-outside', el);
    if (!scrollY && !pageCan('Y') && (box.bottom > H + 2 || box.top < -2)) add('text-outside', el);
    const seen = rects.map(r => ({ left: Math.max(r.left, clip.left), top: Math.max(r.top, clip.top), right: Math.min(r.right, clip.right), bottom: Math.min(r.bottom, clip.bottom) })).filter(r => r.right - r.left > 1 && r.bottom - r.top > 1);
    if (!seen.length) continue;
    texts.push({ el, seen, fixed });

    const size = parseFloat(style.fontSize);
    if (size < minFont - 0.1) add('font-small', el, size + 'px < ' + minFont);
    if (el.closest(':disabled,[aria-disabled=true]')) continue;
    const r = seen[0], x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
    let stack = x >= 0 && x < W && y >= 0 && y < H ? document.elementsFromPoint(x, y) : [];
    const at = stack.indexOf(el);
    if (at >= 0) stack = stack.slice(at);
    else { stack = []; for (let a = el; a; a = a.parentElement) stack.push(a); }
    const layers = [];
    let picture = false, solid = false;
    for (const u of stack) {
      const s = getComputedStyle(u);
      if (u !== el && /^(IMG|VIDEO|CANVAS|image)$/.test(u.tagName)) { picture = true; break; }
      const bg = rgba(s.backgroundColor);
      if (s.backgroundImage !== 'none') { picture = true; break; }
      if (bg[3]) layers.push(bg);
      if (bg[3] === 1) { solid = true; break; }
    }
    if (picture) { add('contrast-over-picture', el, '(check by eye)', true); continue; }
    let back = solid ? layers.pop().slice(0, 3) : [255, 255, 255];
    while (layers.length) back = mix(layers.pop(), back);
    const fg = rgba(style.color);
    fg[3] *= opacity;
    const [hi, lo] = [lum(mix(fg, back)), lum(back)].sort((a, b) => b - a);
    const ratio = (hi + 0.05) / (lo + 0.05);
    const need = size >= 24 || (size >= 18.7 && +style.fontWeight >= 700) ? 3 : 4.5;
    if (ratio < need - 0.05) add('contrast', el, ratio.toFixed(2) + ' < ' + need);
  }
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
    const a = texts[i], b = texts[j];
    if (a.fixed !== b.fixed || a.el.contains(b.el) || b.el.contains(a.el)) continue;
    if (a.seen.some(p => b.seen.some(q => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > Math.min(p.bottom - p.top, q.bottom - q.top) * 0.3))) add('text-overlap', a.el, 'with ' + name(b.el));
  }
  for (const el of document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])')) {
    if (el.closest('[inert]') || getComputedStyle(el).visibility === 'hidden') continue;
    let r = el.getBoundingClientRect();
    if (el.matches('[type=checkbox],[type=radio]') && el.closest('label')) r = el.closest('label').getBoundingClientRect();
    if (r.width < 2 || r.height < 2 || (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.parentElement.textContent.trim() !== el.textContent.trim())) continue;
    if (r.width < 23.5 || r.height < 23.5) add('target-small', el, Math.round(r.width) + 'x' + Math.round(r.height));
  }
  hit.remove();
  for (const el of document.querySelectorAll('*')) {
    for (const pseudo of [null, '::before', '::after']) {
      const s = getComputedStyle(el, pseudo);
      const long = v => v.split(',').some(t => parseFloat(t) > 0.001);
      if (long(s.transitionDuration) || (s.animationName !== 'none' && long(s.animationDuration))) { add('motion-when-reduced', el, pseudo || ''); break; }
    }
  }
  if (document.getAnimations().some(a => a.playState === 'running' && a.effect.getComputedTiming().duration > 1)) add('motion-when-reduced', document.body, 'running animation');
  return out;
}

/* State of the focused element after a real arrow press. */
async function focusState() {
  // Wait for smooth scrolling to stop: the element must hold still for a few frames (3 s at most: back to the top of a long list takes more than 1 s).
  for (let last = '', still = 0, until = Date.now() + 3000; still < 3 && Date.now() < until;) {
    await new Promise(r => setTimeout(r, 40));
    const b = document.activeElement?.getBoundingClientRect(), now = b ? b.x + ',' + b.y : '';
    still = now === last ? still + 1 : 0;
    last = now;
  }
  const el = document.activeElement;
  if (!el || el === document.body) return ['nothing is focused'];
  const label = el.tagName.toLowerCase() + ' "' + (el.textContent || el.getAttribute('aria-label') || el.value || '').trim().replace(/\s+/g, ' ').slice(0, 30) + '"';
  const r = el.getBoundingClientRect(), problems = [];
  if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') return ['focused element is invisible: ' + label];
  if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) problems.push('focused element outside window: ' + label);
  const x = Math.min(innerWidth - 1, Math.max(0, r.x + r.width / 2)), y = Math.min(innerHeight - 1, Math.max(0, r.y + r.height / 2));
  const top = document.elementFromPoint(x, y);
  if (top && !el.contains(top) && !top.contains(el) && !(el.labels && [...el.labels].some(l => l.contains(top)))) problems.push('focused element covered: ' + label);
  const near = [el, el.parentElement, ...[...el.querySelectorAll('*')].slice(0, 12), ...(el.labels || [])];
  const look = () => near.map(n => [null, '::before', '::after'].map(p => { const s = getComputedStyle(n, p); return (s.outlineStyle === 'none' ? '' : s.outlineStyle + s.outlineWidth + s.outlineColor) + s.boxShadow + (p ? s.opacity + s.display : ''); }).join()).join('|');
  const on = look();
  el.blur();
  const off = look();
  el.focus({ preventScroll: true });
  if (on === off) problems.push('no visible focus ring: ' + label);
  const ring = e => { const s = getComputedStyle(e); return s.outlineStyle === 'none' || !parseFloat(s.outlineWidth) ? '' : s.outlineStyle + s.outlineWidth + s.outlineColor };
  const mine = ring(el);
  if (mine && [...document.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')].some(o => o !== el && !o.contains(el) && !el.contains(o) && ring(o) === mine)) problems.push('two things look focused: ' + label);
  return problems;
}

/* Which controls can arrows get to? Breadth-first from the focused one; null if it ran out of time. */
function reach() {
  const sel = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])'
  const ok = e => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && !e.disabled && e.getAttribute('tabindex') !== '-1' && !e.closest('[inert],[hidden]') && getComputedStyle(e).visibility !== 'hidden' }
  const want = [...document.querySelectorAll(sel)].filter(ok)
  const first = want.includes(document.activeElement) ? document.activeElement : want[0]
  const seen = new Set([first]), queue = first ? [first] : [], until = Date.now() + 5000
  for (let n = 0; queue.length && n < 250 && Date.now() < until; n++) {
    const at = queue.shift()
    for (const key of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      if (!at.isConnected) break
      if ((key === 'ArrowLeft' || key === 'ArrowRight') && at.matches('select,input[type=range],[data-adjust]')) continue
      at.focus()
      at.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }))
      const to = document.activeElement
      if (to && to !== document.body && !seen.has(to)) { seen.add(to); queue.push(to) }
    }
  }
  if (queue.length) return null
  return want.filter(e => e.isConnected && !seen.has(e)).map(e => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().replace(/\s+/g, ' ').slice(0, 30))
}

/* ---------- driving the app ---------- */
const results = []
async function check(app, size, route) {
  const width = +size.split('x')[0]
  const add = (type, what, warn = false) => results.push({ type, what, warn, route, size })
  const hash = () => app.run('location.hash.slice(1)||"/"')
  const back = from(route)
  const arrive = async () => {
    await app.go(back)
    if (route !== '/unified') return app.go(route)
    await app.run('new Promise(r=>{let n=0;(function t(){const e=document.querySelector("main .grid button, main .grid [tabindex]");if(e||n++>50){e?.click();r()}else setTimeout(t,100)})()})')
    await app.settle()
  }
  app.errors()
  await arrive()
  await app.run('Promise.race([Promise.all([...document.images].filter(i=>i.loading!=="lazy"||i.getBoundingClientRect().top<innerHeight).map(i=>i.decode().catch(()=>{}))),new Promise(r=>setTimeout(r,1500))]).then(()=>0)')
  const min = route.startsWith('/recomps/tv') && width === 1920 ? 26 : 13
  for (const f of await app.run(`(${audit})(${min})`)) add(f.type, f.what, f.warn)
  if (await app.run('(m=>!!m&&m.scrollWidth>m.clientWidth+1&&getComputedStyle(m).overflowX!=="hidden")(document.querySelector("main"))')) add('sideways-scroll', 'main')
  if (shots) await app.shot(path.join(shots, `${route.replace(/\W+/g, '-').slice(1) || 'home'}_${size}${look ? '_' + look : ''}.png`))

  const bad = new Set()
  for (const c of 'DDRRDLLDRUDDRRRUULDLRDURD') {
    await app.key('Arrow' + { U: 'Up', D: 'Down', L: 'Left', R: 'Right' }[c])
    for (const p of await app.run(`(${focusState})()`)) bad.add(p)
  }
  for (const p of bad) add('focus', p)
  const unreached = (await app.run(`(${reach})()`))?.filter(n => !TAB_ONLY[route]?.includes(n))
  if (!unreached) add('reach-incomplete', route, true)
  else if (unreached.length) add('unreachable', `${unreached.length}: ${unreached.slice(0, 4).join(', ')}`)

  // Gamepad: the d-pad moves, and A clicks (the click itself is swallowed).
  await arrive()
  const at = () => app.run('[...document.querySelectorAll("*")].indexOf(document.activeElement)')
  await app.run(`(e=>e?.focus())([document.querySelector('[data-autofocus]'),...document.querySelectorAll('main button,main a[href],button,a[href]')].find(e=>e&&!e.disabled&&e.tabIndex>=0&&e.getBoundingClientRect().width>0))`)
  const before = await at()
  let moved = false
  for (const b of [13, 15, 14, 12]) { await app.pad(b); if (await at() !== before) { moved = true; break } }
  if (!moved) add('gamepad', 'd-pad does not move focus')
  await app.run('window.__clicks=0;window.__stop=e=>{__clicks++;e.preventDefault();e.stopImmediatePropagation()};addEventListener("click",__stop,true)')
  if (await app.run('!document.activeElement.matches("input,select,textarea")')) {
    await app.pad(0)
    if (await app.run('__clicks') < 1) add('gamepad', 'A does not click')
  }
  await app.run('removeEventListener("click",__stop,true)')

  // TV home answers B with its menu, and the home page has nowhere to go back to by design.
  if (route !== '/recomps/tv' && route !== '/') {
    await arrive()
    await app.pad(1)
    await sleep(300)
    const now = await hash()
    if (now.split('?')[0] !== back) add('gamepad-back', `did not go back (now ${now})`)
  }
  for (const e of new Set(app.errors())) add(/Couldn't reach|offline|ERR_PROXY|ERR_TUNNEL/.test(e) ? 'offline-noise' : 'console-error', e.split('\n')[0].slice(0, 160), /Couldn't reach|offline|ERR_PROXY|ERR_TUNNEL/.test(e))
}

const jobs = sizes.flatMap(size => routes.map(route => ({ size, route })))
const watchdog = setTimeout(() => { console.log('check timed out'); process.exit(3) }, 120000 + 90000 * sizes.length)
await Promise.all(Array.from({ length: Math.min(WORKERS, jobs.length) }, async () => {
  const app = await start({ dir: seed(tempProfile()), look })
  await app.cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
  await app.reload()
  let size = null
  for (let job; (job = jobs.shift());) {
    try {
      if (job.size !== size) await app.setSize(size = job.size)
      await check(app, job.size, job.route)
    } catch (e) {
      results.push({ type: 'checker', what: String(e.message).split('\n')[0], route: job.route, size: job.size })
    }
  }
  await app.close()
  try { fs.rmSync(app.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
}))
clearTimeout(watchdog)

const report = path.join(shots || SCRATCH, `check${look ? '-' + look : ''}.json`)
fs.writeFileSync(report, JSON.stringify(results, null, 1))
const groups = new Map()
for (const r of results) {
  const k = r.type + ': ' + r.what
  if (!groups.has(k)) groups.set(k, { warn: r.warn, type: r.type, at: [] })
  groups.get(k).at.push(r.route + '@' + r.size.split('x')[0])
}
const fails = [...groups].filter(([, g]) => !g.warn)
const types = {}
fails.forEach(([, g]) => { types[g.type] = (types[g.type] || 0) + 1; })
console.log(`${look || "today"}: ${routes.length} routes x ${sizes.length} sizes, ${fails.length} failures, ${groups.size - fails.length} to check by eye, ${Math.round((Date.now() - started) / 1000)}s`)
if (fails.length) console.log(Object.entries(types).map(([t, n]) => t + ' ' + n).join(', '))
/* take one of each type in turn, so no kind is hidden by a long list of another */
const byType = Object.keys(types).map(t => fails.filter(([, g]) => g.type === t))
const lines = []
for (let i = 0; lines.length < Math.min(55, fails.length); i++) for (const list of byType) if (list[i] && lines.length < 55) lines.push(list[i])
for (const [k, g] of lines.sort()) console.log(`  ${k.slice(0, 120)}  [${g.at[0]}${g.at.length > 1 ? ' +' + (g.at.length - 1) : ''}]`)
if (fails.length > lines.length) console.log(`  ... ${fails.length - lines.length} more`)
console.log('detail: ' + report)
process.exit(fails.length ? 1 : 0)
