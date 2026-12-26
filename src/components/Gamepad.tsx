import { useEffect, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { isRecomps } from '../recomps/nav'
import { setNativeValue, useGamepad } from '../hooks/useGamepad'
import { Glyph } from './Glyph'

const ROWS = ['1234567890', 'qwertyuiop', 'asdfghjkl\'', 'zxcvbnm-:.']

// On-screen keyboard for typing into a box with a controller. Opens when A is pressed on a text box.
function OnScreenKeyboard() {
  const [input, setInput] = useState<HTMLInputElement | HTMLTextAreaElement | null>(null)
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
    setNativeValue(input as HTMLInputElement, v)
  }
  const close = (submit: boolean) => {
    const el = input
    setInput(null)
    el.focus()
    if (submit) el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
  }
  const keyBtn = (label: string, onClick: () => void, wide = '') => (
    <button key={label} onClick={onClick}
      className={`h-12 ${wide || 'w-12'} rounded-lg bg-surface-light text-white text-lg hover:bg-accent/40 focus:bg-accent focus:outline-none`}>
      {label}
    </button>
  )

  return (
    <div data-gamepad-trap className="fixed inset-0 z-[60] bg-black/70 flex items-end justify-center pb-10"
      onKeyDown={e => {
        if (e.key === 'Escape') close(false)
        if (e.key === 'Backspace') type(text.slice(0, -1))
        if (e.key === 'Enter') { e.preventDefault(); close(true) }
      }}
      ref={el => { if (el && !el.contains(document.activeElement)) el.querySelector<HTMLElement>('button')?.focus() }}>
      <div className="bg-surface rounded-xl p-5 shadow-2xl space-y-3">
        <div className="bg-surface-dark rounded-lg px-4 py-3 text-white text-lg min-h-[3rem] min-w-[40rem]">
          {text || <span className="text-muted">{input.placeholder}</span>}<span className="animate-pulse text-accent">|</span>
        </div>
        {ROWS.map(row => (
          <div key={row} className="flex gap-2 justify-center">
            {[...row].map(c => keyBtn(c.toUpperCase(), () => type(text + c)))}
          </div>
        ))}
        <div className="flex gap-2 justify-center">
          {keyBtn('Space', () => type(text + ' '), 'w-48')}
          {keyBtn('⌫ Delete', () => type(text.slice(0, -1)), 'w-32')}
          {keyBtn('Done', () => close(true), 'w-32')}
        </div>
        <p className="flex items-center justify-center gap-2 text-xs text-muted">
          <Glyph k="X" /> Delete <Glyph k="Start" /> Done <Glyph k="B" /> Cancel
        </p>
      </div>
    </div>
  )
}

// Controller support for the whole app, plus Big Picture style button hints along the bottom.
// The hints are also buttons, so mouse users get Back and Search there too.
// `bare`: without the hint bar (TV mode draws its own).
export function GamepadLayer({ bare = false }: { bare?: boolean }) {
  useGamepad()
  const navigate = useNavigate()
  const recomps = isRecomps(useLocation().pathname)
  const hint = (k: string[], label: string, onClick?: () => void) => (
    <button tabIndex={-1} onClick={onClick} disabled={!onClick}
      className="flex items-center gap-2 px-2 py-1 rounded-md text-sm text-gray-200 enabled:hover:bg-white/10 disabled:cursor-default">
      {k.map(g => <Glyph key={g} k={g} />)}
      <span>{label}</span>
    </button>
  )
  return (
    <>
      <OnScreenKeyboard />
      {!bare && <footer className="relative z-20 h-12 flex items-center justify-end gap-3 px-6 bg-gradient-to-t from-black/60 to-transparent select-none">
        {hint(['A'], 'Select')}
        {hint(['B'], 'Back', () => navigate(-1))}
        {!recomps && hint(['X'], 'Favorite')}
        {hint(['Y'], 'Search', () => (recomps ? navigate('/recomps/discover', { state: { search: Date.now() } }) : navigate('/search')))}
        {hint(['LB', 'RB'], 'Switch tab')}
      </footer>}
    </>
  )
}
