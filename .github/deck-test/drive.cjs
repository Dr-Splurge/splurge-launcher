// Presses the app's real buttons through its debugging port.
const [what, label] = process.argv.slice(2), sleep = ms => new Promise(r => setTimeout(r, ms))
const main = "document.querySelector('main')?.innerText || ''"
const press = t => `(()=>{const b=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='${t}');b?.click();return !!b})()`
;(async () => {
  let t
  for (let i = 0; i < 60 && !t; i++) { await sleep(500); t = (await fetch('http://127.0.0.1:9333/json').then(r => r.json()).catch(() => [])).find(x => x.url.startsWith('file:')) }
  if (!t) { console.log('      app window never appeared'); process.exit(1) }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise(r => ws.onopen = r)
  let id = 0; const wait = {}; ws.onmessage = m => { const d = JSON.parse(m.data); wait[d.id]?.(d.result?.result?.value) }
  const run = e => new Promise(r => { wait[++id] = r; ws.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression: e, returnByValue: true } })) })
  const until = async (e, s = 60) => { for (let i = 0; i < s * 4; i++) { if (await run(e)) return true; await sleep(250) } console.log('      page says:', JSON.stringify((await run(main)).slice(0, 200))); return false }
  const has = t => `(${main}).includes('${t}')`
  let good = true
  if (what === 'page') good = await until(`(${main}).length > 20`, 30)
  if (what === 'click') good = await until(press(label), 10)
  if (what === 'close') await run('window.api.close()')
  if (what === 'update') good = await until(has('9.0.1 is available')) && await run(press('Update')) && await until(has('Update ready'), 90)
  if (what === 'damaged') good = await until(has('9.0.1 is available')) && await run(press('Update')) && await until(has('download was damaged'), 90)
  await sleep(300); process.exit(good ? 0 : 1)
})()
