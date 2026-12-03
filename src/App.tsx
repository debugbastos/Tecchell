import { Suspense, lazy, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { RouterProvider, matchPath, useLocation } from './lib/router'
import { StoreProvider, useUI } from './context/StoreContext'
import { AuthProvider } from './context/AuthContext'
import { CatalogProvider, useCatalog } from './context/CatalogContext'
import { BottomNav, CategoriesSheet, CategoryBar, DeviceModal, Header, MobileMenu, NotificationsDrawer } from './components/layout/Header'
import { Footer } from './components/layout/Footer'
import { CartDrawer, CompareTray, CookieBanner, Toasts, WhatsAppFloat } from './components/layout/Overlays'
import { Splash } from './components/layout/Splash'
import { applyTracking, trackPage } from './lib/analytics'
import { reducedMotion, useRevealObserver } from './lib/motion'
import Home from './pages/Home'
import Catalog from './pages/Catalog'
import ProductPage from './pages/ProductPage'
import Cart from './pages/Cart'
import Checkout from './pages/Checkout'
import { OrderConfirmation, TrackOrder } from './pages/Orders'
import { Compare, Wishlist } from './pages/Lists'
import { Account, NewPassword } from './pages/Account'
import { About, Contact, FaqPage, NotFound, PrivacyPolicy, ReturnsPolicy, ShippingPolicy, TermsOfUse } from './pages/InfoPages'

const AdminApp = lazy(() => import('./admin/AdminApp'))

type Route = [string, (p: Record<string, string>) => ReactNode]

const ROUTES: Route[] = [
  ['/', () => <Home />],
  ['/loja', () => <Catalog />],
  ['/ofertas', () => <Catalog offers />],
  ['/categoria/:slug', (p) => <Catalog key={p.slug} slug={p.slug} />],
  ['/produto/:slug', (p) => <ProductPage key={p.slug} slug={p.slug} />],
  ['/carrinho', () => <Cart />],
  ['/checkout', () => <Checkout />],
  ['/pedido/:number', (p) => <OrderConfirmation number={p.number} />],
  ['/acompanhar', () => <TrackOrder />],
  ['/meus-pedidos', () => <Account section="pedidos" />],
  ['/conta', () => <Account />],
  ['/conta/nova-senha', () => <NewPassword />],
  ['/conta/pedidos/:number', (p) => <Account section="pedidos" order={p.number} />],
  ['/conta/:section', (p) => <Account section={p.section} />],
  ['/favoritos', () => <Wishlist />],
  ['/comparar', () => <Compare />],
  ['/sobre', () => <About />],
  ['/contato', () => <Contact />],
  ['/duvidas', () => <FaqPage />],
  ['/trocas-e-devolucoes', () => <ReturnsPolicy />],
  ['/entregas-e-pagamentos', () => <ShippingPolicy />],
  ['/politica-de-privacidade', () => <PrivacyPolicy />],
  ['/termos-de-uso', () => <TermsOfUse />],
]

function Routes() {
  const { pathname } = useLocation()
  const ui = useUI()
  const { version } = useCatalog()

  useEffect(() => {
    trackPage(pathname)
  }, [pathname])

  useEffect(() => {
    applyTracking()
  }, [version])

  useEffect(() => {
    if (ui.panel && ui.panel !== 'menu') ui.close()
    // fecha painéis ao trocar de página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  for (const [pattern, render] of ROUTES) {
    const params = matchPath(pattern, pathname)
    // a versão do catálogo remonta a página quando os dados do banco chegam
    if (params) return <div key={version}>{render(params)}</div>
  }
  return <NotFound />
}

/** Transição curta entre páginas + entrada das seções ao rolar */
function usePageMotion(ref: { current: HTMLElement | null }) {
  const { pathname } = useLocation()
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const el = ref.current
    if (!el || reducedMotion() || !el.animate) return
    el.animate(
      [
        { opacity: 0 },
        { opacity: 1 },
      ],
      // só opacidade: transformar o <main> deslocaria as barras fixas de dentro dele
      { duration: 280, easing: 'cubic-bezier(.2,.7,.2,1)' },
    )
  }, [pathname, ref])
  useRevealObserver(ref, pathname)
}

function StoreShell() {
  const mainRef = useRef<HTMLElement | null>(null)
  usePageMotion(mainRef)
  const [intro, setIntro] = useState(() => {
    try {
      return !sessionStorage.getItem('techcell:intro')
    } catch {
      return false
    }
  })
  const done = useCallback(() => {
    try {
      sessionStorage.setItem('techcell:intro', '1')
    } catch {
      /* ignore */
    }
    setIntro(false)
  }, [])

  return (
    <>
      {intro && <Splash onDone={done} />}
      <a
        href="#conteudo"
        className="skip-link"
        onClick={(e) => {
          e.preventDefault()
          document.getElementById('conteudo')?.focus()
        }}
      >
        Pular para o conteúdo
      </a>
      <Header />
      <CategoryBar />
      <main id="conteudo" tabIndex={-1} ref={mainRef}>
        <Routes />
      </main>
      <Footer />
      <BottomNav />
      <MobileMenu />
      <CategoriesSheet />
      <NotificationsDrawer />
      <DeviceModal />
      <CartDrawer />
      <CompareTray />
      <WhatsAppFloat />
      <CookieBanner />
      <Toasts />
    </>
  )
}

function Shell() {
  const { pathname } = useLocation()
  if (pathname === '/admin' || pathname.startsWith('/admin/'))
    return (
      <Suspense fallback={<div className="admin-loading">Carregando o painel…</div>}>
        <AdminApp />
        <Toasts />
      </Suspense>
    )
  return <StoreShell />
}

export default function App() {
  return (
    <RouterProvider>
      <CatalogProvider>
        <AuthProvider>
          <StoreProvider>
            <Shell />
          </StoreProvider>
        </AuthProvider>
      </CatalogProvider>
    </RouterProvider>
  )
}
