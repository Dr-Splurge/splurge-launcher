import type { CSSProperties } from 'react'
import './panels.css'

// A small round mark. `color` is the user's own (a collection's); `on` is for on/off.
export const Dot = ({ color, on }: { color?: string; on?: boolean }) =>
  <span aria-hidden="true" data-on={on || undefined} style={color ? { '--dot': color } as CSSProperties : undefined} className="p-dot inline-block w-3 h-3 rounded-full shrink-0" />
