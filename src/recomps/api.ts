import type { RecompsApi, RecompsEvents } from './types'

declare global {
  interface Window {
    recomps: {
      call(method: string, ...args: unknown[]): Promise<any>
      on(event: string, cb: (data: any) => void): () => void
    }
  }
}

// Calls that open a system chooser: tv/Browser.tsx can answer them with its own instead. False: cancelled.
const choosers = ['pickFolder', 'pickImage', 'pickProgram', 'setupPick', 'pickSavePlace', 'pickSyncPlace', 'relocate']
let choose: (method: string, args: unknown[]) => Promise<boolean> = async () => true
export const setChooser = (fn: typeof choose) => { choose = fn }

export const recomps = new Proxy({} as RecompsApi, {
  get: (_, method: string) => choosers.includes(method)
    ? async (...args: unknown[]) => (await choose(method, args)) ? window.recomps.call(method, ...args) : method === 'relocate' ? false : null
    : (...args: unknown[]) => window.recomps.call(method, ...args),
})

export const onRecomps = <K extends keyof RecompsEvents>(event: K, cb: (data: RecompsEvents[K]) => void) => window.recomps.on(event, cb)

// Electron wraps errors as "Error invoking remote method 'x': Error: message".
export const errorText = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']*':\s*(\w*Error:\s*)?/, '')
