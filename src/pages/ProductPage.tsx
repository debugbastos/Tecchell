import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from '../lib/router'
import { getProduct, PRODUCTS, type Product } from '../data/products'
import { DEVICE_BRANDS, deviceLabel, getDevice } from '../data/devices'
import {
  compatSummary,
  findVariant,
  isCompatible,
  modelOptions,
  money,
  needsModelChoice,
  productImages,
  stockFor,
  stockLabel,
  unitPrice,
} from '../lib/commerce'
import { getRecentlyViewed, pushRecentlyViewed, useBodyLock, useDialogFocus, useSeo } from '../lib/hooks'
import { useSwipe } from '../lib/motion'
import { useCart, useCompare, useDevice, useToast, useUI, useWishlist, itemDetails } from '../context/StoreContext'
import { useAuth } from '../context/AuthContext'
import { db, eq, errorMessage, rpc, storage } from '../lib/api'
import { ShippingEstimator } from '../components/product/Shipping'
import { maskPhone, isValidPhone, isValidEmail } from '../lib/masks'
import { Badges, CompatHint, Price, ProductRail, Stars } from '../components/product/ProductParts'
import { Breadcrumbs, EmptyState, QuantityStepper } from '../components/ui/Primitives'
import { Icon } from '../components/ui/Icon'
import { STORE } from '../config/store'
import { buyNowMessage, openWhatsApp, productQuestionMessage, waLink } from '../lib/whatsapp'
import { NotFound } from './InfoPages'
import { getCategory } from '../data/categories'

const COMPLEMENTS: Record<string, string[]> = {
  capinhas: ['peliculas', 'magsafe'],
  peliculas: ['capinhas'],
  carregadores: ['cabos'],
  cabos: ['carregadores'],
  magsafe: ['capinhas', 'carregadores'],
  audio: ['carregadores', 'cabos'],
  suportes: ['cabos', 'magsafe'],
  smartphones: ['capinhas', 'peliculas', 'carregadores'],
  kits: ['carregadores', 'cabos'],
}

/* ---------------- Galeria com zoom e tela cheia ---------------- */
/** Fotos lado a lado que deslizam (arrastar, setas, miniaturas); lupa no computador */
function Gallery({ images, name }: { images: string[]; name: string }) {
  const [index, setIndex] = useState(0)
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null)
  const [full, setFull] = useState(false)
  const [drag, setDrag] = useState<number | null>(null)
  const canHover = useMemo(() => window.matchMedia('(hover: hover) and (pointer: fine)').matches, [])
  const key = images.join('|')
  const n = images.length

  useEffect(() => setIndex(0), [key])

  const go = (d: number) => setIndex((i) => Math.min(n - 1, Math.max(0, i + d)))
  const swipe = useSwipe({
    onNext: () => go(1),
    onPrev: () => go(-1),
    onDrag: (dx) => {
      setZoom(null)
      // resistência nas pontas
      setDrag(dx == null ? null : (index === 0 && dx > 0) || (index === n - 1 && dx < 0) ? dx * 0.3 : dx)
    },
    threshold: 50,
  })

  return (
    <div className="gallery">
      <div
        className={`gallery-main ${zoom ? 'is-zoom' : ''} ${drag != null ? 'is-dragging' : ''}`}
        onMouseMove={(e) => {
          if (!canHover || drag != null) return
          const r = e.currentTarget.getBoundingClientRect()
          setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 })
        }}
        onMouseLeave={() => setZoom(null)}
        {...(n > 1 ? swipe : {})}
      >
        <div className="gallery-track" style={{ transform: `translate3d(calc(${-index * 100}% + ${drag ?? 0}px), 0, 0)` }}>
          {images.map((src, i) => (
            <button
              key={src + i}
              type="button"
              className="gallery-open"
              onClick={() => setFull(true)}
              aria-label={i === index ? 'Ver foto em tela cheia' : undefined}
              tabIndex={i === index ? 0 : -1}
              aria-hidden={i !== index}
            >
              <img
                src={src}
                alt={`${name}, foto ${i + 1} de ${n}`}
                width={1000}
                height={1000}
                loading={i === 0 ? 'eager' : 'lazy'}
                draggable={false}
                style={zoom && i === index ? { transformOrigin: `${zoom.x}% ${zoom.y}%`, transform: 'scale(2.1)' } : undefined}
              />
            </button>
          ))}
        </div>
        {n > 1 && (
          <>
            <button type="button" className="gallery-arrow gallery-prev" onClick={() => go(-1)} disabled={index === 0} aria-label="Foto anterior">
              <Icon name="chevronLeft" />
            </button>
            <button type="button" className="gallery-arrow gallery-next" onClick={() => go(1)} disabled={index === n - 1} aria-label="Próxima foto">
              <Icon name="chevronRight" />
            </button>
            <span className="gallery-count" aria-live="polite">
              {index + 1}/{n}
            </span>
            <span className="gallery-dots" aria-hidden="true">
              {images.map((src, i) => (
                <i key={src + i} className={i === index ? 'is-on' : ''} />
              ))}
            </span>
          </>
        )}
        <span className="gallery-hint">
          <Icon name="zoom" size={16} />
          {canHover ? 'Passe o mouse para ampliar' : 'Toque para ampliar'}
        </span>
      </div>
      {n > 1 && (
        <div className="gallery-thumbs" role="tablist" aria-label="Fotos do produto">
          {images.map((src, i) => (
            <button
              key={src + i}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Foto ${i + 1}`}
              className={i === index ? 'is-on' : ''}
              onClick={() => setIndex(i)}
            >
              <img src={src} alt="" width={96} height={96} loading="lazy" />
            </button>
          ))}
        </div>
      )}
      {full && <Lightbox images={images} start={index} name={name} onClose={() => setFull(false)} />}
    </div>
  )
}

function Lightbox({ images, start, name, onClose }: { images: string[]; start: number; name: string; onClose: () => void }) {
  const [i, setI] = useState(start)
  const ref = useDialogFocus(true, onClose)
  useBodyLock(true)
  const touchX = useRef<number | null>(null)
  const go = (d: number) => setI((x) => (x + d + images.length) % images.length)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  })
  return (
    <div className="lightbox" ref={ref} role="dialog" aria-modal="true" aria-label={`Fotos de ${name}`}>
      <button type="button" className="icon-btn lightbox-close" onClick={onClose} aria-label="Fechar">
        <Icon name="close" size={24} />
      </button>
      <div
        className="lightbox-stage"
        onTouchStart={(e) => (touchX.current = e.touches[0].clientX)}
        onTouchEnd={(e) => {
          if (touchX.current == null) return
          const dx = e.changedTouches[0].clientX - touchX.current
          if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
          touchX.current = null
        }}
      >
        <img src={images[i]} alt={`${name}, foto ${i + 1} de ${images.length}`} />
      </div>
      {images.length > 1 && (
        <div className="lightbox-nav">
          <button type="button" className="icon-btn" onClick={() => go(-1)} aria-label="Foto anterior">
            <Icon name="chevronLeft" size={24} />
          </button>
          <span>
            {i + 1} de {images.length}
          </span>
          <button type="button" className="icon-btn" onClick={() => go(1)} aria-label="Próxima foto">
            <Icon name="chevronRight" size={24} />
          </button>
        </div>
      )}
    </div>
  )
}

/* ---------------- Página ---------------- */
export default function ProductPage({ slug }: { slug: string }) {
  const product = getProduct(slug)
  if (!product) return <NotFound />
  return <ProductView key={product.id} product={product} />
}

const isRemote = (id: string) => /^[0-9a-f-]{36}$/.test(id)

/* ---------------- Vídeo ---------------- */
function ProductVideo({ url, name }: { url: string; name: string }) {
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/)
  if (yt)
    return (
      <div className="pdp-video">
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${yt[1]}`}
          title={`Vídeo de ${name}`}
          loading="lazy"
          allow="accelerometer; encrypted-media; picture-in-picture"
          allowFullScreen
        />
      </div>
    )
  return (
    <div className="pdp-video">
      <video src={url} controls preload="none" playsInline aria-label={`Vídeo de ${name}`} />
    </div>
  )
}

/* ---------------- Aviso de reposição ---------------- */
function StockAlert({ product, variantId, details }: { product: Product; variantId?: string; details: string[] }) {
  const { user, profile } = useAuth()
  const [phone, setPhone] = useState(profile?.phone ? maskPhone(profile.phone) : '')
  const [email, setEmail] = useState('')
  const [state, setState] = useState<{ s: 'idle' | 'sending' | 'ok' | 'error'; msg?: string }>({ s: 'idle' })
  const url = `${location.origin}/produto/${product.slug}`

  if (!isRemote(product.id))
    return (
      <button type="button" className="btn btn-dark buy-wa" onClick={() => openWhatsApp(`Olá! Quero ser avisado quando "${product.name}"${details.length ? ` (${details.join(', ')})` : ''} voltar ao estoque. ${url}`)}>
        <Icon name="whatsapp" size={19} />
        Avise-me pelo WhatsApp
      </button>
    )

  const send = async () => {
    if (!user && !isValidPhone(phone) && !isValidEmail(email)) {
      setState({ s: 'error', msg: 'Informe um WhatsApp com DDD ou um e-mail.' })
      return
    }
    setState({ s: 'sending' })
    try {
      await rpc('create_stock_alert', {
        p_product: product.id,
        p_variant: variantId ?? null,
        p_name: profile?.full_name ?? '',
        p_phone: phone,
        p_email: email || (user?.email ?? ''),
      })
      setState({ s: 'ok', msg: user ? 'Pronto! Avisamos nas suas notificações e no WhatsApp quando chegar.' : 'Pronto! Avisamos assim que chegar.' })
    } catch (e) {
      setState({ s: 'error', msg: errorMessage(e) })
    }
  }

  if (state.s === 'ok')
    return (
      <p className="out-box out-box-ok" role="status">
        <Icon name="check" size={18} /> {state.msg}
      </p>
    )

  return (
    <form
      className="alert-form"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        send()
      }}
    >
      <p className="alert-title">
        <Icon name="bell" size={18} />
        {details.length ? `Esta opção (${details.join(', ')}) acabou.` : 'Este produto acabou.'} Quer ser avisado quando chegar?
      </p>
      {!user && (
        <div className="alert-fields">
          <label className="sr-only" htmlFor="alert-phone">WhatsApp</label>
          <input id="alert-phone" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="numeric" placeholder="WhatsApp com DDD" autoComplete="tel-national" />
          <label className="sr-only" htmlFor="alert-email">E-mail</label>
          <input id="alert-email" value={email} onChange={(e) => setEmail(e.target.value)} type="email" inputMode="email" placeholder="ou e-mail" autoComplete="email" />
        </div>
      )}
      <button type="submit" className="btn btn-dark" disabled={state.s === 'sending'}>
        {state.s === 'sending' ? 'Enviando…' : 'Avise-me quando chegar'}
      </button>
      {state.s === 'error' && <p className="field-error">{state.msg}</p>}
    </form>
  )
}

/* ---------------- Avaliações ---------------- */
interface Review {
  id: string
  author_name: string
  rating: number
  title: string | null
  body: string | null
  photos: string[]
  verified: boolean
  reply: string | null
  created_at: string
}

function Reviews({ product }: { product: Product }) {
  const { user } = useAuth()
  const [list, setList] = useState<Review[] | null>(null)
  const [open, setOpen] = useState(false)
  const [rating, setRating] = useState(0)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [state, setState] = useState<{ s: 'idle' | 'sending' | 'ok' | 'error'; msg?: string }>({ s: 'idle' })
  const remote = isRemote(product.id)

  useEffect(() => {
    if (!remote) {
      setList([])
      return
    }
    db.select<Review>('reviews', `select=id,author_name,rating,title,body,photos,verified,reply,created_at&${eq('product_id', product.id)}&status=eq.aprovada&order=created_at.desc&limit=30`)
      .then((r) => setList(r.rows))
      .catch(() => setList([]))
  }, [product.id, remote])

  const submit = async () => {
    if (!rating) {
      setState({ s: 'error', msg: 'Escolha de 1 a 5 estrelas.' })
      return
    }
    setState({ s: 'sending' })
    try {
      const photos: string[] = []
      for (const f of files.slice(0, 4)) photos.push(await storage.upload(`reviews/${user!.id}`, f))
      await rpc('submit_review', { p_product: product.id, p_rating: rating, p_title: title, p_body: body, p_photos: photos })
      setState({ s: 'ok', msg: 'Obrigado! Sua avaliação aparece aqui depois que a equipe revisar.' })
      setOpen(false)
    } catch (e) {
      setState({ s: 'error', msg: errorMessage(e) })
    }
  }

  const dist = [5, 4, 3, 2, 1].map((n) => ({ n, c: (list ?? []).filter((r) => r.rating === n).length }))

  return (
    <section className="pdp-block pdp-reviews" aria-labelledby="avaliacoes">
      <div className="reviews-head">
        <h2 id="avaliacoes">Avaliações</h2>
        {remote &&
          (user ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
              <Icon name="star" size={16} />
              Avaliar este produto
            </button>
          ) : (
            <Link to={`/conta?voltar=${encodeURIComponent(`/produto/${product.slug}`)}`} className="btn btn-ghost btn-sm">
              Entre para avaliar
            </Link>
          ))}
      </div>

      {product.rating && list && list.length > 0 && (
        <div className="reviews-summary">
          <div className="reviews-score">
            <strong>{product.rating.average.toFixed(1).replace('.', ',')}</strong>
            <Stars value={product.rating.average} size={16} />
            <span>{product.rating.count} avaliações</span>
          </div>
          <ul className="reviews-dist" aria-label="Distribuição das notas">
            {dist.map((d) => (
              <li key={d.n}>
                <span>{d.n} ★</span>
                <span className="reviews-bar">
                  <span style={{ width: `${list.length ? (d.c / list.length) * 100 : 0}%` }} />
                </span>
                <span>{d.c}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {state.s === 'ok' && (
        <p className="field-ok" role="status">
          {state.msg}
        </p>
      )}

      {open && (
        <form
          className="review-form"
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <fieldset className="star-input">
            <legend>Sua nota</legend>
            {[1, 2, 3, 4, 5].map((n) => (
              <label key={n} className={n <= rating ? 'is-on' : ''}>
                <input type="radio" name="nota" value={n} checked={rating === n} onChange={() => setRating(n)} />
                <Icon name="star" size={26} />
                <span className="sr-only">{n} estrela{n > 1 ? 's' : ''}</span>
              </label>
            ))}
          </fieldset>
          <div className="field">
            <label htmlFor="rv-title">Título (opcional)</label>
            <input id="rv-title" value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rv-body">Conte como foi (opcional)</label>
            <textarea id="rv-body" rows={4} maxLength={3000} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="rv-photos">Fotos (até 4, opcional)</label>
            <input id="rv-photos" type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={(e) => setFiles(Array.from<File>(e.target.files ?? []).slice(0, 4))} />
          </div>
          {state.s === 'error' && <p className="field-error">{state.msg}</p>}
          <button type="submit" className="btn btn-primary" disabled={state.s === 'sending'}>
            {state.s === 'sending' ? 'Enviando…' : 'Enviar avaliação'}
          </button>
          <p className="muted small">As avaliações passam por moderação. Compras confirmadas recebem o selo de compra verificada.</p>
        </form>
      )}

      {list === null ? (
        <p className="muted">Carregando avaliações…</p>
      ) : list.length === 0 ? (
        <p className="muted">Este produto ainda não tem avaliações publicadas.</p>
      ) : (
        <ul className="review-list">
          {list.map((r) => (
            <li key={r.id}>
              <div className="review-top">
                <Stars value={r.rating} size={14} />
                <span className="review-author">
                  {r.author_name}
                  {r.verified && (
                    <em>
                      <Icon name="check" size={12} /> Compra verificada
                    </em>
                  )}
                </span>
                <time dateTime={r.created_at}>{new Date(r.created_at).toLocaleDateString('pt-BR')}</time>
              </div>
              {r.title && <strong>{r.title}</strong>}
              {r.body && <p>{r.body}</p>}
              {r.photos.length > 0 && (
                <div className="review-photos">
                  {r.photos.map((ph) => (
                    <a key={ph} href={ph} target="_blank" rel="noopener noreferrer">
                      <img src={ph} alt={`Foto enviada por ${r.author_name}`} width={72} height={72} loading="lazy" />
                    </a>
                  ))}
                </div>
              )}
              {r.reply && (
                <p className="review-reply">
                  <strong>Resposta da {STORE.name}:</strong> {r.reply}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function ProductView({ product }: { product: Product }) {
  const cart = useCart()
  const wishlist = useWishlist()
  const compare = useCompare()
  const ui = useUI()
  const { notify } = useToast()
  const { deviceId } = useDevice()

  const models = modelOptions(product)
  const chooseModel = needsModelChoice(product)
  const fixedModel = !chooseModel && models.length === 1 ? models[0] : undefined

  const [color, setColor] = useState(product.colors?.[0]?.name)
  const [storageOpt, setStorageOpt] = useState(product.storage?.[0]?.label)
  const [model, setModel] = useState<string>(() => (deviceId && models.includes(deviceId) ? deviceId : ''))
  const [qty, setQty] = useState(1)
  const [error, setError] = useState('')
  const [stickyOn, setStickyOn] = useState(false)
  const buyRef = useRef<HTMLDivElement>(null)
  const modelRef = useRef<HTMLSelectElement>(null)

  const finalModel = fixedModel ?? (model || undefined)
  const sel = { color, storage: storageOpt, model: finalModel }
  const variant = findVariant(product, sel)
  const stockNow = stockFor(product, sel)
  const images = productImages(product, color)
  const price = unitPrice(product, storageOpt)
  const compareAt = product.compareAt ? product.compareAt + (price - product.price) : undefined
  const stock = stockLabel(stockNow)
  const allOut = product.stock <= 0
  const selectedOut = !!variant && variant.stock <= 0
  const category = getCategory(product.categories[0])
  const base = STORE.siteUrl || location.origin
  const url = `${base}/produto/${product.slug}`
  const details = itemDetails({ color: product.colors && product.colors.length > 1 ? color : undefined, model: finalModel, storage: storageOpt })
  const myDevice = getDevice(deviceId)
  const myDeviceFits = myDevice ? isCompatible(product, myDevice.id) : true
  const maxQty = Math.max(1, Math.min(variant?.stock ?? 10, 10))

  useEffect(() => {
    pushRecentlyViewed(product.slug)
  }, [product.slug])

  useEffect(() => {
    setQty((q) => Math.min(q, maxQty))
  }, [maxQty])

  useEffect(() => {
    const el = buyRef.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setStickyOn(!e.isIntersecting && e.boundingClientRect.top < 0), { threshold: 0 })
    io.observe(el)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    document.body.classList.toggle('has-sticky-bar', stickyOn)
    return () => document.body.classList.remove('has-sticky-bar')
  }, [stickyOn])

  useSeo({
    title: product.name,
    description: `${product.short} ${compatSummary(product)}`.trim(),
    image: product.images[0],
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.name,
      sku: product.sku ?? product.id,
      image: images.map((i) => (i.startsWith('http') ? i : base + i)),
      description: product.short,
      brand: { '@type': 'Brand', name: product.brand },
      model: product.model,
      category: category?.name,
      offers: {
        '@type': 'Offer',
        url,
        priceCurrency: 'BRL',
        price: price.toFixed(2),
        availability: allOut ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
        seller: { '@type': 'Organization', name: STORE.name },
      },
      ...(product.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: product.rating.average, reviewCount: product.rating.count } } : {}),
    },
  })

  const validate = () => {
    if (chooseModel && !model) {
      setError('Escolha o modelo do seu celular para continuar.')
      modelRef.current?.focus()
      buyRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return false
    }
    if (!variant || variant.stock <= 0) {
      setError('Esta opção está esgotada. Escolha outra ou peça para ser avisado.')
      return false
    }
    setError('')
    return true
  }

  const addToCart = () => {
    if (!validate()) return
    const res = cart.add({ productId: product.id, color, model: finalModel, storage: storageOpt }, qty)
    if (res.ok) ui.open('cart')
    else notify({ title: 'Não foi possível adicionar', description: res.reason, tone: 'error' })
  }

  const buyNow = () => {
    if (!validate()) return
    openWhatsApp(buyNowMessage(product.name, details, qty, price * qty, url))
  }

  const related = useMemo(() => {
    const cats = COMPLEMENTS[product.categories[0]] ?? []
    const target = finalModel ?? deviceId
    const pool = PRODUCTS.filter((p) => p.id !== product.id && p.stock > 0)
    const score = (p: Product) =>
      (p.categories.some((c) => cats.includes(c)) ? 3 : 0) +
      (p.categories.includes(product.categories[0]) ? 1 : 0) +
      (target && Array.isArray(p.compat) && p.compat.includes(target) ? 2 : 0)
    return pool
      .map((p) => ({ p, s: score(p) }))
      .filter((x) => x.s > 0)
      .sort((a, b) => b.s - a.s || a.p.salesRank - b.p.salesRank)
      .slice(0, 12)
      .map((x) => x.p)
  }, [product, finalModel, deviceId])

  const recent = useMemo(
    () =>
      getRecentlyViewed()
        .filter((s) => s !== product.slug)
        .map((s) => getProduct(s))
        .filter(Boolean)
        .slice(0, 12) as Product[],
    [product.slug],
  )

  const fav = wishlist.has(product.id)
  const inCompare = compare.has(product.id)
  const stockOf = (m: string) => product.variants.filter((v) => v.deviceId === m && (!product.colors?.length || v.color === color) && (!product.storage?.length || v.storage === storageOpt)).reduce((a, v) => a + v.stock, 0)

  return (
    <div className="page product-page">
      <div className="container">
        <Breadcrumbs
          items={[
            { label: 'Início', to: '/' },
            ...(category ? [{ label: category.name, to: `/categoria/${category.slug}` }] : []),
            { label: product.name },
          ]}
        />

        <div className="pdp">
          <Gallery images={images} name={product.name} />

          <div className="pdp-info">
            <Badges product={product} inline />
            <p className="pdp-brand">
              {product.brand}
              {product.model && <span>Modelo {product.model}</span>}
              {product.sku && <span>Cód. {product.sku}</span>}
            </p>
            <h1 className="pdp-title">{product.name}</h1>
            {product.rating && (
              <a href="#avaliacoes" className="pdp-rating">
                <Stars value={product.rating.average} count={product.rating.count} />
              </a>
            )}
            <p className="pdp-short">{product.short}</p>
            <CompatHint product={product} />

            <div className="pdp-price">
              <Price value={price} compareAt={compareAt} size="lg" />
            </div>

            <p className={`stock stock-${stock.tone}`}>
              <span className="stock-dot" aria-hidden="true" />
              {chooseModel && !model && !allOut ? 'Escolha o modelo para ver o estoque' : stock.text}
            </p>

            <div className="pdp-options" ref={buyRef}>
              {product.colors && product.colors.length > 1 && (
                <fieldset className="opt">
                  <legend>
                    Cor: <strong>{color}</strong>
                  </legend>
                  <div className="swatches">
                    {product.colors.map((c) => (
                      <label key={c.name} className={`swatch ${c.name === color ? 'is-on' : ''}`} title={c.name}>
                        <input type="radio" name="cor" value={c.name} checked={c.name === color} onChange={() => setColor(c.name)} />
                        <span style={{ background: c.hex }} />
                        <em className="sr-only">{c.name}</em>
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}

              {chooseModel && (
                <div className="opt">
                  <label htmlFor="modelo" className="opt-label">
                    Modelo do seu celular
                  </label>
                  <div className={`select-wrap select-lg ${error && !model ? 'has-error' : ''}`}>
                    <select
                      id="modelo"
                      ref={modelRef}
                      value={model}
                      aria-invalid={!!error && !model}
                      aria-describedby={error ? 'modelo-erro' : undefined}
                      onChange={(e) => {
                        setModel(e.target.value)
                        setError('')
                      }}
                    >
                      <option value="">Escolha o modelo</option>
                      {DEVICE_BRANDS.map((b) => {
                        const ds = models.filter((id) => getDevice(id)?.brand === b)
                        if (!ds.length) return null
                        return (
                          <optgroup key={b} label={b}>
                            {ds.map((id) => (
                              <option key={id} value={id}>
                                {getDevice(id)?.name}
                                {stockOf(id) <= 0 ? ' (esgotado)' : ''}
                              </option>
                            ))}
                          </optgroup>
                        )
                      })}
                    </select>
                    <Icon name="chevronDown" size={18} />
                  </div>
                  {myDevice && !myDeviceFits && (
                    <p className="opt-warn">
                      <Icon name="alert" size={16} />
                      Este produto não serve no seu {deviceLabel(myDevice.id)}.{' '}
                      <Link to={`/categoria/${product.categories[0]}?ap=${myDevice.id}`}>Ver opções que servem</Link>
                    </p>
                  )}
                </div>
              )}

              {fixedModel && (
                <p className="opt-fixed">
                  <Icon name="phone" size={16} />
                  Modelo: <strong>{deviceLabel(fixedModel)}</strong>
                </p>
              )}

              {product.storage && product.storage.length > 1 && (
                <fieldset className="opt">
                  <legend>Armazenamento</legend>
                  <div className="seg seg-light">
                    {product.storage.map((s) => (
                      <button
                        key={s.label}
                        type="button"
                        aria-pressed={storageOpt === s.label}
                        className={storageOpt === s.label ? 'is-on' : ''}
                        onClick={() => setStorageOpt(s.label)}
                      >
                        {s.label}
                        {s.priceDelta > 0 && <small>+{money(s.priceDelta)}</small>}
                      </button>
                    ))}
                  </div>
                </fieldset>
              )}

              {error && (
                <p id="modelo-erro" className="field-error" role="alert">
                  {error}
                </p>
              )}

              {!allOut && !selectedOut ? (
                <>
                  <div className="buy-row">
                    <QuantityStepper value={qty} max={maxQty} onChange={(n) => setQty(Math.max(1, Math.min(n, maxQty)))} />
                    <button type="button" className="btn btn-primary btn-lg buy-add" onClick={addToCart}>
                      <Icon name="bag" size={20} />
                      Adicionar ao carrinho
                    </button>
                  </div>
                  <div className="buy-row buy-row-secondary">
                    <button type="button" className="btn btn-dark buy-wa" onClick={buyNow}>
                      <Icon name="whatsapp" size={19} />
                      Comprar agora pelo WhatsApp
                    </button>
                    <FavCompare fav={fav} inCompare={inCompare} onFav={() => wishlist.toggle(product.id)} onCompare={() => {
                      if (!compare.toggle(product.id)) notify({ title: 'Comparação cheia', description: 'Compare até 3 produtos por vez.', tone: 'error' })
                    }} />
                  </div>
                </>
              ) : (
                <div className="buy-row buy-row-secondary">
                  <StockAlert product={product} variantId={variant?.id} details={details} />
                  <FavCompare fav={fav} inCompare={inCompare} onFav={() => wishlist.toggle(product.id)} onCompare={() => compare.toggle(product.id)} />
                </div>
              )}
            </div>

            <ul className="pdp-perks">
              <li>
                <Icon name="receipt" size={20} />
                <span>
                  <strong>Pedido confirmado por uma pessoa.</strong> Você envia pelo WhatsApp e recebe estoque, frete e prazo antes de pagar.
                </span>
              </li>
              <li>
                <Icon name="shield" size={20} />
                <span>
                  <strong>Garantia de {STORE.warrantyDays} dias</strong> e {STORE.returnDays} dias para desistir. <Link to="/trocas-e-devolucoes">Ver política</Link>
                </span>
              </li>
            </ul>
            <ShippingEstimator subtotal={price * qty} />

            <a className="help-link" href={waLink(productQuestionMessage(product.name, url))} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={16} />
              Dúvida sobre este produto? Pergunte no WhatsApp
            </a>
          </div>
        </div>

        <div className="pdp-sections">
          <section className="pdp-block" aria-labelledby="sobre">
            <h2 id="sobre">Sobre o produto</h2>
            {product.description.map((d, i) => (
              <p key={i}>{d}</p>
            ))}
            {product.highlights.length > 0 && (
              <ul className="ticks">
                {product.highlights.map((h) => (
                  <li key={h}>
                    <Icon name="check" size={18} />
                    {h}
                  </li>
                ))}
              </ul>
            )}
            {product.videoUrl && <ProductVideo url={product.videoUrl} name={product.name} />}
          </section>

          <section className="pdp-block" aria-labelledby="specs">
            <h2 id="specs">Especificações</h2>
            <table className="specs">
              <tbody>
                <tr>
                  <th scope="row">Marca</th>
                  <td>{product.brand}</td>
                </tr>
                {product.model && (
                  <tr>
                    <th scope="row">Modelo</th>
                    <td>{product.model}</td>
                  </tr>
                )}
                {product.specs.map(([k, v]) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    <td>{v}</td>
                  </tr>
                ))}
                {product.inBox && product.inBox.length > 0 && (
                  <tr>
                    <th scope="row">Na caixa</th>
                    <td>{product.inBox.join(', ')}</td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          {product.compat !== 'device' && (
            <section className="pdp-block" aria-labelledby="compat">
              <h2 id="compat">Compatibilidade</h2>
              {product.compatNote && <p>{product.compatNote}</p>}
              {Array.isArray(product.compat) && product.compat.length > 0 && (
                <div className="compat-list">
                  {DEVICE_BRANDS.map((b) => {
                    const ds = (product.compat as string[]).filter((id) => getDevice(id)?.brand === b)
                    if (!ds.length) return null
                    return (
                      <div key={b}>
                        <h3>{b}</h3>
                        <ul>
                          {ds.map((id) => (
                            <li key={id} className={id === deviceId ? 'is-mine' : ''}>
                              {getDevice(id)?.name}
                              {id === deviceId && <span> (seu celular)</span>}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )
                  })}
                </div>
              )}
              {product.compat === 'universal' && !product.compatNote && <p>Funciona com qualquer celular.</p>}
            </section>
          )}

          {product.warnings && product.warnings.length > 0 && (
            <section className="pdp-block pdp-warn" aria-labelledby="avisos">
              <h2 id="avisos">Antes de comprar</h2>
              <ul>
                {product.warnings.map((w) => (
                  <li key={w}>
                    <Icon name="info" size={18} />
                    {w}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="pdp-block" aria-labelledby="garantia">
            <h2 id="garantia">Garantia e trocas</h2>
            <p>
              Garantia legal de {STORE.warrantyDays} dias contra defeito de fabricação. Em compras a distância, você pode desistir em até {STORE.returnDays} dias depois de receber, com devolução do valor pago e do frete.
            </p>
            <Link to="/trocas-e-devolucoes" className="text-link">
              Ler a política completa
            </Link>
          </section>

          <Reviews product={product} />
        </div>

        {related.length > 0 && (
          <section className="section" aria-labelledby="combina">
            <div className="section-head">
              <h2 id="combina">Combina com {finalModel ? `o seu ${deviceLabel(finalModel)}` : 'este produto'}</h2>
            </div>
            <ProductRail products={related} label="Produtos que combinam" />
          </section>
        )}

        {recent.length > 0 && (
          <section className="section" aria-labelledby="recentes">
            <div className="section-head">
              <h2 id="recentes">Vistos recentemente</h2>
            </div>
            <ProductRail products={recent} label="Vistos recentemente" />
          </section>
        )}
      </div>

      {stickyOn && !allOut && !selectedOut && (
        <div className="sticky-buy" role="region" aria-label="Compra rápida">
          <img src={images[0]} alt="" width={48} height={48} />
          <div className="sticky-info">
            <span>{product.name}</span>
            <strong>{money(price)}</strong>
          </div>
          <button type="button" className="btn btn-primary" onClick={addToCart}>
            {chooseModel && !model ? 'Escolher modelo' : 'Adicionar'}
          </button>
        </div>
      )}
    </div>
  )
}

function FavCompare({ fav, inCompare, onFav, onCompare }: { fav: boolean; inCompare: boolean; onFav: () => void; onCompare: () => void }) {
  return (
    <>
      <button type="button" className={`icon-btn icon-btn-outline ${fav ? 'is-on' : ''}`} aria-pressed={fav} aria-label={fav ? 'Remover dos favoritos' : 'Salvar nos favoritos'} onClick={onFav}>
        <Icon name="heart" />
      </button>
      <button type="button" className={`icon-btn icon-btn-outline ${inCompare ? 'is-on' : ''}`} aria-pressed={inCompare} aria-label={inCompare ? 'Tirar da comparação' : 'Adicionar à comparação'} onClick={onCompare}>
        <Icon name="compare" />
      </button>
    </>
  )
}
