// Starts the built app (run `npx vite build` first) on a throwaway profile and drives it over DevTools.
//   const app = await start({ dir: seed(tempProfile()) }); await app.go('/all'); await app.close()
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
export const REPO = path.resolve(HERE, '../..')
export const SCRATCH = process.env.UI_SCRATCH || os.tmpdir()
export const tempProfile = () => fs.mkdtempSync(path.join(SCRATCH, 'ui-'))
export const sleep = ms => new Promise(r => setTimeout(r, ms))

const running = new Set()
process.on('exit', () => { for (const c of running) c.kill() })

export async function start({ dir = tempProfile(), offline = true, look, size = '1280x800' } = {}) {
  for (const f of ['dist/index.html', 'dist-electron/main.js']) if (!fs.existsSync(path.join(REPO, f))) throw new Error(`${f} is missing: run npx vite build`)
  const env = {
    ...process.env, UI_ROOT: dir, UI_OFFLINE: offline ? '1' : '0',
    USERPROFILE: path.join(dir, 'home'), APPDATA: path.join(dir, 'appData'), LOCALAPPDATA: path.join(dir, 'localAppData'),
    SPLURGE_STEAM_DIR: path.join(dir, 'steam'), SPLURGE_DESKTOP_DIR: path.join(dir, 'desktop'),
  }
  delete env.ELECTRON_RUN_AS_NODE
  delete env.VITE_DEV_SERVER_URL
  const child = spawn(path.join(REPO, 'node_modules/electron/dist/electron.exe'), [
    '-r', path.join(HERE, 'boot.cjs'), REPO, '--remote-debugging-port=0', `--user-data-dir=${path.join(dir, 'userData')}`, '--mute-audio',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--disable-features=CalculateNativeWinOcclusion',
  ], { cwd: dir, env, stdio: ['ignore', 'pipe', 'pipe'] })
  running.add(child)
  const log = fs.createWriteStream(path.join(dir, 'main.log'))
  child.stdout.pipe(log, { end: false })
  child.stderr.pipe(log, { end: false })
  const gone = new Promise(r => child.on('exit', () => { running.delete(child); r() }))
  const url = await new Promise((resolve, reject) => {
    let text = ''
    const timer = setTimeout(() => reject(new Error('the app did not start: ' + text.slice(-500))), 30000)
    child.stderr.on('data', d => { text += d; const m = text.match(/DevTools listening on (ws:\S+)/); if (m) { clearTimeout(timer); resolve(m[1]) } })
    gone.then(() => reject(new Error('the app closed: ' + text.slice(-500))))
  })

  const ws = new WebSocket(url)
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j })
  let id = 0, errors = [], onEvent = () => {}
  const waiting = new Map()
  ws.onmessage = m => {
    const msg = JSON.parse(m.data)
    if (!msg.id) return onEvent(msg)
    const w = waiting.get(msg.id)
    waiting.delete(msg.id)
    msg.error ? w.reject(new Error(msg.error.message)) : w.resolve(msg.result)
  }
  const send = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
    waiting.set(++id, { resolve, reject })
    ws.send(JSON.stringify({ id, method, params, sessionId }))
  })
  let page
  for (let i = 0; i < 200 && !page; i++) {
    page = (await send('Target.getTargets')).targetInfos.find(t => t.type === 'page' && t.url.includes('index.html'))
    if (!page) await sleep(100)
  }
  if (!page) throw new Error('no app window')
  const { sessionId } = await send('Target.attachToTarget', { targetId: page.targetId, flatten: true })
  const cdp = (m, p) => send(m, p, sessionId)

  const run = async expression => {
    const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text)
    return r.result.value
  }

  // Check the app really is inside the throwaway folder before doing anything with it.
  const paths = path.join(dir, 'paths.json')
  for (let i = 0; i < 50 && !fs.existsSync(paths); i++) await sleep(100)
  const used = Object.values(JSON.parse(fs.readFileSync(paths, 'utf8')))
  if (!used.every(p => p.startsWith(dir + path.sep))) { child.kill(); throw new Error('the app is using real folders: ' + used) }

  let picture = null
  onEvent = ({ method, params }) => {
    if (method === 'Fetch.requestPaused') cdp('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: 'image/jpeg' }], body: picture }).catch(() => {})
    if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.exception?.description?.split('\n').slice(0, 2).join(' ') || params.exceptionDetails.text)
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') errors.push(params.args.map(a => a.value ?? a.description).join(' '))
    if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(params.entry.text + ' ' + (params.entry.url || ''))
  }
  for (const d of ['Page', 'Runtime', 'Log']) await cdp(d + '.enable')
  await cdp('Emulation.setFocusEmulationEnabled', { enabled: true })

  // Offline, every web picture is answered with one made here, so covers cost what real ones do to draw.
  if (offline) {
    picture = await run(`(()=>{const c=document.createElement('canvas');c.width=460;c.height=640;const x=c.getContext('2d');
      for(let i=0;i<600;i++){x.fillStyle='hsl('+(i*47%360)+' 50% '+(20+i%50)+'%)';x.fillRect(i*83%460,i*131%640,20+i%60,20+i%90)}
      return c.toDataURL('image/jpeg',.8).split(',')[1]})()`)
    await cdp('Fetch.enable', { patterns: [{ urlPattern: 'http*', resourceType: 'Image' }] })
  }

  const local = fs.existsSync(path.join(dir, 'local.json')) ? JSON.parse(fs.readFileSync(path.join(dir, 'local.json'), 'utf8')) : {}
  await cdp('Page.addScriptToEvaluateOnNewDocument', {
    source: `window.__pad={connected:true,id:'ui test pad',index:0,mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]};
      navigator.getGamepads=()=>[window.__pad];
      if(!localStorage.getItem('ui-seeded')){for(const[k,v]of Object.entries(${JSON.stringify(local)}))localStorage.setItem(k,v);localStorage.setItem('ui-seeded','1')}
      localStorage.setItem('splurge-gallery','1');
      ${look ? `localStorage.setItem('splurge-look',${JSON.stringify(JSON.stringify({ look: look.split('-')[0], theme: look.split('-')[1] ?? 'dark' }))})` : ''}`,
  })

  const app = {
    dir, child, cdp, run,
    // Waits until the page has stopped changing (at most `cap` ms).
    settle: (quiet = 250, cap = 2500) => run(`new Promise(r=>{let t=setTimeout(done,${quiet});const m=new MutationObserver(()=>{clearTimeout(t);t=setTimeout(done,${quiet})});
      m.observe(document,{subtree:true,childList:true,attributes:true});const c=setTimeout(done,${cap});function done(){m.disconnect();clearTimeout(t);clearTimeout(c);r()}})`),
    async go(route) {
      await run(`location.hash=${JSON.stringify('#' + route)}`)
      await app.settle()
    },
    async reload() {
      await cdp('Page.reload')
      await sleep(300)
      for (let i = 0; i < 100 && !(await run('document.readyState==="complete"&&!!document.querySelector("main,#root>*")').catch(() => false)); i++) await sleep(100)
      await app.settle(500, 8000)
    },
    async key(k) {
      const code = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Escape: 27, Enter: 13, Tab: 9, F11: 122 }[k]
      for (const type of ['rawKeyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, key: k, code: k, windowsVirtualKeyCode: code })
    },
    // Standard layout: 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 12-15 up, down, left, right.
    async pad(button) {
      for (const on of [true, false]) {
        await run(`__pad.buttons[${button}].pressed=${on}`)
        await run('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
        await sleep(40)
      }
    },
    setSize(size) {
      const [width, height] = size.split('x').map(Number)
      return cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    },
    async shot(file) {
      const { data } = await cdp('Page.captureScreenshot', { format: 'png' })
      fs.writeFileSync(file, Buffer.from(data, 'base64'))
    },
    errors: () => errors.splice(0),
    async close() {
      send('Browser.close').catch(() => {})
      await Promise.race([gone, sleep(4000)])
      if (running.has(child)) { child.kill(); await gone }
      ws.close()
      log.end()
    },
  }
  await app.setSize(size)
  await app.reload()
  app.errors()
  return app
}
