// The saved look, kept free of React and the DOM so tests can load it.
export type Look = { look: 'daylight' | 'hattrick'; theme: 'dark' | 'light' }
export const KEY = 'splurge-look'
export const DEFAULT: Look = { look: 'daylight', theme: 'dark' }

// Each half falls back on its own, so one bad value doesn't lose the other.
export function readLook(raw: string | null): Look {
  let v: Partial<Record<keyof Look, unknown>> = {}
  try { v = JSON.parse(raw ?? '') ?? {} } catch { /* nothing saved, or not JSON */ }
  return {
    look: v.look === 'hattrick' || v.look === 'daylight' ? v.look : DEFAULT.look,
    theme: v.theme === 'light' || v.theme === 'dark' ? v.theme : DEFAULT.theme,
  }
}

// The look a profile file carries; null for one from before looks, which changes nothing.
export const profileLook = (data: { look?: unknown }) => data.look ? readLook(JSON.stringify(data.look)) : null
