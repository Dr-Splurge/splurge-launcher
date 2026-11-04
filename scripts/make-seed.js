// Copies this PC's collected game catalog and Steam feature lists into seed/, which ships inside the app so a
// fresh install (e.g. on the Steam Deck) can browse and sort straight away. Run before electron-builder.
const fs = require('fs')
const os = require('os')
const path = require('path')

const from = path.join(process.env.APPDATA || path.join(os.homedir(), '.config'), 'game-launcher')
const to = path.join(__dirname, '..', 'seed')
fs.mkdirSync(to, { recursive: true })
for (const name of ['catalog.json', 'features.json', 'genres.json']) {
  const src = path.join(from, name)
  if (!fs.existsSync(src)) { console.log('no', name, 'to ship'); continue }
  const data = JSON.parse(fs.readFileSync(src, 'utf8'))
  // Only finished feature lists; a half-done refresh isn't worth shipping.
  if (name === 'features.json') for (const l of Object.values(data.lists || {})) { delete l.fresh; l.next = 0; l.done = l.names.length > 0 }
  fs.writeFileSync(path.join(to, name), JSON.stringify(data))
  console.log('seed', name, Math.round(fs.statSync(path.join(to, name)).size / 1024) + 'KB')
}
