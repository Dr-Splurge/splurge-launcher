// Loaded into the app's main process before main.js (electron -r). Keeps everything inside UI_ROOT:
// --user-data-dir alone leaves downloads, the recomps apps folder, saves and Steam pointing at real folders.
const { app, shell, dialog, Notification } = require('electron')
const fs = require('fs')
const path = require('path')
const net = require('net')
const cp = require('child_process')

const root = process.env.UI_ROOT
if (!root) throw new Error('UI_ROOT is not set')
const names = ['appData', 'userData', 'sessionData', 'home', 'documents', 'desktop', 'downloads']
for (const n of names) {
  fs.mkdirSync(path.join(root, n), { recursive: true })
  app.setPath(n, path.join(root, n))
}

// Nothing may reach outside: no programs, links, folders, dialogs or registry.
shell.openExternal = async () => {}
shell.openPath = async () => ''
shell.showItemInFolder = () => {}
shell.writeShortcutLink = () => false
dialog.showOpenDialog = async () => ({ canceled: true, filePaths: [] })
dialog.showSaveDialog = async () => ({ canceled: true })
dialog.showMessageBox = async () => ({ response: 0 })
dialog.showErrorBox = (t, c) => console.error(t, c)
app.setAsDefaultProtocolClient = app.removeAsDefaultProtocolClient = () => false
app.setLoginItemSettings = () => {}
Notification.prototype.show = () => {}
for (const f of ['spawn', 'execFile', 'exec', 'fork', 'spawnSync', 'execFileSync', 'execSync']) {
  const real = cp[f]
  cp[f] = (cmd, ...rest) => {
    const text = `${cmd} ${Array.isArray(rest[0]) ? rest[0].join(' ') : ''}`
    if (text.toLowerCase().includes(root.toLowerCase()) || /\breg(\.exe)?\b.*\b(add|delete|import)\b/i.test(text)) throw new Error('blocked by the UI test: ' + text)
    return real(cmd, ...rest)
  }
}

if (process.env.UI_OFFLINE === '1') {
  app.commandLine.appendSwitch('proxy-server', '127.0.0.1:9') // the window and net.fetch
  const connect = net.Socket.prototype.connect // Node's own requests
  net.Socket.prototype.connect = function (...args) {
    const o = Array.isArray(args[0]) ? args[0][0] : args[0]
    const host = typeof o === 'object' ? (o.path ? 'localhost' : o.host || 'localhost') : typeof args[1] === 'string' ? args[1] : 'localhost'
    if (/^(localhost|127\.|::1)/.test(host)) return connect.apply(this, args)
    process.nextTick(() => this.destroy(new Error('offline (UI test)')))
    return this
  }
}

// Off the screen, out of the taskbar, never full screen.
app.on('browser-window-created', (_, w) => {
  w.setPosition(-4000, 0)
  w.setSkipTaskbar(true)
  w.setFullScreen = w.maximize = w.focus = w.center = () => {}
  w.show = () => w.showInactive()
})

app.whenReady().then(() => fs.writeFileSync(path.join(root, 'paths.json'), JSON.stringify(Object.fromEntries(names.map(n => [n, app.getPath(n)])))))
