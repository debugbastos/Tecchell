import { useEffect, useMemo, useRef, useState, type TouchEvent } from 'react'
import { Link } from '../../lib/router'
import { Icon, categoryIcon, type IconName } from '../ui/Icon'
import { Accordion } from '../ui/Primitives'
import { ProductRail } from '../product/ProductParts'
import { CATEGORIES } from '../../data/categories'
import { PRODUCTS, getProduct, type Product } from '../../data/products'
import { FAQ } from '../../data/faq'
import { STORE, fullAddress, mapsUrl } from '../../config/store'
import { discountPercent, isCompatible, isOnSale } from '../../lib/commerce'
import { useDevice, useUI } from '../../context/StoreContext'
import { deviceLabel } from '../../data/devices'
import { waLink } from '../../lib/whatsapp'
import { CONTENT, type Banner } from '../../lib/catalog'
import { getRecentlyViewed, prefersReducedMotion } from '../../lib/hooks'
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
export function HeroCarousel() {
  const slides = useMemo(() => CONTENT.banners.filter((b) => b.placement === 'hero'), [])
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const touchX = useRef<number | null>(null)
  const n = slides.length

  useEffect(() => {
    if (n < 2 || paused || prefersReducedMotion()) return
    const t = window.setTimeout(() => setIndex((i) => (i + 1) % n), 7000)
    return () => window.clearTimeout(t)
  }, [index, n, paused])

  if (!n) return null
  const go = (d: number) => setIndex((i) => (i + d + n) % n)
  const b: Banner = slides[index]

  const onTouchStart = (e: TouchEvent) => (touchX.current = e.touches[0].clientX)
  const onTouchEnd = (e: TouchEvent) => {
    if (touchX.current == null) return
    const dx = e.changedTouches[0].clientX - touchX.current
    if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
    touchX.current = null
  }

  return (
    <section
      className="hero"
      aria-roledescription="carrossel"
      aria-label="Destaques da loja"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <h1 className="sr-only">
        {STORE.name}: {STORE.tagline.toLowerCase()}
      </h1>
      <div className="container">
        <div className="hero-card" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
          <div className="hero-slide" key={b.id} aria-roledescription="slide" aria-label={`${index + 1} de ${n}`}>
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
                <img src={b.image} alt="" width={1200} height={896} fetchPriority={index === 0 ? 'high' : 'auto'} />
              </picture>
              {b.badge && (
                <Link to="/loja?ordem=novidades" className="hero-badge">
                  {b.badge}
                </Link>
              )}
            </div>
          </div>
          {n > 1 && (
            <div className="hero-controls">
              <button type="button" className="hero-arrow" onClick={() => go(-1)} aria-label="Destaque anterior">
                <Icon name="chevronLeft" size={18} />
              </button>
              <div className="hero-dots" role="tablist" aria-label="Escolher destaque">
                {slides.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={i === index}
                    aria-label={`Destaque ${i + 1}: ${s.title}`}
                    className={i === index ? 'is-on' : ''}
                    onClick={() => setIndex(i)}
                  />
                ))}
              </div>
              <button type="button" className="hero-arrow" onClick={() => go(1)} aria-label="Próximo destaque">
                <Icon name="chevronRight" size={18} />
              </button>
            </div>
          )}
        </div>
        <ul className="hero-perks" aria-label="Condições">
          <li>
            <Icon name="pix" size={18} />
            {STORE.payments.pixDiscountPercent}% off no Pix
          </li>
          <li>
            <Icon name="card" size={18} />
            Até {STORE.payments.interestFreeInstallments}x sem juros
          </li>
          {STORE.delivery.localPickup && (
            <li>
              <Icon name="store" size={18} />
              Retirada grátis
            </li>
          )}
          <li>
            <Icon name="whatsapp" size={18} />
            Pedido fechado no WhatsApp
          </li>
        </ul>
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
        <ul className="cat-cards">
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

export function ShowcaseTabs() {
  const tabs: Tab[] = [
    { id: 'destaques', label: 'Destaques', to: '/loja', list: () => [...PRODUCTS].sort((a, b) => Number(!!b.featured) - Number(!!a.featured) || a.salesRank - b.salesRank) },
    { id: 'novidades', label: 'Novidades', to: '/loja?ordem=novidades', list: () => [...PRODUCTS].sort((a, b) => b.createdAt.localeCompare(a.createdAt)) },
    { id: 'ofertas', label: 'Ofertas', to: '/ofertas', list: () => PRODUCTS.filter(isOnSale).sort((a, b) => discountPercent(b) - discountPercent(a)) },
  ]
  const [tab, setTab] = useState(tabs[0].id)
  const current = tabs.find((t) => t.id === tab)!
  const products = useMemo(() => current.list().filter((p) => p.stock > 0).slice(0, 12), [current])
  return (
    <section className="section">
      <div className="container">
        <div className="section-head">
          <div className="section-head-main">
            <h2>Escolhidos para você</h2>
            <div className="pills" role="tablist" aria-label="Vitrine">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  role="tab"
                  type="button"
                  aria-selected={tab === t.id}
                  aria-controls="vitrine"
                  className={tab === t.id ? 'is-on' : ''}
                  onClick={() => setTab(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>
          <Link to={current.to} className="see-all">
            Ver todos <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <div id="vitrine" role="tabpanel">
          <ProductRail products={products} label={current.label} />
        </div>
      </div>
    </section>
  )
}

export function Shelf({ title, products, to }: { title: string; products: Product[]; to: string }) {
  if (!products.length) return null
  return (
    <section className="section">
      <div className="container">
        <div className="section-head">
          <h2>{title}</h2>
          <Link to={to} className="see-all">
            Ver todos <Icon name="arrowRight" size={16} />
          </Link>
        </div>
        <ProductRail products={products} label={title} />
      </div>
    </section>
  )
}

/* ---------------- Banner de oferta (celular) ---------------- */
export function PromoCard() {
  const promo = CONTENT.banners.find((b) => b.placement === 'promo')
  const maxOff = Math.max(0, ...PRODUCTS.map(discountPercent))
  if (!promo || !maxOff) return null
  return (
    <section className="promo-sec" aria-label="Oferta">
      <div className="container">
        <Link to={promo.cta_link || '/ofertas'} className="promo-card">
          <span className="promo-copy">
            {promo.eyebrow && <small>{promo.eyebrow}</small>}
            <strong>Até {maxOff}% de desconto</strong>
            <span>{promo.subtitle || promo.title}</span>
            <span className="promo-cta">
              {promo.cta_label || 'Ver ofertas'} <Icon name="arrowRight" size={15} />
            </span>
          </span>
          <img src={promo.image} alt="" width={600} height={400} loading="lazy" />
        </Link>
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
        <ul className="benefits">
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
        <ul className="ideas">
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
      <div className="container deals">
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
      <div className="container visit">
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
        <ol className="how-steps">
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
      <div className="container faq-teaser">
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
