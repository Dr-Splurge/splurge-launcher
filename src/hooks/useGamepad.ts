import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { across, isRecomps, stepPlace } from '../core/nav'

// Standard gamepad layout (Xbox names; PlayStation is the same positions).
const A = 0, B = 1, X = 2, Y = 3, LB = 4, RB = 5, START = 9, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
const REPEAT_DELAY = 400
const REPEAT_EVERY = 110

type Dir = 'up' | 'down' | 'left' | 'right'

const setNativeValue = (el: HTMLInputElement | HTMLSelectElement, value: string) => {
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value')!.set!.call(el, value)
  el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }))
}
export { setNativeValue }

const key = (el: Element, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true }))

// A popup (screenshot viewer, on-screen keyboard) keeps the controller inside it.
const scope = (): ParentNode => [...document.querySelectorAll('[data-gamepad-trap]')].pop() || document

function candidates(): HTMLElement[] {
  return [...scope().querySelectorAll<HTMLElement>(FOCUSABLE)].filter(el => {
    if (el.getAttribute('tabindex') === '-1') return false // mouse-only buttons (window controls, LB/RB hints)
    const r = el.getBoundingClientRect()
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'
  })
}

const isRange = (el: Element | null): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === 'range'
const isText = (el: Element | null): el is HTMLInputElement | HTMLTextAreaElement =>
  el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /^(text|search|url|email|number|)$/.test(el.type))

function focusEl(el: HTMLElement | undefined) {
  if (!el) return
  // Passing over a text box with the controller mustn't pop up Steam's or Windows' keyboard: the box is read-only
  // while the controller is on it. A unlocks it for Steam's keyboard on the Deck, or opens the app's own elsewhere.
  if (isText(el) && document.documentElement.dataset.gamepad && !el.readOnly) {
    el.dataset.padReadonly = '1'
    el.readOnly = true
  }
  el.focus({ preventScroll: true })
  el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: document.documentElement.classList.contains('reduce-motion') ? 'auto' : 'smooth' })
}

const region = (el: Element) => el.closest('nav, main, [data-gamepad-trap]')

// Where the controller was on each page, so going back returns to the same game.
const memory = new Map<string, number>()
let last: HTMLElement | null = null

// Focuses the remembered spot on this page, or its first item. Retries while the page is still loading.
function restore(tries = 6) {
  const cur = document.activeElement
  if (cur && cur !== document.body && candidates().includes(cur as HTMLElement)) return
  const items = candidates()
  const i = memory.get(location.hash)
  if (i != null && !items[i] && tries > 0) return void setTimeout(() => restore(tries - 1), 300)
  // A fresh page starts on its first real item, not a text box (which would want typing straight away).
  focusEl((i != null && items[i]) || items.find(el => el.closest('main') && !isText(el)) || items.find(el => el.closest('main')) || items[0])
}

// Picks the closest element in the pressed direction, preferring ones lined up with the current one.
// Moves stay in the same area (tab bar or page); up from the top of a page reaches the tabs.
// Left/right only move along the same row, except to and from a side nav.
// Down past a list's last item (data-pad-end) stays there; from the rest of its row the tabs below are still reached.
function move(dir: Dir, last: HTMLElement | null) {
  const items = candidates()
  const cur = document.activeElement as HTMLElement | null
  if (!cur || !items.includes(cur)) {
    if (last && items.includes(last)) return focusEl(last)
    return restore(0)
  }
  const vertical = dir === 'up' || dir === 'down'
  const area = region(cur)
  const pick = (anyArea: boolean) => best(cur, dir, items.filter(el => anyArea || region(el) === area))
  focusEl(pick(false) || (vertical ? (dir === 'down' && cur.closest('[data-pad-end]') ? undefined : pick(true)) : sideways(cur, dir as 'left' | 'right', items)))
}

// A side nav (data-pad-side) is its own area: when left/right finds nothing, look there, and from there back to the page.
// A side list inside the page (settings sections) always lets right into what it lists, whatever row that is on.
function sideways(cur: HTMLElement, dir: 'left' | 'right', items: HTMLElement[]) {
  const near = (to: HTMLElement[]) => to[across(cur.getBoundingClientRect(), dir, to.map(el => el.getBoundingClientRect()))]
  const lists = [...scope().querySelectorAll('main nav[data-pad-side]')]
  const list = lists.find(n => n.parentElement!.contains(cur))
  if (list && list.contains(cur) === (dir === 'right')) {
    const to = items.filter(el => dir === 'right' ? !list.contains(el) && list.parentElement!.contains(el) : list.contains(el))
    const found = near(to) ?? to.find(el => el.hasAttribute('aria-current')) ?? to[0]
    if (found) return found
  }
  const side = scope().querySelector('nav[data-pad-side]')
  if (!side) return
  const from = region(cur)
  return near(items.filter(el => from === side ? !side.contains(el) && el.closest('main')
    : (from?.tagName === 'MAIN' || !!list?.contains(cur)) && side.contains(el)))
}

function best(cur: HTMLElement, dir: Dir, items: HTMLElement[]) {
  const vertical = dir === 'up' || dir === 'down'
  const a = cur.getBoundingClientRect()
  const ax = a.left + a.width / 2, ay = a.top + a.height / 2
  const ahead: { el: HTMLElement; main: number; score: number }[] = []
  for (const el of items) {
    if (el === cur) continue
    const r = el.getBoundingClientRect()
    const dx = r.left + r.width / 2 - ax, dy = r.top + r.height / 2 - ay
    // main: distance ahead; cross: sideways gap (0 when the two overlap, e.g. same row or column)
    const gapX = Math.max(0, r.left - a.right, a.left - r.right), gapY = Math.max(0, r.top - a.bottom, a.top - r.bottom)
    const [main, cross] =
      dir === 'right' ? [r.left - a.right, gapY] : dir === 'left' ? [a.left - r.right, gapY]
      : dir === 'down' ? [r.top - a.bottom, gapX] : [a.top - r.bottom, gapX]
    const isAhead = dir === 'right' ? dx > 1 : dir === 'left' ? dx < -1 : dir === 'down' ? dy > 1 : dy < -1
    if (!isAhead || main < -Math.min(a.width, a.height) / 2 || (!vertical && cross > 0)) continue
    ahead.push({ el, main: Math.max(0, main), score: cross + Math.abs(vertical ? dx : dy) * 0.01 })
  }
  // Nearest row (or column) first, then the item in it that lines up best.
  const nearest = Math.min(...ahead.map(c => c.main))
  return ahead.filter(c => c.main <= nearest + 30).sort((x, y) => x.score - y.score)[0]?.el
}

function scrollArea(): HTMLElement | null {
  let el = document.activeElement as HTMLElement | null
  while (el && el !== document.body) {
    if (el.scrollHeight > el.clientHeight && /auto|scroll/.test(getComputedStyle(el).overflowY)) return el
    el = el.parentElement
  }
  return document.querySelector<HTMLElement>('main')
}

// Lets the whole app be used with a controller: D-pad/left stick moves, A selects, B goes back,
// LB/RB switch places, right stick scrolls. Returns whether a controller is being used.
export function useGamepad() {
  const navigateNow = useNavigate()
  const pageKey = useLocation().key
  const nav = useRef(navigateNow)
  nav.current = navigateNow
  const [active, setActive] = useState(false)

  useEffect(() => {
    const navigate = (to: any, options?: any) => nav.current(to, options)
    const prev: boolean[] = []
    let read = navigator.getGamepads
    let held: Dir | null = null, heldSince = 0, lastRepeat = 0
    let frame = 0

    const markActive = () => {
      if (!document.documentElement.dataset.gamepad) {
        document.documentElement.dataset.gamepad = '1'
        setActive(true)
      }
    }
    const onMouse = () => {
      if (!document.documentElement.dataset.gamepad) return
      delete document.documentElement.dataset.gamepad
      setActive(false)
      unlockTextBoxes()
    }
    // Back on mouse or keyboard: text boxes can be typed in again.
    const unlockTextBoxes = () => {
      for (const el of document.querySelectorAll<HTMLInputElement>('[data-pad-readonly]')) {
        el.readOnly = false
        delete el.dataset.padReadonly
      }
    }
    // Typing on a real keyboard into a box the controller locked unlocks it first, so the key still goes in.
    const onType = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.dataset?.padReadonly && (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete')) unlockTextBoxes()
    }
    // Arrow keys move between items too (the Deck's controls can send arrow keys, and so can a keyboard).
    // In a text box only up/down leave it; left/right still move the cursor.
    const onKey = (e: KeyboardEvent) => {
      const dir = ({ ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' } as const)[e.key as string]
      const el = document.activeElement as HTMLElement | null
      if (!dir || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
      if (el?.closest('[data-gamepad-keys]') || el instanceof HTMLTextAreaElement) return
      if ((isText(el) || isRange(el)) && (dir === 'left' || dir === 'right')) return
      e.preventDefault()
      markActive()
      move(dir, last)
    }
    const onFocus = (e: FocusEvent) => {
      if (!(e.target instanceof HTMLElement) || !e.target.matches(FOCUSABLE)) return
      last = e.target
      const i = candidates().indexOf(e.target)
      if (i >= 0 && !e.target.closest('[data-gamepad-trap]')) memory.set(window.location.hash, i)
    }

    const direction = (dir: Dir) => {
      const el = document.activeElement as HTMLElement | null
      // Some popups (the screenshot viewer) use arrow keys themselves.
      if (el?.closest('[data-gamepad-keys]')) return key(el, { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' }[dir])
      // A slider takes left and right itself. One with no key handler of its own is stepped here.
      if (isRange(el) && (dir === 'left' || dir === 'right')) {
        const e = new KeyboardEvent('keydown', { key: dir === 'left' ? 'ArrowLeft' : 'ArrowRight', bubbles: true, cancelable: true })
        if (el.dispatchEvent(e)) {
          if (dir === 'left') el.stepDown()
          else el.stepUp()
          el.dispatchEvent(new Event('input', { bubbles: true }))
          el.dispatchEvent(new Event('change', { bubbles: true }))
        }
        return
      }
      move(dir, last)
    }

    const press = (b: number) => {
      // A screen with its own use for a button (TV mode) takes it here.
      if (!window.dispatchEvent(new CustomEvent('gamepad-button', { detail: b, cancelable: true }))) return
      const el = document.activeElement as HTMLElement | null
      const inPopup = !!el?.closest('[data-gamepad-trap]')
      if (b === A && el && el !== document.body) {
        if (el.matches('[data-gamepad-keys]')) return
        if (el instanceof HTMLSelectElement) {
          setNativeValue(el, el.options[(el.selectedIndex + 1) % el.options.length].value)
        } else if (isText(el)) {
          if (window.api?.deck) {
            // Steam Deck: unlock the box and focus it again, which brings up Steam's own keyboard.
            el.blur()
            el.readOnly = false
            delete el.dataset.padReadonly
            el.focus()
          } else {
            window.dispatchEvent(new CustomEvent('gamepad-keyboard', { detail: el }))
          }
        } else {
          el.click()
        }
      } else if (b === A) {
        move('down', last)
      } else if (b === B) {
        if (inPopup) key(el!, 'Escape')
        else navigate(-1)
      } else if (b === X && inPopup) {
        key(el!, 'Backspace')
      } else if (b === X && el !== document.body) { // body would match the first heart on the page
        // The heart sits inside the game tile, so it can't be selected on its own.
        el?.querySelector<HTMLElement>('[data-fav]')?.click()
      } else if (b === START && inPopup) {
        key(el!, 'Enter')
      } else if (b === Y && !inPopup) {
        if (isRecomps(window.location.hash.slice(1))) navigate('/recomps/discover', { state: { search: Date.now() } })
        else navigate('/search')
      } else if (b === LB || b === RB) {
        navigate(stepPlace(window.location.hash.slice(1).split('?')[0] || '/', b === RB ? 1 : -1))
      }
    }

    const loop = () => {
      frame = requestAnimationFrame(loop)
      // A download or Collect window in front has its own controller support.
      if (!document.hasFocus()) return
      // Swapping buttons changes the mapping mid-press: what is down then is not a new press.
      const remapped = read !== navigator.getGamepads
      read = navigator.getGamepads
      const pad = [...navigator.getGamepads()].find(p => p?.connected)
      if (!pad) return
      const btn = (i: number) => !!pad.buttons[i]?.pressed
      const [lx = 0, ly = 0, , ry = 0] = pad.axes

      for (const b of [A, B, X, Y, LB, RB, START]) {
        if (btn(b) && !prev[b] && !remapped) { markActive(); press(b) }
        prev[b] = btn(b)
      }

      const dir: Dir | null =
        btn(UP) || ly < -0.5 ? 'up' : btn(DOWN) || ly > 0.5 ? 'down'
        : btn(LEFT) || lx < -0.5 ? 'left' : btn(RIGHT) || lx > 0.5 ? 'right' : null
      const now = performance.now()
      if (dir !== held) {
        held = dir
        heldSince = lastRepeat = now
        if (dir) { markActive(); direction(dir) }
      } else if (dir && now - heldSince > REPEAT_DELAY && now - lastRepeat > REPEAT_EVERY) {
        lastRepeat = now
        direction(dir)
      }

      if (Math.abs(ry) > 0.2) {
        markActive()
        scrollArea()?.scrollBy(0, ry * 22)
      }
    }

    // Steam Deck's virtual keyboard sends each letter twice (synthetic keydown + direct text insertion).
    // Suppress the keydown path for printable characters so only the direct insertion goes through.
    const onDeckKey = (e: KeyboardEvent) => {
      if (!window.api?.deck) return
      if (!isText(e.target as Element | null)) return
      if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) e.preventDefault()
    }

    frame = requestAnimationFrame(loop)
    window.addEventListener('mousemove', onMouse)
    window.addEventListener('mousedown', onMouse)
    document.addEventListener('focusin', onFocus)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keydown', onType, true)
    window.addEventListener('keydown', onDeckKey, true)
    return () => {
      window.removeEventListener('keydown', onDeckKey, true)
      window.removeEventListener('keydown', onType, true)
      cancelAnimationFrame(frame)
      window.removeEventListener('mousemove', onMouse)
      window.removeEventListener('mousedown', onMouse)
      document.removeEventListener('focusin', onFocus)
      window.removeEventListener('keydown', onKey)
    }
  }, [])

  // On a new page, put the controller back where it was (or on the first item).
  useEffect(() => {
    last = null
    if (document.documentElement.dataset.gamepad) setTimeout(restore, 300)
  }, [pageKey])

  return active
}
