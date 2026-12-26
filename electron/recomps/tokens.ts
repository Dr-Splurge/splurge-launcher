// Access tokens per host, stored only as text Electron's safeStorage encrypted. Electron's part is passed in.
import fs from 'node:fs'
import path from 'node:path'

export interface SafeStorage {
  isEncryptionAvailable(): boolean
  getSelectedStorageBackend?(): string // Linux only
  encryptString(text: string): Buffer
  decryptString(data: Buffer): string
}

const HOST = /^[a-z0-9-]+(\.[a-z0-9-]+)+(:\d{1,5})?$/

export function createTokens(file: string, safe: SafeStorage, platform: string = process.platform) {
  function load(): Record<string, string> {
    try {
      const data = JSON.parse(fs.readFileSync(file, 'utf8'))
      return Object.fromEntries(Object.entries(data ?? {}).filter((e): e is [string, string] => HOST.test(e[0]) && typeof e[1] === 'string'))
    } catch {
      return {}
    }
  }

  // Why tokens can't be kept here, or null.
  function unavailable() {
    if (platform === 'linux' && /^(basic_text|unknown)$/.test(safe.getSelectedStorageBackend?.() ?? '')) {
      return "Tokens can't be saved safely: there is no keyring (GNOME Keyring or KWallet) to encrypt them with. Set one up, then restart."
    }
    return safe.isEncryptionAvailable() ? null : "Tokens can't be saved safely: this computer's secure storage isn't available."
  }

  return {
    unavailable,
    hosts: () => Object.keys(load()).sort(),
    get(host: string): string | undefined {
      const data = load()[host]
      if (!data || unavailable()) return
      try { return safe.decryptString(Buffer.from(data, 'base64')) } catch { return }
    },
    set(host: string, token: string | null) {
      host = String(host).trim().toLowerCase()
      if (!HOST.test(host)) throw new Error('Not a valid host name.')
      const all = load()
      if (token === null) delete all[host]
      else {
        const why = unavailable()
        if (why) throw new Error(why)
        const t = typeof token === 'string' ? token.trim() : ''
        if (!/^[\x21-\x7e]{1,500}$/.test(t)) throw new Error("That doesn't look like a token.")
        all[host] = safe.encryptString(t).toString('base64')
      }
      fs.mkdirSync(path.dirname(file), { recursive: true })
      fs.writeFileSync(file + '.tmp', JSON.stringify(all), { mode: 0o600 })
      fs.renameSync(file + '.tmp', file)
    },
  }
}
export type Tokens = ReturnType<typeof createTokens>
