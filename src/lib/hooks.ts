import { useEffect, useRef, useState } from 'react'
import { STORE } from '../config/store'

const PREFIX = 'techcell:'

export function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)
    return raw ? (JSON.parse(raw) as T) : fallback
  } catch {
    return fallback
  }
}

export function writeStorage<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* armazenamento indisponível (modo privado): segue só em memória */
  }
}

export function removeStorage(key: string) {
  try {
    window.localStorage.removeItem(PREFIX + key)
  } catch {
    /* ignore */
  }
}

/** useState que sobrevive ao recarregamento da página */
export function usePersistentState<T>(key: string, initial: T) {
  const [value, setValue] = useState<T>(() => readStorage(key, initial))
  useEffect(() => writeStorage(key, value), [key, value])
  return [value, setValue] as const
}

interface SeoOptions {
  title: string
  description?: string
  image?: string
  jsonLd?: object
  noindex?: boolean
}

const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

/** Título, descrição, Open Graph, canonical e dados estruturados por página */
export function useSeo({ title, description, image, jsonLd, noindex }: SeoOptions) {
  const json = jsonLd ? JSON.stringify(jsonLd) : ''
  useEffect(() => {
    const full = title === STORE.name ? `${STORE.name} | ${STORE.tagline}` : `${title} | ${STORE.name}`
    document.title = full
    setMeta('property', 'og:title', full)
    if (description) {
      setMeta('name', 'description', description)
      setMeta('property', 'og:description', description)
    }
    if (image) setMeta('property', 'og:image', STORE.siteUrl + image)
    setMeta('name', 'robots', noindex ? 'noindex' : 'index, follow')

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
    if (!canonical) {
      canonical = document.createElement('link')
      canonical.rel = 'canonical'
      document.head.appendChild(canonical)
    }
    canonical.href = STORE.siteUrl + window.location.pathname

    let script: HTMLScriptElement | null = null
    if (json) {
      script = document.createElement('script')
      script.type = 'application/ld+json'
      script.dataset.seo = 'page'
      script.textContent = json
      document.head.appendChild(script)
    }
    return () => script?.remove()
  }, [title, description, image, json, noindex])
}

/** Trava a rolagem do body enquanto um painel está aberto */
export function useBodyLock(active: boolean) {
  useEffect(() => {
    if (!active) return
    const prev = document.body.style.overflow
    const gap = window.innerWidth - document.documentElement.clientWidth
    document.body.style.overflow = 'hidden'
    document.body.style.paddingRight = gap > 0 ? `${gap}px` : ''
    return () => {
      document.body.style.overflow = prev
      document.body.style.paddingRight = ''
    }
  }, [active])
}

/** Fecha com Esc e devolve o foco ao elemento que abriu o painel */
export function useDialogFocus(open: boolean, onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    const node = ref.current
    const focusables = () =>
      Array.from(
        node?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea, [tabindex]:not([tabindex="-1"])',
        ) ?? [],
      ).filter((el) => el.offsetParent !== null)

    requestAnimationFrame(() => (node?.querySelector<HTMLElement>('[data-autofocus]') ?? focusables()[0])?.focus())

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeRef.current()
      }
      if (e.key === 'Tab') {
        const list = focusables()
        if (!list.length) return
        const first = list[0]
        const last = list[list.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      opener?.focus?.()
    }
  }, [open])

  return ref
}

export function useMediaQuery(query: string) {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setMatches(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return matches
}

export const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/* -------- Vistos recentemente -------- */
export function pushRecentlyViewed(slug: string) {
  const list = readStorage<string[]>('recent', []).filter((s) => s !== slug)
  list.unshift(slug)
  writeStorage('recent', list.slice(0, 12))
}
export const getRecentlyViewed = () => readStorage<string[]>('recent', [])
