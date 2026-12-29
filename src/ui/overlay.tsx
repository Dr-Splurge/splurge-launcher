import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Button } from './controls'

const fields = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea, [tabindex="0"]'

type DialogProps = { children: ReactNode; wide?: boolean; onClose: () => void; menu?: boolean; style?: CSSProperties; label?: string }

// The backdrop traps the pad and Tab. A popup that changes step keeps the focus inside,
// and so does a click on its text or blank space: the box itself takes the focus.
export function Dialog({ children, wide, onClose, menu, style, label }: DialogProps) {
  const box = useRef<HTMLDivElement>(null)
  const first = () => (box.current?.querySelector<HTMLElement>('[data-autofocus]') ?? box.current?.querySelector<HTMLElement>(fields))?.focus()
  useEffect(() => {
    first()
    const seen = new MutationObserver(() => { if (document.activeElement === document.body) first() })
    seen.observe(box.current!, { childList: true, subtree: true, attributes: true, attributeFilter: ['disabled'] })
    return () => seen.disconnect()
  }, [])
  return (
    <div data-gamepad-trap data-menu={menu || undefined} className="ui-backdrop"
      onKeyDown={e => {
        if (e.key === 'Escape') { e.stopPropagation(); onClose() }
        if (e.key !== 'Tab') return
        const items = [...box.current!.querySelectorAll<HTMLElement>(fields)].filter(el => el.checkVisibility()) // a look may hide some
        const edge = e.shiftKey ? items[0] : items[items.length - 1]
        if (!items.length || document.activeElement === edge || (e.shiftKey && document.activeElement === box.current)) { e.preventDefault(); (e.shiftKey ? items[items.length - 1] : items[0])?.focus() }
      }}
      onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={box} role="dialog" aria-modal="true" aria-label={label} data-wide={wide || undefined} style={style} tabIndex={-1} className="ui-dialog !outline-none ![box-shadow:var(--shadow)]">
        {children}
      </div>
    </div>
  )
}

export function Sheet({ title, children, actions }: { title: string; children?: ReactNode; actions: ReactNode }) {
  return (
    <>
      <h2 className="ui-sheet-title">{title}</h2>
      {children && <div className="ui-sheet-body">{children}</div>}
      <div className="ui-sheet-actions">{actions}</div>
    </>
  )
}

export type MenuItem = [string, (() => unknown) | false | undefined]

// Daylight drops it under whatever opened it; Hat Trick ignores the position and uses a bottom sheet.
export function Menu({ title, items, onClose }: { title: string; items: MenuItem[]; onClose: () => void }) {
  // Read while rendering: the dialog takes the focus right after.
  const [from] = useState(() => document.activeElement !== document.body ? document.activeElement?.getBoundingClientRect() : undefined)
  const list = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<CSSProperties>()
  useLayoutEffect(() => {
    const box = list.current?.closest<HTMLElement>('.ui-dialog')
    if (!from || !box) return
    const w = box.offsetWidth, h = box.offsetHeight
    const x = Math.max(8, Math.min(from.left, innerWidth - w - 8))
    const y = from.bottom + 4 + h <= innerHeight - 8 ? from.bottom + 4 : Math.max(8, from.top - 4 - h)
    setAt({ '--menu-x': `${x}px`, '--menu-y': `${y}px` } as CSSProperties)
  }, [from])
  return (
    <Dialog menu onClose={onClose} style={at} label={title}>
      <h2 className="ui-sheet-title">{title}</h2>
      <div ref={list} className="ui-menu">
        {items.map(([text, fn]) => fn && <button key={text} type="button" onClick={() => { onClose(); fn() }}>{text}</button>)}
      </div>
      <Button className="ui-menu-close" onClick={onClose}>Close</Button>
    </Dialog>
  )
}

export function Toast({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return <div role="status" className="ui-toast"><span>{children}</span>{action}</div>
}
