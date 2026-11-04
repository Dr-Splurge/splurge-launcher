import { ipcRenderer } from 'electron'

// Controller support for website windows (download pages, Collect games).
// A pointer moves with the left stick; the D-pad jumps it between links and buttons; A clicks for real
// (sent as a mouse click by the app, so it works on anything, including boxes inside frames).

const A = 0, B = 1, VIEW = 8, UP = 12, DOWN = 13, LEFT = 14, RIGHT = 15
const CLICKABLE = 'a[href], button, input:not([type=hidden]), select, textarea, summary, label, [role=button], [role=link], [onclick], [tabindex]:not([tabindex="-1"])'
type Dir = 'up' | 'down' | 'left' | 'right'

let x = innerWidth / 2, y = innerHeight / 2
let shown = false
let ui: { cursor: HTMLElement; ring: HTMLElement; hint: HTMLElement } | null = null

function makeUi() {
  const host = document.createElement('div')
  host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:2147483647'
  const root = host.attachShadow({ mode: 'closed' })
  root.innerHTML = `
    <style>
      .cursor { position:fixed; width:22px; height:22px; margin:-11px 0 0 -11px; border-radius:50%;
        background:rgba(233,69,96,.35); border:3px solid #e94560; box-shadow:0 0 0 2px #fff8; transition:transform .08s }
      .cursor.down { transform:scale(.7) }
      .ring { position:fixed; border:3px solid #e94560; border-radius:6px; display:none }
      .hint { position:fixed; bottom:12px; left:50%; transform:translateX(-50%); padding:8px 16px; border-radius:999px;
        background:#000c; color:#eee; font:12px 'Segoe UI',sans-serif; white-space:nowrap }
    </style>
    <div class="ring"></div><div class="cursor"></div>
    <div class="hint">D-pad Jump to links · Left stick Move · Ⓐ Click · Ⓑ Back · Right stick Scroll · View Close window</div>`
  document.documentElement.appendChild(host)
  ui = { cursor: root.querySelector('.cursor')!, ring: root.querySelector('.ring')!, hint: root.querySelector('.hint')! }
}

function draw(target?: Element | null) {
  if (!ui) makeUi()
  x = Math.min(Math.max(x, 0), innerWidth - 1)
  y = Math.min(Math.max(y, 0), innerHeight - 1)
  ui!.cursor.style.left = x + 'px'
  ui!.cursor.style.top = y + 'px'
  const el = target ?? document.elementFromPoint(x, y)?.closest(CLICKABLE)
  if (el) {
    const r = el.getBoundingClientRect()
    Object.assign(ui!.ring.style, { display: 'block', left: r.left - 3 + 'px', top: r.top - 3 + 'px', width: r.width + 'px', height: r.height + 'px' })
  } else {
    ui!.ring.style.display = 'none'
  }
}

// Our own clicks and scrolls arrive as mouse events; don't mistake them for the real mouse.
let ownInputUntil = 0
const send = (channel: string, ...args: number[]) => {
  ownInputUntil = performance.now() + 400
  ipcRenderer.send(channel, ...args)
}

function show() {
  if (shown) return
  shown = true
  draw()
  ui!.hint.style.display = ''
}

const visible = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.width > 2 && r.height > 2 && getComputedStyle(el).visibility !== 'hidden'
}

// Nearest clickable thing in the pressed direction: closest row (or column) first, then best lined up.
function jump(dir: Dir) {
  const vertical = dir === 'up' || dir === 'down'
  const cands: { el: Element; main: number; cross: number }[] = []
  for (const el of document.querySelectorAll(CLICKABLE)) {
    if (!visible(el)) continue
    const r = el.getBoundingClientRect()
    const dx = r.left + r.width / 2 - x, dy = r.top + r.height / 2 - y
    // Distance ahead of the pointer; the item must start past it (so items in the same column aren't "right").
    const main = dir === 'right' ? r.left - x : dir === 'left' ? x - r.right : dir === 'down' ? r.top - y : y - r.bottom
    if (main < -4) continue
    const gapX = Math.max(0, r.left - x, x - r.right), gapY = Math.max(0, r.top - y, y - r.bottom)
    cands.push({ el, main: Math.max(0, main) + Math.abs(vertical ? dx : dy) * 0.01, cross: vertical ? gapX : gapY })
  }
  if (!cands.length) {
    // Nothing more that way: scroll instead.
    if (vertical) scrollBy({ top: (dir === 'down' ? 1 : -1) * innerHeight * 0.6, behavior: 'smooth' })
    return
  }
  // Same row (or column) as the pointer first; otherwise the closest overall.
  const inLine = cands.filter(c => c.cross === 0)
  const pick = (inLine.length ? inLine.sort((a, b) => a.main - b.main) : cands.sort((a, b) => a.main + a.cross * 2 - b.main - b.cross * 2))[0].el
  pick.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' as ScrollBehavior })
  const r = pick.getBoundingClientRect()
  x = r.left + r.width / 2
  y = r.top + r.height / 2
  draw(pick)
}

const prev: boolean[] = []
let held: Dir | null = null, heldSince = 0, lastRepeat = 0

function loop() {
  requestAnimationFrame(loop)
  if (!document.hasFocus()) return
  const pad = [...navigator.getGamepads()].find(p => p?.connected)
  if (!pad) return
  const btn = (i: number) => !!pad.buttons[i]?.pressed
  const [lx = 0, ly = 0, , ry = 0] = pad.axes

  // Left stick: free pointer, faster the further it's pushed.
  const dz = (v: number) => Math.abs(v) < 0.18 ? 0 : Math.sign(v) * (Math.abs(v) - 0.18) / 0.82
  const mx = dz(lx), my = dz(ly)
  if (mx || my) {
    show()
    x += mx * Math.abs(mx) * 16 + mx * 2
    y += my * Math.abs(my) * 16 + my * 2
    draw()
  }

  if (Math.abs(ry) > 0.2) {
    show()
    send('pad:scroll', x, y, -ry * 40)
  }

  const dir: Dir | null = btn(UP) ? 'up' : btn(DOWN) ? 'down' : btn(LEFT) ? 'left' : btn(RIGHT) ? 'right' : null
  const now = performance.now()
  if (dir !== held) {
    held = dir
    heldSince = lastRepeat = now
    if (dir) { show(); jump(dir) }
  } else if (dir && now - heldSince > 400 && now - lastRepeat > 120) {
    lastRepeat = now
    jump(dir)
  }

  for (const b of [A, B, VIEW]) {
    const down = btn(b)
    if (down && !prev[b]) {
      show()
      if (b === A) {
        ui?.cursor.classList.add('down')
        send('pad:click', x, y)
      } else if (b === B) {
        if (history.length > 1) history.back()
        else ipcRenderer.send('pad:close')
      } else {
        ipcRenderer.send('pad:close')
      }
    }
    if (!down && prev[b] && b === A) ui?.cursor.classList.remove('down')
    prev[b] = down
  }
}

addEventListener('mousemove', e => {
  // Mouse takes over: hide the controller pointer until the controller is used again.
  // (Pages also get still "mousemove"s after scrolling; those have no movement.)
  if (!shown || !ui || performance.now() < ownInputUntil || (!e.movementX && !e.movementY)) return
  shown = false
  ui.cursor.style.left = '-100px'
  ui.ring.style.display = 'none'
  ui.hint.style.display = 'none'
})
addEventListener('DOMContentLoaded', () => requestAnimationFrame(loop))
