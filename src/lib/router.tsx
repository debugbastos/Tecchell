import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'

interface Loc {
  pathname: string
  search: string
  hash: string
}

interface NavigateOptions {
  replace?: boolean
  scroll?: boolean
}

interface RouterValue {
  loc: Loc
  navigate: (to: string, opts?: NavigateOptions) => void
}

/**
 * Modo hash: usado quando o site é aberto como arquivo (file://) ou quando o
 * <html> tem data-router="hash" (versão de visualização em um único index.html).
 * Publicado normalmente (Vercel/Netlify), usa URLs limpas.
 */
export const HASH_MODE =
  typeof window !== 'undefined' &&
  (window.location.protocol === 'file:' || document.documentElement.dataset.router === 'hash')

const read = (): Loc => {
  if (HASH_MODE) {
    const raw = window.location.hash.slice(1) || '/'
    const u = new URL(raw.startsWith('/') ? raw : `/${raw}`, 'http://local')
    return { pathname: u.pathname, search: u.search, hash: '' }
  }
  return { pathname: window.location.pathname, search: window.location.search, hash: window.location.hash }
}

/** Endereço que vai no href dos links */
export const toHref = (to: string) => (HASH_MODE ? `#${to}` : to)

const RouterContext = createContext<RouterValue | null>(null)

export function RouterProvider({ children }: { children: ReactNode }) {
  const [loc, setLoc] = useState<Loc>(read)

  useEffect(() => {
    const onPop = () => setLoc(read())
    window.addEventListener('popstate', onPop)
    if (HASH_MODE) window.addEventListener('hashchange', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      window.removeEventListener('hashchange', onPop)
    }
  }, [])

  const navigate = useCallback((to: string, opts: NavigateOptions = {}) => {
    const url = new URL(to, 'http://local')
    if (HASH_MODE) {
      const target = `#${url.pathname}${url.search}`
      if (target !== window.location.hash) {
        if (opts.replace) window.history.replaceState(null, '', target)
        else window.history.pushState(null, '', target)
        setLoc(read())
      }
      if (opts.scroll !== false) window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
      return
    }
    const next = url.pathname + url.search + url.hash
    const current = window.location.pathname + window.location.search + window.location.hash
    if (next !== current) {
      if (opts.replace) window.history.replaceState(null, '', next)
      else window.history.pushState(null, '', next)
      setLoc(read())
    }
    if (opts.scroll !== false) {
      if (url.hash) {
        requestAnimationFrame(() => document.getElementById(url.hash.slice(1))?.scrollIntoView())
      } else {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
      }
    }
  }, [])

  const value = useMemo(() => ({ loc, navigate }), [loc, navigate])
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
}

const useRouter = () => {
  const ctx = useContext(RouterContext)
  if (!ctx) throw new Error('RouterProvider ausente')
  return ctx
}

export const useLocation = () => useRouter().loc
export const useNavigate = () => useRouter().navigate

export function useSearchParams() {
  const { loc, navigate } = useRouter()
  const params = useMemo(() => new URLSearchParams(loc.search), [loc.search])
  const setParams = useCallback(
    (next: URLSearchParams, opts: NavigateOptions = { replace: true, scroll: false }) => {
      const qs = next.toString()
      navigate(loc.pathname + (qs ? `?${qs}` : ''), opts)
    },
    [loc.pathname, navigate],
  )
  return [params, setParams] as const
}

export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const clean = (s: string) => s.replace(/\/+$/, '') || '/'
  const p = clean(pattern).split('/')
  const a = clean(pathname).split('/')
  if (p.length !== a.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(a[i])
    else if (p[i] !== a[i]) return null
  }
  return params
}

type LinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  to: string
  replace?: boolean
  children?: ReactNode
}

export function Link({ to, replace, onClick, target, children, ...rest }: LinkProps) {
  const navigate = useNavigate()
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    if (target && target !== '_self') return
    e.preventDefault()
    navigate(to, { replace })
  }
  return (
    <a href={toHref(to)} onClick={handle} target={target} {...rest}>
      {children}
    </a>
  )
}

export function NavLink({ to, className, end, ...rest }: LinkProps & { end?: boolean }) {
  const { pathname } = useLocation()
  const base = to.split('?')[0]
  const active = end ? pathname === base : pathname === base || pathname.startsWith(base + '/')
  return <Link to={to} className={className} aria-current={active ? 'page' : undefined} {...rest} />
}
