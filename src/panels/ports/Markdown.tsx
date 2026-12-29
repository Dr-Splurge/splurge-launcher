import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type RefObject } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { recomps } from '../api'

const resolve = (url: string, base?: string) => { try { return new URL(url, base) } catch { return null } }
const slugify = (s: string) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-')

// Catalog text is untrusted: only plain formatting survives, images are https only, links never move the window.
function clean(markdown: string, rawBase?: string, htmlBase?: string, isHtml?: boolean, fold?: boolean) {
  const html = isHtml ? markdown : marked.parse(markdown.replace(/\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/g, '**$1**'), { async: false }) as string
  const body = DOMPurify.sanitize(html, {
    RETURN_DOM: true,
    FORBID_TAGS: ['style', 'form', 'iframe', 'input', 'button', 'textarea', 'select', 'video', 'audio', 'source', 'picture', 'svg', 'math', 'link', 'meta', 'base', 'map', 'area', 'dialog'],
    FORBID_ATTR: ['style', 'id', 'name', 'class', 'srcset', 'background', 'tabindex', 'autofocus', 'usemap'],
    ALLOW_DATA_ATTR: false,
  }) as HTMLElement
  for (const a of body.querySelectorAll('a[href]')) {
    const href = a.getAttribute('href')!
    if (href.startsWith('#')) continue
    const url = resolve(href, htmlBase ?? rawBase)
    if (url && /^https?:$/.test(url.protocol)) a.setAttribute('href', url.href)
    else a.removeAttribute('href')
  }
  for (const img of body.querySelectorAll('img')) {
    const url = resolve(img.getAttribute('src') ?? '', rawBase ?? htmlBase)
    if (url?.protocol !== 'https:') { img.remove(); continue }
    img.setAttribute('src', url.href)
    img.setAttribute('loading', 'lazy')
    if (!img.closest('a')) img.setAttribute('tabindex', '0')
  }
  if (fold) foldHeadings(body)
  return body.innerHTML
}

// Each heading below the title folds what is under it.
function foldHeadings(body: HTMLElement) {
  const open: { level: number; box: HTMLElement }[] = []
  for (const node of [...body.childNodes]) {
    const level = node instanceof HTMLHeadingElement ? Number(node.tagName[1]) : 0
    while (level && open.length && open[open.length - 1].level >= level) open.pop()
    let into = open[open.length - 1]?.box ?? body
    if (level > 1) {
      const box = document.createElement('details'), summary = document.createElement('summary')
      box.open = true
      summary.tabIndex = 0
      summary.className = 'cursor-pointer'
      summary.style.display = 'list-item'
      ;(node as HTMLElement).style.display = 'inline'
      summary.append(node)
      box.append(summary)
      into.append(box)
      open.push({ level, box })
    } else into.append(node)
  }
}

export function Viewer({ images, start, close }: { images: string[]; start: number; close: () => void }) {
  const [i, setI] = useState(start)
  const step = (by: number) => setI(n => (n + by + images.length) % images.length)
  return (
    <div data-gamepad-trap data-gamepad-keys tabIndex={0} ref={el => el?.focus()} role="dialog" aria-label="Picture viewer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-10"
      onClick={close}
      onKeyDown={e => {
        if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); close() }
        if (e.key === 'ArrowLeft') step(-1)
        if (e.key === 'ArrowRight') step(1)
      }}>
      <img src={images[i]} alt="" className="max-h-full max-w-full object-contain" />
      <p className="absolute bottom-3 text-xs text-gray-400">{images.length > 1 && `${i + 1} / ${images.length} · Left / Right · `}Esc to close</p>
    </div>
  )
}

// Search inside the page: matches are painted with the CSS highlight API, so the text itself is never changed.
function Find({ body, html }: { body: RefObject<HTMLDivElement | null>; html: string }) {
  const [query, setQuery] = useState('')
  const [at, setAt] = useState(0)
  const [matches, setMatches] = useState<Range[]>([])
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    const found: Range[] = []
    const needle = query.trim().toLowerCase()
    const walk = document.createTreeWalker(body.current!, NodeFilter.SHOW_TEXT)
    for (let node = walk.nextNode(); needle && node && found.length < 500; node = walk.nextNode()) {
      const text = node.textContent!.toLowerCase()
      for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + needle.length)) {
        const range = new Range()
        range.setStart(node, i)
        range.setEnd(node, Math.min(i + needle.length, node.textContent!.length))
        found.push(range)
      }
    }
    setMatches(found)
    setAt(0)
  }, [query, html, body])
  useEffect(() => {
    const range = matches[at]
    CSS.highlights.set('find', new Highlight(...matches))
    CSS.highlights.set('find-current', new Highlight(...(range ? [range] : [])))
    const el = range?.startContainer.parentElement
    for (let d = el?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true
    el?.scrollIntoView({ block: 'center' })
    return () => { CSS.highlights.delete('find'); CSS.highlights.delete('find-current') }
  }, [matches, at])
  useEffect(() => {
    const open = (e: globalThis.KeyboardEvent) => { if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); input.current?.focus(); input.current?.select() } }
    window.addEventListener('keydown', open)
    return () => window.removeEventListener('keydown', open)
  }, [])
  const step = (by: number) => matches.length && setAt((at + by + matches.length) % matches.length)
  const button = 'rounded-md bg-white/10 px-2.5 py-1 text-sm hover:bg-white/20 disabled:opacity-40'
  return (
    <div className="sticky top-0 z-10 mb-3 flex items-center justify-end gap-1.5">
      <style>{'::highlight(find){background:#7b2fff99;color:#fff}::highlight(find-current){background:#ff6b35;color:#fff}'}</style>
      <input ref={input} value={query} onChange={e => setQuery(e.target.value)} placeholder="Find on this page (Ctrl+F)" aria-label="Find on this page"
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1) }
          if (e.key === 'Escape' && query) { e.stopPropagation(); setQuery('') }
        }}
        className="w-56 rounded-lg border border-white/10 bg-surface-dark px-3 py-1 text-sm text-white focus:border-accent" />
      <span className="w-14 text-center text-xs tabular-nums text-muted" role="status">{query.trim() ? `${matches.length ? at + 1 : 0}/${matches.length}` : ''}</span>
      <button className={button} disabled={!matches.length} aria-label="Previous match" onClick={() => step(-1)}>↑</button>
      <button className={button} disabled={!matches.length} aria-label="Next match" onClick={() => step(1)}>↓</button>
    </div>
  )
}

// `html`: the text is already HTML (GameBanana); it is cleaned the same way.
export function Markdown({ text, rawBase, htmlBase, find, html: isHtml }: { text: string; rawBase?: string; htmlBase?: string; find?: boolean; html?: boolean }) {
  const body = useRef<HTMLDivElement>(null)
  const html = useMemo(() => clean(text, rawBase, htmlBase, isHtml, find), [text, rawBase, htmlBase, isHtml, find])
  const [viewer, setViewer] = useState<{ images: string[]; start: number; from: HTMLElement } | null>(null)

  const act = (e: MouseEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const link = target.closest('a')
    if (link) {
      e.preventDefault()
      const href = link.getAttribute('href')
      if (href?.startsWith('#')) {
        const heading = [...e.currentTarget.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(h => slugify(h.textContent ?? '') === href.slice(1))
        for (let d = heading?.closest('details'); d; d = d.parentElement?.closest('details')) d.open = true
        heading?.scrollIntoView({ behavior: 'smooth' })
      } else if (href) recomps.openLink(href).catch(() => {})
    } else if (target instanceof HTMLImageElement && target.tabIndex === 0) {
      e.preventDefault()
      const all = [...e.currentTarget.querySelectorAll<HTMLImageElement>('img[tabindex]')]
      setViewer({ images: all.map(i => i.src), start: all.indexOf(target), from: target })
    }
  }
  return (
    <>
      {find && <Find body={body} html={html} />}
      <div ref={body} className="readme" onClick={act} onAuxClick={e => e.preventDefault()}
        onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLImageElement) act(e) }}
        dangerouslySetInnerHTML={{ __html: html }} />
      {viewer && <Viewer images={viewer.images} start={viewer.start} close={() => { viewer.from.focus(); setViewer(null) }} />}
    </>
  )
}
