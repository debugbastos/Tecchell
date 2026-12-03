import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from '../../lib/router'
import { Icon, categoryIcon } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { Drawer, EmptyState, Modal } from '../ui/Primitives'
import { CATEGORIES } from '../../data/categories'
import { PRODUCTS } from '../../data/products'
import { STORE } from '../../config/store'
import { useCart, useDevice, useToast, useUI, useWishlist } from '../../context/StoreContext'
import { useAuth } from '../../context/AuthContext'
import { DeviceChip, DeviceFinder } from '../product/ProductParts'
import { POPULAR_SEARCHES, suggest } from '../../lib/search'
import { deviceLabel } from '../../data/devices'
import { money } from '../../lib/commerce'
import { waLink } from '../../lib/whatsapp'
import { readStorage, writeStorage } from '../../lib/hooks'
import { useScrollDirection } from '../../lib/motion'

/* ---------------- Busca com autocompletar ---------------- */
type Option = { key: string; label: string; to: string; kind: 'cat' | 'device' | 'product' | 'all' | 'popular' | 'recent'; image?: string; meta?: string }

const pushRecentSearch = (q: string) => {
  const list = readStorage<string[]>('searches', []).filter((s) => s.toLowerCase() !== q.toLowerCase())
  writeStorage('searches', [q, ...list].slice(0, 6))
}

export function SearchBox({ id, placeholder = 'Busque capinha, carregador, modelo…' }: { id: string; placeholder?: string }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const [q, setQ] = useState(pathname === '/loja' ? params.get('q') ?? '' : '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const wrap = useRef<HTMLDivElement>(null)
  const listId = useId()

  useEffect(() => {
    setQ(pathname === '/loja' ? params.get('q') ?? '' : '')
  }, [pathname, params])

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDoc)
    return () => document.removeEventListener('mousedown', onDoc)
  }, [])

  const options = useMemo<Option[]>(() => {
    if (q.trim().length < 2) {
      const recent = readStorage<string[]>('searches', []).slice(0, 4)
      return [
        ...recent.map((s) => ({ key: 'r' + s, label: s, to: `/loja?q=${encodeURIComponent(s)}`, kind: 'recent' as const })),
        ...POPULAR_SEARCHES.filter((s) => !recent.includes(s)).map((s) => ({ key: s, label: s, to: `/loja?q=${encodeURIComponent(s)}`, kind: 'popular' as const })),
      ]
    }
    const s = suggest(q)
    return [
      ...s.categories.map((c) => ({ key: 'c' + c.slug, label: c.name, to: `/categoria/${c.slug}`, kind: 'cat' as const, meta: 'Categoria' })),
      ...s.devices.map((d) => ({ key: 'd' + d.id, label: `Acessórios para ${deviceLabel(d.id)}`, to: `/loja?ap=${d.id}`, kind: 'device' as const, meta: 'Aparelho' })),
      ...s.products.map((p) => ({ key: 'p' + p.id, label: p.name, to: `/produto/${p.slug}`, kind: 'product' as const, image: p.images[0], meta: money(p.price) })),
      { key: 'all', label: `Ver todos os resultados para “${q.trim()}”`, to: `/loja?q=${encodeURIComponent(q.trim())}`, kind: 'all' as const },
    ]
  }, [q, open])

  const go = (o?: Option) => {
    setOpen(false)
    setActive(-1)
    if (q.trim()) pushRecentSearch(q.trim())
    if (o) navigate(o.to)
    else if (q.trim()) navigate(`/loja?q=${encodeURIComponent(q.trim())}`)
    ;(document.activeElement as HTMLElement | null)?.blur()
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setOpen(true)
      setActive((a) => Math.min(options.length - 1, a + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => Math.max(-1, a - 1))
    } else if (e.key === 'Escape') {
      setOpen(false)
      setActive(-1)
    }
  }

  const short = q.trim().length < 2
  const productsCount = options.filter((o) => o.kind === 'product').length

  return (
    <div className="search" ref={wrap}>
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault()
          go(active >= 0 ? options[active] : undefined)
        }}
      >
        <label htmlFor={id} className="sr-only">
          Buscar produtos
        </label>
        <Icon name="search" size={19} className="search-icon" />
        <input
          id={id}
          type="search"
          value={q}
          placeholder={placeholder}
          autoComplete="off"
          enterKeyHint="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => {
            setQ(e.target.value)
            setOpen(true)
            setActive(-1)
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKey}
        />
        {q && (
          <button type="button" className="search-clear" aria-label="Limpar busca" onClick={() => setQ('')}>
            <Icon name="close" size={16} />
          </button>
        )}
        <button type="submit" className="search-go" aria-label="Buscar">
          <Icon name="search" size={17} />
        </button>
      </form>
      {open && (
        <div className="search-panel">
          {short ? (
            <p className="search-label">Buscas recentes e frequentes</p>
          ) : (
            productsCount === 0 && <p className="search-label">Nenhum produto com esse nome. Tente o modelo do celular ou o tipo de acessório.</p>
          )}
          <ul id={listId} role="listbox" aria-label="Sugestões" className={short ? 'search-chips' : ''}>
            {options.map((o, i) => (
              <li
                key={o.key}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={active === i}
                className={`search-opt search-opt-${o.kind} ${active === i ? 'is-active' : ''}`}
                onMouseDown={(e) => {
                  e.preventDefault()
                  go(o)
                }}
                onMouseEnter={() => setActive(i)}
              >
                {o.image && <img src={o.image} alt="" width={44} height={44} />}
                {o.kind === 'device' && <Icon name="phone" size={18} />}
                {o.kind === 'cat' && <Icon name="grid" size={18} />}
                {o.kind === 'popular' && <Icon name="search" size={15} />}
                {o.kind === 'recent' && <Icon name="history" size={15} />}
                <span className="search-opt-label">{o.label}</span>
                {o.meta && <span className="search-opt-meta">{o.meta}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/* ---------------- Ícone com contador ---------------- */
function Counter({ n, accent = false }: { n: number; accent?: boolean }) {
  if (!n) return null
  return <span className={`count ${accent ? 'count-accent' : ''}`}>{n > 99 ? '99+' : n}</span>
}

/* ---------------- Cabeçalho ---------------- */
export function Header() {
  const cart = useCart()
  const wishlist = useWishlist()
  const ui = useUI()
  const { user, profile, unread, isStaff } = useAuth()
  const [bump, setBump] = useState(false)
  const prevCount = useRef(cart.count)

  const scroll = useScrollDirection()

  useEffect(() => {
    if (cart.count > prevCount.current) {
      // espera a foto do produto "chegar" no ícone
      const t1 = window.setTimeout(() => setBump(true), 620)
      const t2 = window.setTimeout(() => setBump(false), 1100)
      prevCount.current = cart.count
      return () => {
        window.clearTimeout(t1)
        window.clearTimeout(t2)
      }
    }
    prevCount.current = cart.count
  }, [cart.count])

  const firstName = profile?.full_name?.split(' ')[0]

  return (
    <header className={`hdr ${scroll !== 'top' ? 'is-scrolled' : ''} ${scroll === 'down' ? 'is-compact' : ''}`}>
      {/* celular e tablet */}
      <div className="hdr-m">
        <div className="container hdr-m-row">
          <button type="button" className="icon-btn" aria-label="Abrir menu" onClick={() => ui.open('menu')}>
            <Icon name="menu" size={23} />
          </button>
          <Link to="/" className="hdr-m-logo" aria-label={`${STORE.name}, página inicial`}>
            <Logo size={30} />
          </Link>
          <div className="hdr-m-actions">
            <button type="button" className="icon-btn" aria-label={`Notificações${unread ? `, ${unread} novas` : ''}`} onClick={() => ui.open('notifications')}>
              <Icon name="bell" size={22} />
              <Counter n={unread} accent />
            </button>
            <button type="button" className={`icon-btn ${bump ? 'bump' : ''}`} data-cart-target aria-label={`Abrir carrinho, ${cart.count} itens`} onClick={() => ui.open('cart')}>
              <Icon name="bag" size={22} />
              <Counter n={cart.count} accent />
            </button>
          </div>
        </div>
        <div className="container hdr-m-search">
          <SearchBox id="busca-m" placeholder="Busque capinha, cabo, carregador…" />
          <Link to="/loja?filtros=1" className="hdr-filter" aria-label="Filtrar produtos">
            <Icon name="sliders" size={20} />
          </Link>
        </div>
      </div>

      {/* computador */}
      <div className="hdr-d">
        <div className="container hdr-d-row">
          <Link to="/" className="hdr-d-logo" aria-label={`${STORE.name}, página inicial`}>
            <Logo size={36} />
            <small>{STORE.tagline}</small>
          </Link>
          <SearchBox id="busca-d" placeholder="Busque por produto, categoria ou modelo de celular" />
          <nav className="hdr-d-links" aria-label="Atalhos">
            <NavLink to="/ofertas">Ofertas</NavLink>
            <NavLink to="/acompanhar">Acompanhar pedido</NavLink>
            <NavLink to="/duvidas">Ajuda</NavLink>
          </nav>
          <div className="hdr-d-icons">
            <Link to={isStaff ? '/admin' : '/conta'} className="hdr-account">
              <Icon name="user" size={22} />
              <span>
                <small>{user ? 'Olá,' : 'Entre ou'}</small>
                {user ? firstName || 'Minha conta' : 'cadastre-se'}
              </span>
            </Link>
            <button type="button" className="icon-btn" aria-label={`Notificações${unread ? `, ${unread} novas` : ''}`} onClick={() => ui.open('notifications')}>
              <Icon name="bell" size={22} />
              <Counter n={unread} accent />
            </button>
            <Link to="/favoritos" className="icon-btn" aria-label={`Favoritos, ${wishlist.ids.length} itens`}>
              <Icon name="heart" size={22} />
              <Counter n={wishlist.ids.length} />
            </Link>
            <button type="button" className={`icon-btn hdr-cart ${bump ? 'bump' : ''}`} data-cart-target aria-label={`Abrir carrinho, ${cart.count} itens`} onClick={() => ui.open('cart')}>
              <Icon name="bag" size={22} />
              <Counter n={cart.count} accent />
            </button>
          </div>
        </div>
      </div>
    </header>
  )
}

/** Barra de categorias do computador (rola junto com a página) */
export function CategoryBar() {
  return (
    <nav className="catbar" aria-label="Categorias">
      <div className="container catbar-inner">
        <div className="catbar-links">
          {CATEGORIES.filter((c) => c.inMenu).map((c) => (
            <NavLink key={c.slug} to={`/categoria/${c.slug}`}>
              <Icon name={categoryIcon(c.slug)} size={18} />
              {c.name}
            </NavLink>
          ))}
          <NavLink to="/ofertas" className="catbar-sale">
            <Icon name="tag" size={18} />
            Ofertas
          </NavLink>
        </div>
        <DeviceChip className="device-chip-bar" />
      </div>
    </nav>
  )
}

/* ---------------- Navegação inferior (celular e tablet) ---------------- */
export function BottomNav() {
  const { pathname } = useLocation()
  const ui = useUI()
  const cart = useCart()
  if (pathname.startsWith('/produto/') || pathname === '/checkout' || pathname.startsWith('/admin')) return null
  const on = (p: string) => (p === '/' ? pathname === '/' : pathname === p || pathname.startsWith(p + '/'))
  return (
    <nav className="bnav" aria-label="Navegação principal">
      <Link to="/" className={on('/') ? 'is-on' : ''} aria-current={on('/') ? 'page' : undefined}>
        <Icon name="home" size={22} />
        <span>Início</span>
      </Link>
      <button type="button" className={ui.panel === 'categories' || on('/categoria') ? 'is-on' : ''} onClick={() => ui.open('categories')}>
        <Icon name="grid" size={22} />
        <span>Categorias</span>
      </button>
      <Link to="/loja" className={`bnav-main ${on('/loja') ? 'is-on' : ''}`} aria-current={on('/loja') ? 'page' : undefined}>
        <span className="bnav-main-btn" data-cart-target>
          <Icon name="bag" size={24} />
          {cart.count > 0 && <em>{cart.count}</em>}
        </span>
        <span>Loja</span>
      </Link>
      <Link to="/ofertas" className={on('/ofertas') ? 'is-on' : ''} aria-current={on('/ofertas') ? 'page' : undefined}>
        <Icon name="tag" size={22} />
        <span>Ofertas</span>
      </Link>
      <Link to="/conta" className={on('/conta') || on('/admin') ? 'is-on' : ''} aria-current={on('/conta') ? 'page' : undefined}>
        <Icon name="user" size={22} />
        <span>Conta</span>
      </Link>
    </nav>
  )
}

/* ---------------- Folha de categorias ---------------- */
export function CategoriesSheet() {
  const ui = useUI()
  const counts = useMemo(() => {
    const m = new Map<string, number>()
    PRODUCTS.forEach((p) => p.categories.forEach((c) => m.set(c, (m.get(c) ?? 0) + 1)))
    return m
  }, [ui.panel])
  return (
    <Drawer open={ui.panel === 'categories'} onClose={ui.close} side="bottom" title="Categorias" className="sheet">
      <ul className="sheet-grid">
        {CATEGORIES.map((c) => (
          <li key={c.slug}>
            <Link to={`/categoria/${c.slug}`} onClick={ui.close}>
              <span className="sheet-icon">
                <Icon name={categoryIcon(c.slug)} size={24} />
              </span>
              <strong>{c.name}</strong>
              <small>{counts.get(c.slug) ?? 0} produtos</small>
            </Link>
          </li>
        ))}
        <li>
          <Link to="/ofertas" onClick={ui.close}>
            <span className="sheet-icon sheet-icon-sale">
              <Icon name="tag" size={24} />
            </span>
            <strong>Ofertas</strong>
            <small>Preços reduzidos</small>
          </Link>
        </li>
        <li>
          <Link to="/loja" onClick={ui.close}>
            <span className="sheet-icon">
              <Icon name="grid" size={24} />
            </span>
            <strong>Ver tudo</strong>
            <small>{PRODUCTS.length} produtos</small>
          </Link>
        </li>
      </ul>
    </Drawer>
  )
}

/* ---------------- Menu lateral ---------------- */
export function MobileMenu() {
  const ui = useUI()
  const { pathname } = useLocation()
  const { user, profile, isStaff, signOut } = useAuth()
  useEffect(() => {
    ui.close()
    // fecha painéis ao trocar de página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return (
    <Drawer open={ui.panel === 'menu'} onClose={ui.close} side="left" title="Menu" className="menu-drawer">
      <div className="menu-user">
        <span className="menu-avatar">
          <Icon name="user" size={22} />
        </span>
        {user ? (
          <div>
            <strong>{profile?.full_name || user.email}</strong>
            <Link to="/conta">Minha conta</Link>
          </div>
        ) : (
          <div>
            <strong>Olá! Entre na sua conta</strong>
            <Link to="/conta">Entrar ou cadastrar</Link>
          </div>
        )}
      </div>
      {isStaff && (
        <Link to="/admin" className="btn btn-dark btn-block">
          <Icon name="chart" size={18} />
          Painel da loja
        </Link>
      )}
      <DeviceChip className="device-chip-menu" />
      <p className="menu-label">Categorias</p>
      <ul className="menu-list">
        {CATEGORIES.map((c) => (
          <li key={c.slug}>
            <Link to={`/categoria/${c.slug}`}>
              <span className="menu-ico">
                <Icon name={categoryIcon(c.slug)} size={20} />
              </span>
              <span>{c.name}</span>
              <Icon name="chevronRight" size={18} />
            </Link>
          </li>
        ))}
        <li>
          <Link to="/ofertas" className="menu-sale">
            <span className="menu-ico">
              <Icon name="tag" size={20} />
            </span>
            <span>Ofertas</span>
            <Icon name="chevronRight" size={18} />
          </Link>
        </li>
      </ul>
      <p className="menu-label">Sua conta</p>
      <ul className="menu-links">
        <li><Link to="/conta/pedidos"><Icon name="receipt" size={18} />Meus pedidos</Link></li>
        <li><Link to="/acompanhar"><Icon name="truck" size={18} />Acompanhar pedido sem conta</Link></li>
        <li><Link to="/favoritos"><Icon name="heart" size={18} />Favoritos</Link></li>
        <li><Link to="/comparar"><Icon name="compare" size={18} />Comparar produtos</Link></li>
      </ul>
      <p className="menu-label">Ajuda</p>
      <ul className="menu-links">
        <li><Link to="/duvidas"><Icon name="info" size={18} />Dúvidas frequentes</Link></li>
        <li><Link to="/entregas-e-pagamentos"><Icon name="truck" size={18} />Entregas e pagamentos</Link></li>
        <li><Link to="/trocas-e-devolucoes"><Icon name="returns" size={18} />Trocas e devoluções</Link></li>
        <li><Link to="/sobre"><Icon name="store" size={18} />Sobre a {STORE.name}</Link></li>
        <li><Link to="/contato"><Icon name="message" size={18} />Contato</Link></li>
      </ul>
      <a className="btn btn-primary btn-block" href={waLink(`Olá, ${STORE.name}! Preciso de ajuda.`)} target="_blank" rel="noopener noreferrer">
        <Icon name="whatsapp" size={18} />
        Falar no WhatsApp
      </a>
      {user && (
        <button type="button" className="link-btn menu-logout" onClick={() => signOut()}>
          <Icon name="logout" size={16} /> Sair da conta
        </button>
      )}
    </Drawer>
  )
}

/* ---------------- Notificações ---------------- */
const timeAgo = (iso: string) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'agora'
  if (s < 3600) return `há ${Math.floor(s / 60)} min`
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`
  return new Date(iso).toLocaleDateString('pt-BR')
}

export function NotificationsDrawer() {
  const ui = useUI()
  const { user, notifications, unread, markAllRead, refreshNotifications } = useAuth()
  const open = ui.panel === 'notifications'
  useEffect(() => {
    if (open && user) refreshNotifications()
  }, [open, user, refreshNotifications])
  return (
    <Drawer
      open={open}
      onClose={ui.close}
      title="Notificações"
      footer={
        user && unread > 0 ? (
          <button type="button" className="btn btn-ghost btn-block" onClick={markAllRead}>
            Marcar todas como lidas
          </button>
        ) : undefined
      }
    >
      {!user ? (
        <EmptyState icon="bell" title="Entre para acompanhar seus pedidos" text="Avisamos aqui quando o pedido for confirmado, enviado ou quando um produto que você quer voltar ao estoque.">
          <Link to="/conta" className="btn btn-primary" onClick={ui.close}>
            Entrar ou cadastrar
          </Link>
          <Link to="/acompanhar" className="btn btn-ghost" onClick={ui.close}>
            Acompanhar sem conta
          </Link>
        </EmptyState>
      ) : notifications.length === 0 ? (
        <EmptyState icon="bell" title="Nenhuma notificação" text="Os avisos dos seus pedidos aparecem aqui." />
      ) : (
        <ul className="notif-list">
          {notifications.map((n) => (
            <li key={n.id} className={n.read_at ? '' : 'is-new'}>
              {n.link ? (
                <Link to={n.link} onClick={ui.close}>
                  <strong>{n.title}</strong>
                  {n.body && <span>{n.body}</span>}
                  <time dateTime={n.created_at}>{timeAgo(n.created_at)}</time>
                </Link>
              ) : (
                <div>
                  <strong>{n.title}</strong>
                  {n.body && <span>{n.body}</span>}
                  <time dateTime={n.created_at}>{timeAgo(n.created_at)}</time>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </Drawer>
  )
}

/* ---------------- Modal de aparelho ---------------- */
export function DeviceModal() {
  const ui = useUI()
  const { deviceId, setDeviceId } = useDevice()
  const { notify } = useToast()
  const { pathname } = useLocation()
  const [params, setParams] = useSearchParams()
  const inCatalog = pathname === '/loja' || pathname.startsWith('/categoria/') || pathname === '/ofertas'

  const picked = (id: string) => {
    ui.close()
    if (inCatalog) {
      const next = new URLSearchParams(params)
      next.set('ap', id)
      setParams(next)
    }
    notify({ title: `Celular salvo: ${deviceLabel(id)}`, description: 'Os produtos agora mostram se servem no seu celular.' })
  }

  return (
    <Modal open={ui.panel === 'device'} onClose={ui.close} title="Qual é o seu celular?" className="device-modal">
      <p className="muted">Guardamos o modelo neste aparelho para mostrar, em cada produto, se ele serve no seu celular.</p>
      <DeviceFinder onPicked={picked} submitLabel="Salvar celular" />
      {deviceId && (
        <button
          type="button"
          className="link-btn"
          onClick={() => {
            setDeviceId(null)
            if (inCatalog && params.has('ap')) {
              const next = new URLSearchParams(params)
              next.delete('ap')
              setParams(next)
            }
            ui.close()
          }}
        >
          Esquecer {deviceLabel(deviceId)}
        </button>
      )}
    </Modal>
  )
}
