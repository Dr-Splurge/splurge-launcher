// node tests/ui/scroll.mjs [--look name] [--runs 3] [--save tests/ui/baseline.json]
// Wheels down /all (big catalog) for 6 s: frame times in ms, tiles in the DOM, JS heap.
import fs from 'node:fs'
import { start, tempProfile, sleep } from './app.mjs'
import { seed } from './seed.mjs'

const opt = n => { const i = process.argv.indexOf('--' + n); return i < 0 ? null : process.argv[i + 1] }
const runs = []
for (let n = 0; n < +(opt('runs') || 3); n++) {
  const app = await start({ dir: seed(tempProfile()), look: opt('look') })
  await app.go('/all')
  await sleep(1500)
  await app.run('window.__f=[];let last;requestAnimationFrame(function t(now){if(last)__f.push(now-last);last=now;if(window.__f)requestAnimationFrame(t)})')
  const sent = [], end = Date.now() + 6000
  while (Date.now() < end) {
    sent.push(app.cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 500, deltaX: 0, deltaY: 120 }))
    await sleep(16)
  }
  const r = await app.run(`(()=>{const f=__f.sort((a,b)=>a-b);window.__f=null;const m=document.querySelector('main'),g=m.querySelector('.grid')
    return{behind:document.querySelectorAll('.ui-behind img').length,frames:f.length,avg:f.reduce((a,b)=>a+b,0)/f.length,p95:f[Math.floor(f.length*.95)],worst:f.at(-1),over33:f.filter(x=>x>33).length,tiles:g.children.length,scrolledPx:Math.round(m.scrollTop),domNodes:document.getElementsByTagName('*').length}})()`)
  await Promise.all(sent)
  r.heapMB = (await app.cdp('Runtime.getHeapUsage')).usedSize / 1048576
  for (const k in r) r[k] = Math.round(r[k] * 10) / 10
  runs.push(r)
  console.log(JSON.stringify(r))
  await app.close()
  try { fs.rmSync(app.dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }) } catch {}
}
if (opt('save')) fs.writeFileSync(opt('save'), JSON.stringify({ look: opt('look') || 'today', size: '1280x800', date: new Date().toISOString().slice(0, 10), scroll: runs }, null, 1) + '\n')
