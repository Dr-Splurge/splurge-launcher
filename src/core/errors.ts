// Electron wraps errors from the app's main process in its own wording, which means nothing to players.
export const cleanError = (e: any) => String(e?.message || e).replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')
