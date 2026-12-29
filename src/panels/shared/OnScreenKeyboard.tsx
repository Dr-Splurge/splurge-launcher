import { useEffect, useState } from 'react'
import { Button, Dialog, Glyph } from '../../ui'
import { setNativeValue } from '../../hooks/useGamepad'

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl\'', 'zxcvbnm-:.']

// On-screen keyboard for typing into a box with a controller. Opens when A is pressed on a text box.
// Mount it after the screen, so its trap is the last one while it is open.
export function OnScreenKeyboard() {
  const [input, setInput] = useState<HTMLInputElement | null>(null)
  const [text, setText] = useState('')

  useEffect(() => {
    const open = (e: Event) => {
      const el = (e as CustomEvent).detail
      setInput(el)
      setText(el.value)
    }
    window.addEventListener('gamepad-keyboard', open)
    return () => window.removeEventListener('gamepad-keyboard', open)
  }, [])

  if (!input) return null

  const type = (v: string) => {
    setText(v)
    setNativeValue(input, v)
  }
  const close = (submit: boolean) => {
    const el = input
    setInput(null)
    el.focus()
    if (submit) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  }
  const key = (label: string, onClick: () => void) => <Button key={label} onClick={onClick}>{label}</Button>

  return (
    <Dialog wide label="Keyboard" onClose={() => close(false)}>
      <div className="p-keyboard flex flex-col items-center gap-2"
        onKeyDown={e => {
          if (e.key === 'Backspace') type(text.slice(0, -1))
          if (e.key === 'Enter') { e.preventDefault(); close(true) }
        }}>
        <div className="p-keyboard-text self-stretch px-4 py-3">
          {text || <span className="p-keyboard-hint">{input.placeholder}</span>}<span className="animate-pulse">|</span>
        </div>
        {ROWS.map(row => (
          <div key={row} className="flex flex-wrap justify-center gap-2">
            {[...row].map(c => key(c.toUpperCase(), () => type(text + c)))}
          </div>
        ))}
        <div className="flex justify-center gap-2">
          {key('Space', () => type(text + ' '))}
          {key('⌫ Delete', () => type(text.slice(0, -1)))}
          {key('Done', () => close(true))}
        </div>
        <p className="flex items-center justify-center gap-2">
          <Glyph k="X" /> Delete <Glyph k="Start" /> Done <Glyph k="B" /> Cancel
        </p>
      </div>
    </Dialog>
  )
}
