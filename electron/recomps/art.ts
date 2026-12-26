// The user's own pictures: <userData>/recomps/art/<key>/<slot>.png|jpg.
import { dialog, nativeImage, type BrowserWindow } from 'electron'
import fs from 'node:fs'
import path from 'node:path'
import { findSteamAppId } from '../metadata'
import type { ArtSlot, Entry } from '../../src/recomps/types'
import type { Api } from './api'
import { fetchImage, imageSize, pictureData } from './checks'
import type { Extra } from './extra'

interface Deps {
  dir: string; api: Api; extra: Extra; headers: Record<string, string>
  window: () => BrowserWindow | null
  taken?: import('./browse').Browse['taken']
  need: (key: unknown) => Entry
  changed: () => void
}

const WIDTH: Record<ArtSlot, number> = { cover: 600, hero: 1920, logo: 800, icon: 256 }
const STEAM: Record<ArtSlot, string> = { cover: 'library_600x900.jpg', hero: 'library_hero.jpg', logo: 'logo.png', icon: 'library_600x900.jpg' }
const MAX = 10 * 1024 * 1024
const UNREADABLE = "That isn't a picture this app can read. Use a PNG, JPG, WebP or GIF."

export function createArt(d: Deps) {
  const root = path.join(d.dir, 'art')
  const cache = new Map<string, string>()
  const picked = new Set<string>() // the only files the window may name
  const slotOf = (slot: unknown) => {
    if (typeof slot !== 'string' || !Object.hasOwn(WIDTH, slot)) throw new Error('Not a picture slot.')
    return slot as ArtSlot
  }
  const remove = (key: string, slot: ArtSlot) => { for (const ext of ['png', 'jpg']) fs.rmSync(path.join(root, key, `${slot}.${ext}`), { force: true }) }

  async function convert(buf: Buffer, width: number): Promise<{ ext: 'png' | 'jpg'; data: Buffer }> {
    const size = imageSize(buf)
    if (!size || !size.width || !size.height) throw new Error(UNREADABLE)
    if (size.width * size.height > 40_000_000) throw new Error('That picture has too many pixels.')
    if (size.type === 'png' || size.type === 'jpg') {
      let img = nativeImage.createFromBuffer(buf)
      if (img.isEmpty()) throw new Error(UNREADABLE)
      if (img.getSize().width > width) img = img.resize({ width, quality: 'best' })
      return size.type === 'jpg' ? { ext: 'jpg', data: img.toJPEG(90) } : { ext: 'png', data: img.toPNG() }
    }
    // nativeImage can't read WebP or GIF (first frame), but the window's browser engine can.
    const window = d.window()
    if (!window) throw new Error('Open the window first.')
    const png: string = await window.webContents.executeJavaScript(`(async () => {
      const image = await createImageBitmap(new Blob([Uint8Array.from(atob('${buf.toString('base64')}'), c => c.charCodeAt(0))]))
      const scale = Math.min(1, ${width} / image.width)
      const canvas = new OffscreenCanvas(Math.round(image.width * scale) || 1, Math.round(image.height * scale) || 1)
      canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/png' })).arrayBuffer())
      let out = ''
      for (let i = 0; i < bytes.length; i += 32768) out += String.fromCharCode(...bytes.subarray(i, i + 32768))
      return btoa(out)
    })()`).catch(() => { throw new Error(UNREADABLE) })
    return { ext: 'png', data: Buffer.from(png, 'base64') }
  }

  // A picture the user chose: a file from pickImage, or an address.
  async function load(from: any) {
    if (typeof from?.data === 'string') return pictureData(from.data, MAX)
    if (typeof from?.url === 'string') return fetchImage(from.url, MAX, { 'User-Agent': d.headers['User-Agent'] })
    if (!picked.has(from?.file)) throw new Error('Pick the picture again.')
    if (fs.statSync(from.file).size > MAX) throw new Error('That picture is too big (10 MB at most).')
    return fs.readFileSync(from.file)
  }

  // The picture behind the library.
  const behind = (ext: string) => path.join(d.dir, `background.${ext}`)
  let behindUrl: string | null = null

  return {
    convert,
    drop: (key: string) => fs.rmSync(path.join(root, key), { recursive: true, force: true }),
    methods: {
      async setArt(key: string, slot: ArtSlot, from: any) {
        const entry = d.need(key)
        const s = slotOf(slot)
        if (from === null) {
          remove(entry.key, s)
          delete entry.art?.[s]
        } else {
          const { ext, data } = await convert(await load(from), WIDTH[s])
          fs.mkdirSync(path.join(root, entry.key), { recursive: true })
          remove(entry.key, s)
          fs.writeFileSync(path.join(root, entry.key, `${s}.${ext}`), data)
          entry.art = { ...entry.art, [s]: Date.now() }
        }
        d.changed()
      },
      async pickImage() {
        const r = d.taken?.('file') ?? await dialog.showOpenDialog(d.window()!, { properties: ['openFile'], filters: [{ name: 'Pictures', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif'] }] })
        const file = r.canceled ? undefined : r.filePaths[0]
        if (file) picked.add(file)
        return file ?? null
      },
      async artData(key: string, slot: ArtSlot) {
        const entry = d.need(key)
        const s = slotOf(slot)
        if (!entry.art?.[s]) return null
        const id = `${entry.key}/${s}/${entry.art[s]}`
        let url = cache.get(id)
        if (!url) {
          for (const [ext, type] of [['png', 'png'], ['jpg', 'jpeg']]) {
            try { url = `data:image/${type};base64,` + fs.readFileSync(path.join(root, entry.key, `${s}.${ext}`), 'base64'); break } catch {}
          }
          if (!url) return null
          if (cache.size >= 60) cache.delete(cache.keys().next().value!)
          cache.set(id, url)
        }
        return url
      },
      async setBackground(from: any) {
        let picture: { ext: string; data: Buffer } | null = null
        if (from !== null) {
          const data = await load(from), size = imageSize(data)
          // GIF and WebP are kept as they are, so an animated one keeps moving (load() holds them to 10 MB).
          picture = (size?.type === 'gif' || size?.type === 'webp') && data.length <= MAX && size.width * size.height <= 40_000_000
            ? { ext: size.type, data } : await convert(data, WIDTH.hero)
        }
        for (const ext of ['png', 'jpg', 'gif', 'webp']) fs.rmSync(behind(ext), { force: true })
        if (picture) {
          fs.mkdirSync(d.dir, { recursive: true })
          fs.writeFileSync(behind(picture.ext), picture.data)
        }
        behindUrl = null
      },
      async background() {
        for (const [ext, type] of [['png', 'png'], ['jpg', 'jpeg'], ['gif', 'gif'], ['webp', 'webp']]) {
          if (behindUrl) break
          try { behindUrl = `data:image/${type};base64,` + fs.readFileSync(behind(ext), 'base64') } catch {}
        }
        return behindUrl
      },
      async artSearch(text: string, slot: ArtSlot) {
        const s = slotOf(slot)
        const q = typeof text === 'string' ? text.trim().slice(0, 200) : ''
        if (!q) return []
        const catalog = d.api.games(q).then(async r => {
          const found = await Promise.all(r.data.items.slice(0, 4).map(g => d.extra.game(g.slug).then(x => x.data.game, () => null)))
          return found.flatMap(g => {
            const art = g?.libraryArt
            const url = s === 'hero' ? art?.hero : s === 'logo' ? art?.logo : art?.capsule ?? g?.artwork
            return url ? [{ url, from: 'Catalog by Quiver' }] : []
          })
        }).catch(e => { console.error('recomps art search', e); return [] })
        const steam = findSteamAppId(q).then(async id => {
          if (!id) return []
          const url = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${id}/${STEAM[s]}`
          return (await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(8000) })).ok ? [{ url, from: 'Steam' }] : []
        }).catch(() => [])
        return (await Promise.all([catalog, steam])).flat()
      },
    },
  }
}
