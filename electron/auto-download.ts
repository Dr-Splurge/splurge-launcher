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
    // AnkerGames game page: call generateDownloadUrl to get the signed download link, then navigate there.
    // AnkerGames download page (/download/...): after the Turnstile check, click the download button.
    match: /(^|\.)ankergames\.net$/,
    script: `(async () => {
      if (location.pathname.startsWith('/download')) {
        const guide = () => {
          const cf = document.querySelector('.ag-turnstile, iframe[src*="turnstile"], .cf-turnstile, [id*="turnstile"]')
          if (!cf || document.getElementById('ag-pad-hint')) return
          cf.scrollIntoView({ block: 'center', behavior: 'smooth' })
          const box = document.createElement('div')
          box.id = 'ag-pad-hint'
          box.style.cssText = 'position:relative;margin:16px auto;max-width:420px;text-align:center'
          box.innerHTML = '<div style="border:3px solid #e94560;border-radius:12px;padding:12px;animation:ag-glow 1.5s ease-in-out infinite;margin-bottom:8px">' +
            '<style>@keyframes ag-glow{0%,100%{box-shadow:0 0 8px #e9456066}50%{box-shadow:0 0 20px #e94560cc}}</style></div>' +
            '<div style="color:#eee;font:600 15px sans-serif;background:#000c;border-radius:999px;padding:8px 20px;display:inline-block">' +
            '\\u24B6 Tick the box, then the download starts by itself</div>'
          const wrapper = box.firstElementChild
          cf.parentNode.insertBefore(box, cf)
          wrapper.appendChild(cf)
        }
        for (let i = 0; i < 30; i++) {
          const el = document.querySelector('.download-page')
          const ad = el?.__x?.$data || el?._x_dataStack?.[0]
          if (ad?.state === 'ready' || ad?.state === 'downloading') {
            if (ad.handleDownloadClick) ad.handleDownloadClick()
            return null
          }
          if (i === 2) guide()
          await new Promise(r => setTimeout(r, 1000))
        }
        return null
      }
      const csrf = document.querySelector('meta[name="csrf-token"]')?.content || ''
      const btn = document.querySelector('.download-button')
      if (!btn) return null
      const m = [...btn.attributes].find(a => a.value.includes('generateDownloadUrl'))?.value?.match(/generateDownloadUrl\\((\\d+)\\)/)
      if (!m) return null
      const r = await fetch('/generate-download-url/' + m[1], {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrf },
        body: '{}'
      })
      const data = await r.json()
      if (data.success && data.download_url) return data.download_url
      return null
    })()`,
  },
]
