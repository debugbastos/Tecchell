import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Link } from '../../lib/router'
import { Icon, categoryIcon, type IconName } from '../ui/Icon'
import { Accordion } from '../ui/Primitives'
import { Price, ProductRail, useAddToCart } from '../product/ProductParts'
import { ArrowButton, PauseButton, SlideTimer } from '../ui/Carousel'
import { useCarousel, useSwipe } from '../../lib/motion'
import { CATEGORIES } from '../../data/categories'
import { PRODUCTS, getProduct, type Product } from '../../data/products'
import { FAQ } from '../../data/faq'
import { STORE, fullAddress, mapsUrl } from '../../config/store'
import { discountPercent, isCompatible, isOnSale } from '../../lib/commerce'
import { useDevice, useUI } from '../../context/StoreContext'
import { deviceLabel } from '../../data/devices'
import { waLink } from '../../lib/whatsapp'
import { CONTENT, type Banner } from '../../lib/catalog'
import { getRecentlyViewed } from '../../lib/hooks'
import { rpc, errorMessage } from '../../lib/api'

/* ---------------- Botão de chamada vindo do banner ---------------- */
function CtaLink({ label, to, primary }: { label: string; to: string; primary?: boolean }) {
  const ui = useUI()
  const cls = primary ? 'btn btn-primary hero-cta' : 'btn hero-cta-2'
  if (to === '#aparelho')
    return (
      <button type="button" className={cls} onClick={() => ui.open('device')}>
        <Icon name="phone" size={18} />
        {label}
      </button>
    )
  if (/^https?:/.test(to))
    return (
      <a className={cls} href={to} target="_blank" rel="noopener noreferrer">
        {label}
      </a>
    )
  return (
    <Link to={to} className={cls}>
      {label}
      {primary && (
        <span className="hero-cta-ico">
          <Icon name="arrowRight" size={16} />
        </span>
      )}
    </Link>
  )
}

/* ---------------- Carrossel do topo ---------------- */
/**
 * Banners com troca automática (6,5 s), barra de tempo por slide, pausa
 * ao passar o mouse, no foco do teclado, fora da tela e no botão; arraste
 * com o dedo ou o mouse. Sem passagem automática em "reduzir movimento".
 */
export function HeroCarousel() {
  const slides = useMemo(() => CONTENT.banners.filter((b) => b.placement === 'hero'), [])
  const n = slides.length
  const c = useCarousel<HTMLElement>({ count: n, interval: 6500 })
  const [drag, setDrag] = useState<number | null>(null)
  const swipe = useSwipe({
    onNext: c.next,
    onPrev: c.prev,
    onDrag: setDrag,
    onStart: () => c.setDragging(true),
    onEnd: () => c.setDragging(false),
  })

  if (!n) return null

  return (
    <section
      className={`hero ${c.running ? 'is-running' : ''}`}
      ref={c.rootRef}
      aria-roledescription="carrossel"
      aria-label="Destaques da loja"
      {...c.rootProps}
      style={{ '--hero-dur': `${c.interval}ms` } as CSSProperties}
    >
      <h1 className="sr-only">
        {STORE.name}: {STORE.tagline.toLowerCase()}
      </h1>
      <div className="container">
        <div className={`hero-card ${drag != null ? 'is-dragging' : ''}`} {...swipe} style={{ '--drag': drag ?? 0 } as CSSProperties}>
          <div className="hero-stage" aria-live={c.running ? 'off' : 'polite'}>
            {slides.map((b, i) => {
              const on = i === c.index
              return (
                <div
                  key={b.id}
                  className={`hero-slide ${on ? 'is-active' : ''}`}
                  role="group"
                  aria-roledescription="slide"
                  aria-label={`${i + 1} de ${n}: ${b.title}`}
                  aria-hidden={!on}
                  inert={!on}
                >
                  <div className="hero-copy">
                    {b.eyebrow && <p className="hero-eyebrow">{b.eyebrow}</p>}
                    <h2 className="hero-title">{b.title}</h2>
                    {b.subtitle && <p className="hero-lead">{b.subtitle}</p>}
                    <div className="hero-ctas">
                      {b.cta_label && b.cta_link && <CtaLink label={b.cta_label} to={b.cta_link} primary />}
                      {b.secondary_label && b.secondary_link && <CtaLink label={b.secondary_label} to={b.secondary_link} />}
                    </div>
                  </div>
                  <div className="hero-media">
                    <picture>
                      {b.image_mobile && <source media="(max-width: 767px)" srcSet={b.image_mobile} />}
                      <img src={b.image} alt="" width={1200} height={896} fetchPriority={i === 0 ? 'high' : 'low'} loading={i === 0 ? 'eager' : 'lazy'} draggable={false} />
                    </picture>
                    {b.badge && (
                      <Link to="/loja?ordem=novidades" className="hero-badge">
                        {b.badge}
                      </Link>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
          {n > 1 && (
            <div className="hero-nav">
              <div className="hero-steps" role="tablist" aria-label="Escolher destaque">
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={i === c.index}
                    aria-label={`Destaque ${i + 1}: ${s.title}`}
                    className={`hero-step ${i === c.index ? 'is-on' : ''}`}
                    onClick={() => c.go(i)}
                  >
                    <span className="hero-step-label">{s.eyebrow || `Destaque ${i + 1}`}</span>
                    <span className="hero-step-bar">
                      <SlideTimer
                        state={i < c.index ? 'past' : i === c.index ? 'active' : 'future'}
                        duration={c.interval}
                        running={c.running}
                        auto={c.canAuto && !c.userPaused}
                        onDone={c.next}
                      />
                    </span>
                  </button>
                ))}
              </div>
              <div className="hero-buttons">
                <span className="hero-count" aria-hidden="true">
                  <b>{String(c.index + 1).padStart(2, '0')}</b> / {String(n).padStart(2, '0')}
                </span>
                {c.canAuto && <PauseButton paused={c.userPaused} onToggle={c.togglePause} />}
                <ArrowButton dir="prev" onClick={c.prev} label="Destaque anterior" className="hero-arrow" />
                <ArrowButton dir="next" onClick={c.next} label="Próximo destaque" className="hero-arrow" />
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/* ---------------- Faixa de condições (passa sozinha) ---------------- */
export function PerksMarquee() {
  const items: { icon: IconName; text: string }[] = [
    { icon: 'pix', text: `${STORE.payments.pixDiscountPercent}% off no Pix` },
    { icon: 'card', text: `Até ${STORE.payments.interestFreeInstallments}x sem juros` },
    ...(STORE.delivery.localPickup ? [{ icon: 'store' as IconName, text: 'Retirada grátis na loja' }] : []),
    { icon: 'returns', text: `${STORE.returnDays} dias para trocar ou devolver` },
    { icon: 'shield', text: 'Garantia em todos os produtos' },
    { icon: 'whatsapp', text: 'Pedido fechado no WhatsApp' },
  ]
  const row = (hidden: boolean) => (
    <ul className="marquee-row" aria-hidden={hidden || undefined}>
      {items.map((it) => (
        <li key={it.text}>
          <Icon name={it.icon} size={18} />
          {it.text}
        </li>
      ))}
    </ul>
  )
  return (
    <section className="marquee" aria-label="Condições da loja">
      <div className="marquee-track">
        {row(false)}
        {row(true)}
      </div>
    </section>
  )
}

/* ---------------- Categorias: ícones (celular) e cards (computador) ---------------- */
const SHORT: Record<string, string> = {
  capinhas: 'Proteção com o modelo certo',
  peliculas: 'Vidro 9H para cada tela',
  carregadores: 'Carga rápida de 25W a 65W',
  cabos: 'Trançados que duram',
  audio: 'Som sem fio',
  suportes: 'Mesa e chamada de vídeo',
  magsafe: 'Prende por ímã',
  smartphones: 'Com nota e garantia',
  kits: 'Combos com desconto',
}

export function CategoryNav() {
  const cats = CATEGORIES.filter((c) => c.inMenu)
  const maxOff = Math.max(0, ...PRODUCTS.map(discountPercent))
  return (
    <section className="catnav-sec" aria-label="Categorias">
      <div className="container">
        <ul className="cat-icons">
          {CATEGORIES.map((c) => (
            <li key={c.slug}>
              <Link to={`/categoria/${c.slug}`}>
                <span className="cat-icon">
                  <Icon name={categoryIcon(c.slug)} size={24} />
                </span>
                <span>{c.name}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/ofertas">
              <span className="cat-icon cat-icon-sale">
                <Icon name="tag" size={24} />
              </span>
              <span>Ofertas</span>
            </Link>
          </li>
        </ul>
        <ul className="cat-cards" data-reveal="stagger">
          {cats.slice(0, 4).map((c) => (
            <li key={c.slug}>
              <Link to={`/categoria/${c.slug}`} className="cat-card">
                <span className="cat-card-img">
                  <img src={c.image} alt="" width={120} height={120} loading="lazy" />
                </span>
                <span className="cat-card-text">
                  <strong>{c.name}</strong>
                  <small>{SHORT[c.slug] ?? c.description.split('.')[0]}</small>
                </span>
                <span className="cat-card-go" aria-hidden="true">
                  <Icon name="arrowRight" size={16} />
                </span>
              </Link>
            </li>
          ))}
          <li>
            <Link to="/ofertas" className="cat-card cat-card-sale">
              <span className="cat-card-img">
                <Icon name="tag" size={34} />
              </span>
              <span className="cat-card-text">
                <strong>Ofertas</strong>
                <small>{maxOff ? `Até ${maxOff}% de desconto` : 'Preços reduzidos'}</small>
              </span>
              <span className="cat-card-go" aria-hidden="true">
                <Icon name="arrowRight" size={16} />
              </span>
            </Link>
          </li>
        </ul>
      </div>
    </section>
  )
}

/* ---------------- Faixa do celular do cliente ---------------- */
export function DeviceStrip() {
  const { deviceId } = useDevice()
  const ui = useUI()
  const fits = deviceId ? PRODUCTS.filter((p) => p.compat !== 'device' && isCompatible(p, deviceId)).length : 0
  return (
    <section className="devstrip" aria-label="Seu celular">
      <div className="container">
        <div className="devstrip-inner">
          <span className="devstrip-ico">
            <Icon name="phone" size={22} />
          </span>
          {deviceId ? (
            <p>
              <strong>{fits} produtos servem no seu {deviceLabel(deviceId)}.</strong> Mostramos em cada produto se ele encaixa.
            </p>
          ) : (
            <p>
              <strong>Qual é o seu celular?</strong> Escolha o modelo e veja só o que serve nele.
            </p>
          )}
          <div className="devstrip-actions">
            {deviceId && (
              <Link to={`/loja?ap=${deviceId}`} className="btn btn-primary btn-sm">
                Ver o que serve
              </Link>
            )}
            <button type="button" className={`btn btn-sm ${deviceId ? 'btn-ghost' : 'btn-primary'}`} onClick={() => ui.open('device')}>
              {deviceId ? 'Trocar' : 'Escolher meu celular'}
            </button>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------- Vitrine com abas ---------------- */
type Tab = { id: string; label: string; to: string; list: () => Product[] }

/** Abas com indicador que desliza até a aba escolhida */
function Pills({ tabs, value, onChange, controls }: { tabs: { id: string; label: string }[]; value: string; onChange: (id: string) => void; controls: string }) {
  const ref = useRef<HTMLDivElement>(null)
  const [ink, setInk] = useState<{ x: number; w: number } | null>(null)
  useLayoutEffect(() => {
    const measure = () => {
      const el = ref.current?.querySelector<HTMLElement>('[aria-selected="true"]')
      if (el) setInk({ x: el.offsetLeft, w: el.offsetWidth })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [value])
  return (
    <div className="pills pills-ink" role="tablist" aria-label="Vitrine" ref={ref}>
      {ink && <span className="pills-ink-bar" aria-hidden="true" style={{ width: ink.w, transform: `translateX(${ink.x}px)` }} />}
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          type="button"
          aria-selected={value === t.id}
          aria-controls={controls}
          className={value === t.id ? 'is-on' : ''}
          onClick={() => onChange(t.id)}
        >
          {t.label}
        </button>
      ))}
    </div>
  )
}

export function ShowcaseTabs() {
  const tabs: Tab[] = [
    { id: 'destaques', label: 'Destaques', to: '/loja', list: () => [...PRODUCTS].sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || a.salesRank - b.salesRank) },
    { id: 'novidades', label: 'Novidades', to: '/loja?ordem=novidades', list: () => [...PRODUCTS].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) },
    { id: 'ofertas', label: 'Ofertas', to: '/ofertas', list: () => PRODUCTS.filter(isOnSale).sort((a, b) => discountPercent(b) - discountPercent(a)) },
  ]
  const [tab, setTab] = useState(tabs[0].id)
  const current = tabs.find((t) => t.id === tab)!
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const products = useMemo(() => current.list().filter((p) => p.stock > 0).slice(0, 12), [tab])
  return (
    <section className="section" data-reveal>
      <div className="container">
        <div className="section-head">
          <div className="section-head-main">
            <h2>Escolhidos para você</h2>
            <Pills tabs={tabs} value={tab} onChange={setTab} controls="vitrine" />
          </div>
          <Link to={current.to} className="see-all">
            Ver todos <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <div id="vitrine" role="tabpanel" aria-label={current.label}>
          <ProductRail products={products} label={current.label} autoplay={5200} />
        </div>
      </div>
    </section>
  )
}

export function Shelf({ title, products, to, autoplay = 0 }: { title: string; products: Product[]; to: string; autoplay?: number }) {
  if (!products.length) return null
  return (
    <section className="section" data-reveal>
      <div className="container">
        <div className="section-head">
          <h2>{title}</h2>
          <Link to={to} className="see-all">
            Ver todos <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <ProductRail products={products} label={title} autoplay={autoplay} />
      </div>
    </section>
  )
}

/* ---------------- Ofertas em carrossel ---------------- */
type OfferSlide = { kind: 'banner'; banner: Banner } | { kind: 'product'; product: Product }

function OfferProduct({ product, index, total }: { product: Product; index: number; total: number }) {
  const buy = useAddToCart(product)
  const mediaRef = useRef<HTMLDivElement>(null)
  const off = discountPercent(product)
  const cat = product.categories[0] ? CATEGORIES.find((c) => c.slug === product.categories[0]) : undefined
  const url = `/produto/${product.slug}`
  return (
    <>
      <div className="offer-media" ref={mediaRef}>
        <Link to={url} tabIndex={-1} aria-hidden="true">
          <img src={product.images[0]} alt="" width={600} height={600} loading={index < 3 ? 'eager' : 'lazy'} decoding="async" draggable={false} />
        </Link>
        {off > 0 && <span className="offer-off">−{off}%</span>}
      </div>
      <div className="offer-copy">
        <p className="offer-cat">
          {cat?.name ?? 'Oferta'}
          <span className="sr-only">
            , oferta {index + 1} de {total}
          </span>
        </p>
        <h3 className="offer-title">
          <Link to={url}>{product.name}</Link>
        </h3>
        <Price value={product.price} compareAt={product.compareAt} size="sm" details="pix" />
        {product.stock > 0 && product.stock <= 5 && (
          <p className="offer-stock">
            <Icon name="fire" size={14} />
            {product.stock === 1 ? 'Última unidade' : `Últimas ${product.stock} unidades`}
          </p>
        )}
        <div className="offer-actions">
          <button type="button" className={`btn btn-primary btn-sm offer-buy ${buy.added ? 'is-added' : ''}`} onClick={() => buy.add(mediaRef.current)} aria-label={buy.added ? `${product.name} adicionado ao carrinho` : buy.label}>
            {buy.added ? (
              <>
                <Icon name="check" size={16} />
                Adicionado
              </>
            ) : buy.can ? (
              <>
                <Icon name="bag" size={16} />
                Adicionar
              </>
            ) : (
              <>
                Ver opções
                <Icon name="arrowRight" size={16} />
              </>
            )}
          </button>
          <Link to={url} className="offer-more">
            Detalhes
          </Link>
        </div>
      </div>
    </>
  )
}

/**
 * Ofertas passando sozinhas: banner de oferta do painel + produtos com
 * desconto real (maior desconto primeiro). Um por vez no celular (com a
 * ponta do próximo aparecendo), dois no tablet e três no computador.
 */
export function OfferCarousel() {
  const slides = useMemo<OfferSlide[]>(() => {
    const banners = CONTENT.banners.filter((b) => b.placement === 'promo').map((banner) => ({ kind: 'banner' as const, banner }))
    const products = PRODUCTS.filter((p) => isOnSale(p) && p.stock > 0)
      .sort((a, b) => discountPercent(b) - discountPercent(a))
      .slice(0, 8)
      .map((product) => ({ kind: 'product' as const, product }))
    return products.length ? [...banners, ...products] : []
  }, [])
  const viewRef = useRef<HTMLDivElement>(null)
  const [geo, setGeo] = useState({ pv: 1, step: 0, max: 0 })
  const pages = Math.max(1, Math.ceil(slides.length - geo.pv) + 1)
  const c = useCarousel<HTMLElement>({ count: pages, interval: 4800 })
  const [drag, setDrag] = useState<number | null>(null)
  const swipe = useSwipe({ onNext: c.next, onPrev: c.prev, onDrag: setDrag, onStart: () => c.setDragging(true), onEnd: () => c.setDragging(false) })
  const maxOff = Math.max(0, ...PRODUCTS.map(discountPercent))

  useLayoutEffect(() => {
    const el = viewRef.current
    if (!el) return
    const measure = () => {
      const cs = getComputedStyle(el)
      const pv = parseFloat(cs.getPropertyValue('--pv')) || 1
      const gap = parseFloat(cs.getPropertyValue('--gap')) || 16
      const w = el.clientWidth
      const step = (w + gap) / pv
      setGeo({ pv, step, max: Math.max(0, slides.length * step - gap - w) })
    }
    measure()
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    window.addEventListener('resize', measure)
    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [slides.length])

  if (!slides.length) return null
  const x = Math.min(c.index * geo.step, geo.max) - (drag ?? 0)
  const first = Math.round(Math.min(c.index * geo.step, geo.max) / (geo.step || 1))
  const visibleCount = Math.ceil(geo.pv - 0.05)

  return (
    <section className={`offers ${c.running ? 'is-running' : ''}`} ref={c.rootRef} aria-roledescription="carrossel" aria-label="Ofertas" {...c.rootProps}>
      <div className="container">
        <div className="offers-panel">
          <div className="offers-head">
            <div>
              <p className="offers-eyebrow">
                <Icon name="tag" size={15} />
                Preço baixo enquanto durar o estoque
              </p>
              <h2>{maxOff ? `Ofertas com até ${maxOff}% off` : 'Ofertas do momento'}</h2>
            </div>
            <div className="offers-ctrl">
              {c.canAuto && <PauseButton paused={c.userPaused} onToggle={c.togglePause} className="cbtn-dark" />}
              <ArrowButton dir="prev" onClick={c.prev} label="Ofertas anteriores" className="cbtn-dark" />
              <ArrowButton dir="next" onClick={c.next} label="Próximas ofertas" className="cbtn-dark" />
              <Link to="/ofertas" className="offers-all">
                Ver todas <Icon name="arrowRight" size={15} />
              </Link>
            </div>
          </div>
          <div className={`offers-view ${drag != null ? 'is-dragging' : ''}`} ref={viewRef} {...swipe}>
            <div className="offers-track" style={{ transform: `translate3d(${-x}px, 0, 0)` }}>
              {slides.map((s, i) => {
                const on = i >= first && i < first + visibleCount
                return (
                  <article
                    key={s.kind === 'banner' ? s.banner.id : s.product.id}
                    className={`offer ${s.kind === 'banner' ? 'offer-banner' : ''} ${on ? 'is-on' : ''}`}
                    aria-roledescription="slide"
                    aria-hidden={!on}
                    inert={!on}
                  >
                    {s.kind === 'banner' ? (
                      <Link to={s.banner.cta_link || '/ofertas'} className="offer-banner-link">
                        <img src={s.banner.image} alt="" width={600} height={400} loading="eager" draggable={false} />
                        <span className="offer-banner-copy">
                          {s.banner.eyebrow && <small>{s.banner.eyebrow}</small>}
                          <strong>{maxOff ? `Até ${maxOff}% de desconto` : s.banner.title}</strong>
                          <span>{s.banner.subtitle || s.banner.title}</span>
                          <span className="offer-banner-cta">
                            {s.banner.cta_label || 'Ver ofertas'} <Icon name="arrowRight" size={15} />
                          </span>
                        </span>
                      </Link>
                    ) : (
                      <OfferProduct product={s.product} index={i} total={slides.length} />
                    )}
                  </article>
                )
              })}
            </div>
          </div>
          {pages > 1 && (
            <div className="offers-dots" role="tablist" aria-label="Escolher oferta">
              {Array.from({ length: pages }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === c.index}
                  aria-label={`Página ${i + 1} de ${pages}`}
                  className={i === c.index ? 'is-on' : ''}
                  onClick={() => c.go(i)}
                >
                  <span className="offers-dot">
                    <SlideTimer state={i === c.index ? 'active' : i < c.index ? 'past' : 'future'} duration={c.interval} running={c.running} auto={c.canAuto && !c.userPaused} onDone={c.next} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

/* ---------------- Benefícios ---------------- */
export function Benefits() {
  const items: { icon: IconName; title: string; text: string; to: string }[] = [
    {
      icon: 'truck',
      title: 'Entrega e retirada',
      text: STORE.delivery.freeShippingFrom != null ? `Frete grátis na entrega local acima de R$ ${STORE.delivery.freeShippingFrom}` : 'Entrega local e envio para todo o Brasil',
      to: '/entregas-e-pagamentos',
    },
    { icon: 'lock', title: 'Compra segura', text: 'Sem dados de cartão no site: pague por Pix ou link oficial', to: '/entregas-e-pagamentos' },
    { icon: 'returns', title: `${STORE.returnDays} dias para desistir`, text: 'Devolvemos o valor pago e o frete', to: '/trocas-e-devolucoes' },
    { icon: 'whatsapp', title: 'Atendimento humano', text: 'Dúvida antes ou depois da compra? Fale com a gente', to: '/contato' },
  ]
  return (
    <section className="section">
      <div className="container">
        <ul className="benefits" data-reveal="stagger">
          {items.map((it) => (
            <li key={it.title}>
              <Link to={it.to}>
                <span className="benefit-ico">
                  <Icon name={it.icon} size={24} />
                </span>
                <span>
                  <strong>{it.title}</strong>
                  <small>{it.text}</small>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ---------------- Ideias ---------------- */
const countFor = (link: string) => {
  const url = new URL(link, 'http://x')
  const cat = url.pathname.startsWith('/categoria/') ? url.pathname.split('/')[2] : null
  const tag = url.searchParams.get('tag')
  if (cat) return PRODUCTS.filter((p) => p.categories.includes(cat)).length
  if (tag) return PRODUCTS.filter((p) => p.tags.includes(tag)).length
  return null
}

export function Inspirations() {
  const list = CONTENT.inspirations
  if (!list.length) return null
  return (
    <section className="section">
      <div className="container">
        <div className="section-head">
          <h2>Ideias para o seu dia a dia</h2>
        </div>
        <ul className="ideas" data-reveal="stagger">
          {list.map((i) => {
            const n = countFor(i.link)
            return (
              <li key={i.id}>
                <Link to={i.link} className="idea">
                  <img src={i.image} alt="" width={600} height={600} loading="lazy" decoding="async" />
                  <span className="idea-text">
                    <strong>{i.title}</strong>
                    <small>{n != null ? `${n} produtos` : i.subtitle}</small>
                  </span>
                  <span className="idea-go" aria-hidden="true">
                    <Icon name="arrowRight" size={16} />
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </section>
  )
}

/* ---------------- Ofertas + newsletter ---------------- */
export function DealsNewsletter() {
  const [email, setEmail] = useState('')
  const [consent, setConsent] = useState(false)
  const [state, setState] = useState<{ status: 'idle' | 'sending' | 'ok' | 'error'; msg?: string }>({ status: 'idle' })
  const maxOff = Math.max(0, ...PRODUCTS.map(discountPercent))

  const submit = async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setState({ status: 'error', msg: 'Digite um e-mail válido.' })
      return
    }
    if (!consent) {
      setState({ status: 'error', msg: 'Marque a autorização para receber os e-mails.' })
      return
    }
    setState({ status: 'sending' })
    try {
      await rpc('subscribe_newsletter', { p_email: email.trim(), p_name: '', p_source: 'home' })
      setState({ status: 'ok', msg: 'Pronto! Você vai receber as novidades neste e-mail.' })
      setEmail('')
    } catch (e) {
      setState({ status: 'error', msg: errorMessage(e) })
    }
  }

  return (
    <section className="section">
      <div className="container deals" data-reveal>
        <Link to="/ofertas" className="deals-card">
          <span className="deals-ico">
            <Icon name="gift" size={34} />
          </span>
          <span className="deals-copy">
            <strong>Ofertas da semana</strong>
            <span>{maxOff ? `Capinhas, fones e carregadores com até ${maxOff}% de desconto, enquanto durar o estoque.` : 'Produtos com preço reduzido enquanto durar o estoque.'}</span>
            <span className="deals-btn">
              Ver ofertas <Icon name="arrowRight" size={16} />
            </span>
          </span>
        </Link>
        <form
          className="news-card"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <div className="news-head">
            <span className="news-ico">
              <Icon name="mail" size={26} />
            </span>
            <div>
              <h2>Novidades e ofertas no e-mail</h2>
              <p>Lançamentos, reposições e cupons. No máximo um e-mail por semana.</p>
            </div>
          </div>
          <div className="news-row">
            <label htmlFor="news-email" className="sr-only">
              Seu e-mail
            </label>
            <input id="news-email" type="email" inputMode="email" autoComplete="email" placeholder="Seu melhor e-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
            <button type="submit" className="btn btn-primary" disabled={state.status === 'sending'}>
              {state.status === 'sending' ? 'Enviando…' : 'Assinar'}
            </button>
          </div>
          <label className="check news-consent">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            <span>
              Aceito receber e-mails da {STORE.name} e sei que posso cancelar quando quiser. <Link to="/politica-de-privacidade">Privacidade</Link>
            </span>
          </label>
          {state.msg && (
            <p className={state.status === 'ok' ? 'field-ok' : 'field-error'} role="status">
              {state.msg}
            </p>
          )}
        </form>
      </div>
    </section>
  )
}

/* ---------------- Vistos recentemente ---------------- */
export function RecentShelf() {
  const list = useMemo(
    () =>
      getRecentlyViewed()
        .map((s) => getProduct(s))
        .filter(Boolean)
        .slice(0, 12) as Product[],
    [],
  )
  return <Shelf title="Vistos recentemente" products={list} to="/loja" />
}

/* ---------------- Loja física ---------------- */
export function StoreVisit() {
  if (!fullAddress()) return null
  return (
    <section className="section">
      <div className="container visit" data-reveal>
        <div className="visit-media">
          <img src="/images/loja-parede-acessorios.webp" alt="Parede de acessórios para celular organizada por tipo dentro da loja" width={1584} height={672} loading="lazy" decoding="async" />
        </div>
        <div className="visit-copy">
          <h2>Prefere ver de perto?</h2>
          <p>Teste a capa no seu celular antes de levar e saia com a película instalada.</p>
          <ul className="visit-info">
            <li>
              <Icon name="pin" size={18} />
              {fullAddress()}
            </li>
            {STORE.hours.map((h) => (
              <li key={h.days}>
                <Icon name="clock" size={18} />
                {h.days}: {h.time}
              </li>
            ))}
          </ul>
          <div className="visit-actions">
            <a className="btn btn-primary" href={mapsUrl()} target="_blank" rel="noopener noreferrer">
              <Icon name="pin" size={18} />
              Como chegar
            </a>
            <Link to="/sobre" className="btn btn-ghost">
              Conhecer a {STORE.name}
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}

/* ---------------- Como comprar ---------------- */
export function HowItWorks() {
  const steps = [
    { title: 'Monte o carrinho', text: 'Escolha os produtos, a cor e o modelo do seu celular.' },
    { title: 'Entrega e pagamento', text: 'Endereço ou retirada na loja, Pix, cartão ou dinheiro.' },
    { title: 'Envie pelo WhatsApp', text: 'O pedido chega pronto para a nossa equipe, com número para acompanhar.' },
    { title: 'Confirme e receba', text: 'Confirmamos estoque, frete e prazo. Você paga e recebe ou retira.' },
  ]
  return (
    <section className="section">
      <div className="container how">
        <div className="how-head">
          <h2>Como funciona a compra</h2>
          <p>Sem cadastro obrigatório. O pedido sai do site montado e a conversa continua com uma pessoa de verdade.</p>
          <a className="btn btn-ghost" href={waLink(`Olá, ${STORE.name}! Quero tirar uma dúvida antes de comprar.`)} target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" size={18} />
            Tirar dúvida antes
          </a>
        </div>
        <ol className="how-steps" data-reveal="stagger">
          {steps.map((s, i) => (
            <li key={s.title}>
              <span className="how-num" aria-hidden="true">
                {i + 1}
              </span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ---------------- Dúvidas ---------------- */
export function FaqTeaser() {
  const items = FAQ.flatMap((g) => g.items).slice(0, 5)
  return (
    <section className="section">
      <div className="container faq-teaser" data-reveal>
        <div className="section-head">
          <h2>Dúvidas frequentes</h2>
          <Link to="/duvidas" className="see-all">
            Ver todas <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <Accordion items={items.map((i) => ({ q: i.q, a: <p>{i.a}</p> }))} />
      </div>
    </section>
  )
}
