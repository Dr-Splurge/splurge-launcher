import type { RecompsApi, RecompsEvents } from './types'

declare global {
  interface Window {
    recomps: {
      call(method: string, ...args: unknown[]): Promise<any>
      on(event: string, cb: (data: any) => void): () => void
    }
  }
}

export const recomps = new Proxy({} as RecompsApi, {
  get: (_, method: string) => (...args: unknown[]) => window.recomps.call(method, ...args),
})

export const onRecomps = <K extends keyof RecompsEvents>(event: K, cb: (data: RecompsEvents[K]) => void) => window.recomps.on(event, cb)

// Electron wraps errors as "Error invoking remote method 'x': Error: message".
export const errorText = (e: unknown) => String((e as Error)?.message ?? e).replace(/^Error invoking remote method '[^']*':\s*(\w*Error:\s*)?/, '')
