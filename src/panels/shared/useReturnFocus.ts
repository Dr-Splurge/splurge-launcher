import { useEffect, useState } from 'react'

// Dialog does not give the focus back, so a popup puts it back on whatever opened it.
export function useReturnFocus() {
  const [from] = useState(() => document.activeElement as HTMLElement | null)
  useEffect(() => () => { setTimeout(() => { if (document.activeElement === document.body && from?.isConnected) from.focus() }) }, [])
}
