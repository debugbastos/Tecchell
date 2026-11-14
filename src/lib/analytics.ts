import { STORE } from '../config/store'
import { readStorage, writeStorage } from './hooks'

/**
 * Estatísticas (Google Analytics) só com consentimento do visitante (LGPD).
 * A verificação do Search Console é só uma meta tag, sem rastreamento.
 */
export type Consent = 'all' | 'essential' | null

export const getConsent = (): Consent => readStorage<Consent>('consent', null)

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

let loadedId = ''

export function setConsent(c: Exclude<Consent, null>) {
  writeStorage('consent', c)
  writeStorage('privacy-ok', true)
  applyTracking()
}

/** Chamado quando as configurações chegam do banco e quando o visitante decide */
export function applyTracking() {
  if (typeof document === 'undefined') return
  if (STORE.analytics.gscToken && !document.head.querySelector('meta[name="google-site-verification"]')) {
    const m = document.createElement('meta')
    m.name = 'google-site-verification'
    m.content = STORE.analytics.gscToken
    document.head.appendChild(m)
  }
  const id = STORE.analytics.gaId
  if (!id || getConsent() !== 'all' || loadedId === id || location.protocol === 'file:') return
  loadedId = id
  window.dataLayer = window.dataLayer || []
  window.gtag = function gtag() {
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer!.push(arguments)
  }
  window.gtag('js', new Date())
  window.gtag('config', id, { anonymize_ip: true, send_page_view: false })
  const s = document.createElement('script')
  s.async = true
  s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`
  document.head.appendChild(s)
  trackPage(location.pathname)
}

export function trackPage(path: string) {
  if (!loadedId || !window.gtag || path.startsWith('/admin')) return
  window.gtag('event', 'page_view', { page_path: path, page_title: document.title })
}

/** Eventos de comércio (adicionar ao carrinho, iniciar checkout, pedido) */
export function trackEvent(name: string, params: Record<string, unknown> = {}) {
  if (!loadedId || !window.gtag) return
  window.gtag('event', name, { currency: 'BRL', ...params })
}
