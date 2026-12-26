// Recomps and Ports on Linux: the real app, the real catalog and a free game (AAAAXY).
const { execSync } = require('child_process'), fs = require('fs')
const [what] = process.argv.slice(2), R = '/tmp/results', SLUG = 'aaaaxy-divverent-aaaaxy'
const sleep = ms => new Promise(r => setTimeout(r, ms))
const sh = c => { try { return execSync(c, { encoding: 'utf8', shell: '/bin/bash' }).trim() } catch { return '' } }
const shot = n => sh(`import -window root ${R}/${n}.png`)
const playing = () => sh('ps -eo pid,args').split('\n').filter(l => /aaaaxy/i.test(l) && /Splurge Recomps|appimage/i.test(l) && !/splurge-launcher|recomps\.cjs/.test(l))
let fails = 0
const say = (name, ok, more = '') => { console.log(ok ? 'PASS ' : 'FAIL ', name, more); if (!ok) fails++; return ok }
;(async () => {
  let t
  for (let i = 0; i < 60 && !t; i++) { await sleep(500); t = (await fetch('http://127.0.0.1:9333/json').then(r => r.json()).catch(() => [])).find(x => x.url.startsWith('file:')) }
  if (!t) { say('app window appears', false); process.exit(1) }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
  let id = 0; const wait = {}; ws.onmessage = m => { const d = JSON.parse(m.data); wait[d.id]?.(d.result) }
  const run = async e => {
    const r = await new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, returnByValue: true, awaitPromise: true } })) })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }
  const call = (m, ...a) => run(`window.recomps.call(${[m, ...a].map(x => JSON.stringify(x)).join(',')})`)
  const until = async (f, s = 30) => { for (let i = 0; i < s * 2; i++) { const v = await f(); if (v) return v; await sleep(500) } return null }
  const text = () => run('document.body.innerText')
  const entry = async () => (await call('library')).find(e => e.app?.slug === SLUG)
  const step = async (name, f) => { try { const r = await f(); return say(name, !!r, typeof r === 'string' ? r : '') } catch (e) { return say(name, false, String(e.message || e).split('\n')[0]) } }

  if (what === 'tv') {
    await step('--tv-mode opens TV mode', () => until(() => run(`location.hash.startsWith('#/recomps/tv')`)))
    await sleep(3000); shot('recomps-tv')
    console.log('      page says:', JSON.stringify((await text()).slice(0, 200))); process.exit(fails)
  }

  await step('Games still opens first', () => until(async () => (await run('location.hash')).indexOf('recomps') < 0 && (await text()).length > 50))
  await step('button switches to Recomps and Ports', async () => {
    await run(`[...document.querySelectorAll('button')].find(b => /^Recomps\\s+and Ports$/.test(b.textContent.trim())).click()`)
    return until(() => run(`location.hash.startsWith('#/recomps')`), 10)
  })
  await sleep(2000); shot('recomps-library')
  await step('Discover lists apps', async () => {
    await run(`location.hash = '#/recomps/discover'`)
    return until(async () => ((await text()).match(/Runs well[\s\S]*EASY SETUP/i) || []).length && 'shelves shown', 40)
  })
  await sleep(4000); shot('recomps-discover')

  const assets = (await call('releases', SLUG)).data?.items?.[0]?.assets?.filter(a => a.os === 'linux') || []
  console.log('      Linux files:', assets.map(a => a.filename).join(', '))
  const cycle = async (kind, asset) => {
    const ok = await step(`${kind}: installs`, async () => {
      let r = await call('install', SLUG, asset ? { assetId: asset } : {})
      if (!r.ok && r.reason === 'choose') { console.log('      asks which file:', r.assets.map(a => a.filename).join(', ')); r = await call('install', SLUG, { assetId: r.assets[0].id }) }
      if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 300))
      let job; const e = await until(async () => { job = (await call('jobs')).find(j => j.id === r.jobId); return job?.error ? { bad: job.error } : (await entry())?.installed }, 180)
      if (!e || e.bad) throw new Error(e?.bad || `still ${job?.state}`)
      return `${e.dir} ${e.exe || ''}`
    })
    if (!ok) return
    const key = (await entry()).key
    await step(`${kind}: starts and keeps running`, async () => {
      let r = await call('play', key)
      if (!r.ok) throw new Error(JSON.stringify(r).slice(0, 300))
      await sleep(10000); shot(`recomps-play-${kind}`)
      const on = playing()[0]?.slice(0, 150) && (await entry()).running
      const pid = playing()[0]?.trim().split(' ')[0]
      if (pid) {
        const own = sh(`grep -ho '/[^ ]*Applications/SplurgeLauncher.*' /proc/${pid}/maps | sort -u; tr '\\0' '\\n' </proc/${pid}/environ | grep LD_LIBRARY_PATH=.`)
        say(`${kind}: doesn't get the launcher's own libraries`, !own, own)
      }
      if (!on) {
        const e = await entry(), f = `${e.installed.dir}/${e.installed.exe || 'aaaaxy-linux-amd64'}`
        console.log('      game said:', sh(`tail -n 15 "$(find ~/.config -name '${key}.log' | head -1)"`))
        console.log('      by itself, without the launcher:\n' + sh(`cd "${e.installed.dir}"; env -u LD_LIBRARY_PATH timeout 8 "${f}" 2>&1 | tail -n 15; echo "code \${PIPESTATUS[0]} (124 = kept running)"`))
      }
      return on
    })
    await step(`${kind}: stops`, async () => { await call('stopApp', key); return until(async () => !playing().length && !(await entry()).running, 15) })
    return key
  }
  await cycle('AppImage', assets.find(a => /appimage/i.test(a.format))?.id)
  await step('AppImage: uninstalls', async () => { const e = await entry(); await call('uninstall', e.key); return !(await entry())?.installed && !fs.existsSync(e.installed.dir) })
  const key = await cycle('ZIP', assets.find(a => /zip/i.test(a.format))?.id)
  if (key) await step('desktop shortcut', async () => {
    const f = await call('desktopShortcut', key), s = fs.readFileSync(f, 'utf8'); fs.writeFileSync(`${R}/shortcut.txt`, s)
    fs.writeFileSync('/tmp/key', key); return s.match(/^Exec=.*/m)?.[0]
  })
  console.log(`${fails} failed`); process.exit(fails)
})().catch(e => { console.log('FAIL  test stopped:', e.message); process.exit(1) })
