import { BrowserWindow } from 'electron'

// How far the app can get on its own with a link, best first:
// 0 = the app gets the file by itself, 1 = a plain download page, 2 = the host asks for a human check,
// 3 = ad link-shortener or link-protector page (always a human check).
export type Tier = 0 | 1 | 2 | 3

const AUTO_HOSTS = ['buzzheavier.com', 'bzzhr.to', 'flashbang.sh', 'trashbytes.net', 'pixeldrain.com', 'mediafire.com']
const PLAIN_HOSTS = ['gofile.io', 'qiwi.gg', 'datanodes.to', 'krakenfiles.com', 'drive.google.com']
const CHECK_HOSTS = ['filesyard.com', 'vikingfile.com', 'megadb.net', '1fichier.com', 'mega.nz', 'filekeeper', 'fileq']
const SHORTENERS = ['filecrypt.cc', 'tpi.li', 'oii.la', 'shrinkme', 'clksz.com', 'ouo.io', 'ouo.press', 'linkvertise', 'adf.ly', 'exe.io', 'shorte']
const FILE_EXT = /\.(rar|zip|7z|iso|exe|bin|tar|gz)(\?|$)/i

const hostOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }

// GameBounty links look like /api/dl/<game>/<base64 of the real link>; the real link tells us the host.
export function innerUrl(url: string): string {
  const m = url.match(/\/api\/dl\/[^/]+\/([A-Za-z0-9_-]+)$/)
  if (!m) return url
  try { return Buffer.from(m[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString() } catch { return url }
}

export function tierOf(url: string): Tier {
  const real = innerUrl(url)
  const host = hostOf(real)
  let pathname = ''
  try { pathname = new URL(real).pathname } catch {}
  if (/fileditch/.test(host) || FILE_EXT.test(pathname)) return 0
  if (AUTO_HOSTS.some(h => host.endsWith(h))) return 0
  if (PLAIN_HOSTS.some(h => host.endsWith(h))) return 1
  if (SHORTENERS.some(h => host.includes(h))) return 3
  if (CHECK_HOSTS.some(h => host.includes(h))) return 2
  return 2
}

export const hostLabel = (url: string) => hostOf(innerUrl(url)).replace(/^(its)?fileditchfiles\.\w+$/, 'fileditch') || 'link'

export const HUMAN_CHECK = /^(Just a moment|Attention Required|Checking your browser)/i
const SOCIAL = /facebook|twitter|x\.com|discord|reddit|telegram|t\.me|youtube|steampowered|steamdb|instatus|gravatar|wordpress/

// Reads a game page in a hidden browser window (for sites that only open in a real browser, like SteamRIP)
// and returns the links on it that lead off-site to a download. Gives up if the page stays on a bot check.
export async function linksFromBrowser(url: string, partition: string): Promise<{ label: string; url: string }[]> {
  const win = new BrowserWindow({ show: false, webPreferences: { partition, contextIsolation: true, nodeIntegration: false, sandbox: true } })
  try {
    await win.loadURL(url).catch(() => {})
    for (let i = 0; i < 15 && HUMAN_CHECK.test(win.webContents.getTitle()); i++) await new Promise(r => setTimeout(r, 1000))
    if (HUMAN_CHECK.test(win.webContents.getTitle())) return []
    const links: { label: string; url: string }[] = await win.webContents.executeJavaScript(`[...document.querySelectorAll('a[href]')]
      .filter(a => a.hostname && a.hostname !== location.hostname)
      .map(a => ({ label: a.textContent.trim().slice(0, 60), url: a.href }))`)
    return links.filter(l => /^https?:/.test(l.url) && !SOCIAL.test(hostOf(l.url)) && (/download|mirror/i.test(l.label) || tierOf(l.url) < 2))
  } catch {
    return []
  } finally {
    if (!win.isDestroyed()) win.destroy()
  }
}

// What the app does by itself on each page it lands on while getting a file. Every step is the same as
// pressing that page's own download button; none of them get past a captcha or bot check.
export const PAGE_STEPS: { match: RegExp; script: string }[] = [
  {
    // Buzzheavier and its mirrors: the Download button asks the site for the file's address, then goes there.
    match: /(^|\.)(buzzheavier\.com|bzzhr\.to|flashbang\.sh|trashbytes\.net)$/,
    script: `(async () => {
      const a = document.querySelector('a[hx-get*="/download"]')
      if (!a) return null
      const r = await fetch(a.getAttribute('hx-get'), { headers: { 'hx-request': 'true', 'hx-current-url': location.href } })
      return r.headers.get('hx-redirect')
    })()`,
  },
  {
    // AnkerGames: press the "Direct download" button; its next page has a human check the user does.
    match: /(^|\.)ankergames\.net$/,
    script: `(() => {
      const b = document.querySelector('[x-on\\\\:click\\\\.prevent^="generateDownloadUrl"], [\\\\@click\\\\.prevent^="generateDownloadUrl"]')
      if (b) b.click()
      return null
    })()`,
  },
]
