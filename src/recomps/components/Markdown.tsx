import { useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { marked } from 'marked'
import DOMPurify from 'dompurify'
import { recomps } from '../api'

const resolve = (url: string, base?: string) => { try { return new URL(url, base) } catch { return null } }
const slugify = (s: string) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, '').replace(/\s+/g, '-')

// Catalog text is untrusted: only plain formatting survives, images are https only, links never move the window.
function clean(markdown: string, rawBase?: string, htmlBase?: string) {
  const html = marked.parse(markdown.replace(/\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]/g, '**$1**'), { async: false }) as string
  const body = DOMPurify.sanitize(html, {
    RETURN_DOM: true,
    FORBID_TAGS: ['style', 'form', 'iframe', 'input', 'button', 'textarea', 'select', 'video', 'audio', 'source', 'picture', 'svg', 'math', 'link', 'meta', 'base', 'map', 'area'],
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
  return body.innerHTML
}

function Viewer({ images, start, close }: { images: string[]; start: number; close: () => void }) {
  const [i, setI] = useState(start)
  const step = (by: number) => setI(n => (n + by + images.length) % images.length)
  return (
    <div data-gamepad-trap data-gamepad-keys tabIndex={0} ref={el => el?.focus()} role="dialog" aria-label="Picture viewer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-10"
      onClick={close}
      onKeyDown={e => {
        if (e.key === 'Escape' || e.key === 'Enter') { e.preventDefault(); close() }
        if (e.key === 'ArrowLeft') step(-1)
        if (e.key === 'ArrowRight') step(1)
      }}>
      <img src={images[i]} alt="" className="max-h-full max-w-full object-contain" />
      <p className="absolute bottom-3 text-xs text-gray-400">{images.length > 1 && `${i + 1} / ${images.length} · Left / Right · `}Esc to close</p>
    </div>
  )
}

export function Markdown({ text, rawBase, htmlBase }: { text: string; rawBase?: string; htmlBase?: string }) {
  const html = useMemo(() => clean(text, rawBase, htmlBase), [text, rawBase, htmlBase])
  const [viewer, setViewer] = useState<{ images: string[]; start: number; from: HTMLElement } | null>(null)

  const act = (e: MouseEvent<HTMLDivElement> | KeyboardEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement
    const link = target.closest('a')
    if (link) {
      e.preventDefault()
      const href = link.getAttribute('href')
      if (href?.startsWith('#')) {
        const heading = [...e.currentTarget.querySelectorAll('h1,h2,h3,h4,h5,h6')].find(h => slugify(h.textContent ?? '') === href.slice(1))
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
      <div className="readme" onClick={act} onAuxClick={e => e.preventDefault()}
        onKeyDown={e => { if (e.key === 'Enter' && e.target instanceof HTMLImageElement) act(e) }}
        dangerouslySetInnerHTML={{ __html: html }} />
      {viewer && <Viewer images={viewer.images} start={viewer.start} close={() => { viewer.from.focus(); setViewer(null) }} />}
    </>
  )
}
