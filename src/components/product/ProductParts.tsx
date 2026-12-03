import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link, useNavigate } from '../../lib/router'
import { Icon } from '../ui/Icon'
import type { Product } from '../../data/products'
import {
  compatSummary,
  discountPercent,
  findVariant,
  installments,
  isCompatible,
  modelOptions,
  money,
  needsModelChoice,
  pixPrice,
  primaryCategory,
  variesByDevice,
} from '../../lib/commerce'
import { useCart, useCompare, useDevice, useToast, useUI, useWishlist } from '../../context/StoreContext'
import { DEVICE_BRANDS, deviceLabel, devicesByBrand, getDevice } from '../../data/devices'
import { waLink } from '../../lib/whatsapp'
import { flyToCart, useRail } from '../../lib/motion'
import { ArrowButton } from '../ui/Carousel'

/* ---------------- Preço ---------------- */
export function Price({
  value,
  compareAt,
  size = 'md',
  details = true,
}: {
  value: number
  compareAt?: number
  size?: 'sm' | 'md' | 'lg'
  details?: boolean | 'pix'
}) {
  const inst = installments(value)
  const sale = compareAt && compareAt > value
  return (
    <div className={`price price-${size}`}>
      {sale && (
        <s className="price-was">
          <span className="sr-only">De </span>
          {money(compareAt)}
        </s>
      )}
      <strong className="price-now">
        {sale && <span className="sr-only">Por </span>}
        {money(value)}
      </strong>
      {details && (
        <span className="price-detail">
          {money(pixPrice(value))} no Pix
          {details === true && inst.n > 1 && (
            <>
              <br />
              ou {inst.n}x de {money(inst.value)} sem juros
            </>
          )}
        </span>
      )}
    </div>
  )
}

/* ---------------- Estrelas (só com avaliações reais) ---------------- */
export function Stars({ value, count, size = 14 }: { value: number; count?: number; size?: number }) {
  return (
    <span className="stars" aria-label={`Nota ${value.toFixed(1).replace('.', ',')} de 5${count ? `, ${count} avaliações` : ''}`}>
      <span className="stars-row" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Icon key={i} name="star" size={size} className={i <= Math.round(value) ? 'is-on' : ''} />
        ))}
      </span>
      <span className="stars-text" aria-hidden="true">
        {value.toFixed(1).replace('.', ',')}
        {count != null && <em> ({count})</em>}
      </span>
    </span>
  )
}

/* ---------------- Selos ---------------- */
export function Badges({ product, inline = false }: { product: Product; inline?: boolean }) {
  const off = discountPercent(product)
  const list: { key: string; label: string; cls: string }[] = []
  if (off) list.push({ key: 'off', label: `−${off}%`, cls: 'badge-sale' })
  if (product.badges?.includes('novo')) list.push({ key: 'novo', label: 'Novo', cls: 'badge-new' })
  if (product.featured && list.length < 2) list.push({ key: 'dest', label: 'Destaque', cls: 'badge-top' })
  if (!list.length) return null
  return (
    <div className={`badges ${inline ? 'badges-inline' : ''}`}>
      {list.slice(0, 2).map((b) => (
        <span key={b.key} className={`badge ${b.cls}`}>
          {b.label}
        </span>
      ))}
    </div>
  )
}

/* ---------------- Dica de compatibilidade ---------------- */
export function CompatHint({ product, compact = false }: { product: Product; compact?: boolean }) {
  const { deviceId } = useDevice()
  if (product.compat === 'device') return null
  const device = getDevice(deviceId)
  if (device) {
    const ok = isCompatible(product, device.id)
    return (
      <p className={`compat ${ok ? 'compat-ok' : 'compat-no'}`}>
        <Icon name={ok ? 'check' : 'close'} size={14} />
        {ok ? (compact ? 'Serve no seu celular' : `Serve no seu ${deviceLabel(device.id)}`) : compact ? 'Não serve no seu celular' : `Não serve no ${deviceLabel(device.id)}`}
      </p>
    )
  }
  const s = compatSummary(product)
  return s ? <p className="compat compat-neutral">{s}</p> : null
}

/* ---------------- Adição rápida ---------------- */
function useQuickAdd(product: Product) {
  const { deviceId } = useDevice()
  const out = product.stock <= 0
  const color = product.colors?.length === 1 ? product.colors[0].name : undefined
  const storage = product.storage?.length === 1 ? product.storage[0].label : undefined
  let model: string | undefined
  let can = !out && (product.colors?.length ?? 0) <= 1 && (product.storage?.length ?? 0) <= 1
  if (can && variesByDevice(product)) {
    const models = modelOptions(product)
    if (models.length === 1) model = models[0]
    else if (deviceId && models.includes(deviceId)) model = deviceId
    else can = false
  }
  const variant = can ? findVariant(product, { color, storage, model }) : undefined
  if (can && (!variant || variant.stock <= 0)) can = false
  return { can, sel: { color, storage, model }, out }
}

/* ---------------- Botão de compra rápida ---------------- */
/**
 * Adiciona direto quando o produto não exige escolha (cor, modelo).
 * Retorno visual: a foto voa até o carrinho e o botão vira um "check".
 */
export function useAddToCart(product: Product) {
  const cart = useCart()
  const { notify } = useToast()
  const navigate = useNavigate()
  const quick = useQuickAdd(product)
  const [added, setAdded] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const url = `/produto/${product.slug}`

  const add = (source?: Element | null) => {
    if (!quick.can) {
      navigate(url)
      return
    }
    const res = cart.add({ productId: product.id, ...quick.sel })
    if (res.ok) {
      flyToCart(source, product.images[0])
      setAdded(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setAdded(false), 1800)
      notify({
        title: 'Adicionado ao carrinho',
        description: product.name + (quick.sel.model ? ` para ${deviceLabel(quick.sel.model)}` : ''),
        image: product.images[0],
        action: { label: 'Ver carrinho', to: '/carrinho' },
      })
    } else notify({ title: 'Não foi possível adicionar', description: res.reason, tone: 'error' })
  }

  const label = quick.out
    ? `Ver ${product.name} e pedir aviso`
    : quick.can
      ? `Adicionar ${product.name} ao carrinho`
      : needsModelChoice(product)
        ? `Escolher o modelo de ${product.name}`
        : `Escolher opções de ${product.name}`

  return { can: quick.can, out: quick.out, added, add, label }
}

/* ---------------- Card de produto ---------------- */
export function ProductCard({
  product,
  priority = false,
  layout = 'grid',
  showCompare = false,
}: {
  product: Product
  priority?: boolean
  layout?: 'grid' | 'rail'
  showCompare?: boolean
}) {
  const wishlist = useWishlist()
  const compare = useCompare()
  const { notify } = useToast()
  const cat = primaryCategory(product)
  const url = `/produto/${product.slug}`
  const buy = useAddToCart(product)
  const fav = wishlist.has(product.id)
  const inCompare = compare.has(product.id)
  const [loaded, setLoaded] = useState(false)
  const [pop, setPop] = useState(false)
  const mediaRef = useRef<HTMLDivElement>(null)

  return (
    <article className={`pcard pcard-${layout} ${buy.out ? 'is-out' : ''} ${loaded ? 'is-loaded' : ''}`}>
      <div className="pcard-media" ref={mediaRef}>
        <Link to={url} tabIndex={-1} aria-hidden="true" className="pcard-img">
          <img
            src={product.images[0]}
            alt=""
            width={600}
            height={600}
            loading={priority ? 'eager' : 'lazy'}
            decoding="async"
            ref={(el) => {
              if (el?.complete && el.naturalWidth && !loaded) setLoaded(true)
            }}
            onLoad={() => setLoaded(true)}
            onError={() => setLoaded(true)}
          />
          {product.images[1] && <img className="pcard-alt" src={product.images[1]} alt="" loading="lazy" decoding="async" />}
        </Link>
        {buy.out && <span className="pcard-out">Esgotado</span>}
        <Badges product={product} />
        <button
          type="button"
          className={`pcard-fav ${fav ? 'is-on' : ''} ${pop ? 'is-pop' : ''}`}
          aria-pressed={fav}
          aria-label={fav ? `Remover ${product.name} dos favoritos` : `Salvar ${product.name} nos favoritos`}
          onClick={() => {
            if (!fav) setPop(true)
            wishlist.toggle(product.id)
          }}
          onAnimationEnd={() => setPop(false)}
        >
          <Icon name="heart" size={17} />
        </button>
        {buy.can && (
          <button type="button" className="pcard-quick" onClick={() => buy.add(mediaRef.current)} tabIndex={-1} aria-hidden="true">
            <Icon name="plus" size={16} />
            Adicionar
          </button>
        )}
      </div>
      <div className="pcard-body">
        {cat && <p className="pcard-cat">{cat.name}</p>}
        <h3 className="pcard-title">
          <Link to={url}>{product.name}</Link>
        </h3>
        {product.rating && <Stars value={product.rating.average} count={product.rating.count} size={12} />}
        <CompatHint product={product} compact />
        <div className="pcard-buy">
          <Price value={product.price} compareAt={product.compareAt} size="sm" details="pix" />
          <button
            type="button"
            className={`pcard-add ${buy.can ? '' : 'is-choose'} ${buy.added ? 'is-added' : ''}`}
            onClick={() => buy.add(mediaRef.current)}
            aria-label={buy.added ? `${product.name} adicionado ao carrinho` : buy.label}
            title={buy.can ? 'Adicionar ao carrinho' : buy.out ? 'Ver produto' : 'Escolher opções'}
          >
            <span className="pcard-add-ico" key={buy.added ? 'ok' : 'buy'}>
              <Icon name={buy.added ? 'check' : buy.can ? 'bag' : 'arrowRight'} size={18} />
            </span>
          </button>
        </div>
        {showCompare && (
          <button
            type="button"
            className={`pcard-compare ${inCompare ? 'is-on' : ''}`}
            aria-pressed={inCompare}
            onClick={() => {
              if (!compare.toggle(product.id)) notify({ title: 'Comparação cheia', description: 'Compare até 3 produtos por vez.', tone: 'error' })
            }}
          >
            <Icon name="compare" size={15} />
            {inCompare ? 'Na comparação' : 'Comparar'}
          </button>
        )}
      </div>
    </article>
  )
}

export function ProductGrid({ products, priority = 0, showCompare = false }: { products: Product[]; priority?: number; showCompare?: boolean }) {
  return (
    <div className="pgrid" data-reveal="stagger">
      {products.map((p, i) => (
        <ProductCard key={p.id} product={p} priority={i < priority} showCompare={showCompare} />
      ))}
    </div>
  )
}

/**
 * Vitrine em carrossel: rolagem com o dedo no celular, setas e barra de
 * posição no computador. Com `autoplay` (ms), anda sozinha um card por vez.
 */
export function ProductRail({ products, label, autoplay = 0 }: { products: Product[]; label: string; autoplay?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const rail = useRail(ref, autoplay)
  const key = products.map((p) => p.id).join('|')
  useEffect(() => {
    rail.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return (
    <div className={`rail ${rail.running ? 'is-auto' : ''}`} {...rail.bind}>
      <div className="prail" ref={ref} role="list" aria-label={label} key={key}>
        {products.map((p, i) => (
          <div role="listitem" key={p.id} className="prail-item" style={{ '--i': Math.min(i, 7) } as CSSProperties}>
            <ProductCard product={p} layout="rail" />
          </div>
        ))}
      </div>
      {(rail.canPrev || rail.canNext) && (
        <>
          <ArrowButton dir="prev" className="rail-arrow" onClick={rail.prev} disabled={!rail.canPrev} label={`Ver anteriores em ${label}`} />
          <ArrowButton dir="next" className="rail-arrow" onClick={rail.next} disabled={!rail.canNext} label={`Ver mais em ${label}`} />
          <div className="rail-track" aria-hidden="true">
            <span style={{ width: `${rail.size * 100}%`, transform: `translateX(${(rail.progress * (1 - rail.size) * 100) / Math.max(rail.size, 0.0001)}%)` }} />
          </div>
        </>
      )}
    </div>
  )
}

/* ---------------- Seletor de aparelho ---------------- */
export function DeviceFinder({
  onPicked,
  submitLabel = 'Ver o que serve',
}: {
  onPicked?: (id: string) => void
  submitLabel?: string
}) {
  const { deviceId, setDeviceId } = useDevice()
  const navigate = useNavigate()
  const current = getDevice(deviceId)
  const [brand, setBrand] = useState<string>(current?.brand ?? DEVICE_BRANDS[0] ?? 'Apple')
  const [model, setModel] = useState<string>(current?.id ?? '')
  const [error, setError] = useState('')

  const submit = () => {
    if (!model) {
      setError('Escolha o modelo do celular.')
      return
    }
    setDeviceId(model)
    if (onPicked) onPicked(model)
    else navigate(`/loja?ap=${model}`)
  }

  return (
    <form
      className="finder"
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        submit()
      }}
    >
      <fieldset className="finder-brands">
        <legend>Marca do celular</legend>
        <div className="seg">
          {DEVICE_BRANDS.map((b) => (
            <button
              type="button"
              key={b}
              className={brand === b ? 'is-on' : ''}
              aria-pressed={brand === b}
              onClick={() => {
                setBrand(b)
                setModel('')
              }}
            >
              {b}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="finder-row">
        <label className="select-wrap select-lg">
          <span className="sr-only">Modelo</span>
          <select
            value={model}
            onChange={(e) => {
              setModel(e.target.value)
              setError('')
            }}
            aria-invalid={!!error}
          >
            <option value="">Escolha o modelo</option>
            {devicesByBrand(brand).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" size={18} />
        </label>
        <button type="submit" className="btn btn-primary">
          {submitLabel}
        </button>
      </div>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <p className="finder-foot">
        Não achou o seu?{' '}
        <a href={waLink('Olá! Quero saber se vocês têm acessórios para o meu celular: ')} target="_blank" rel="noopener noreferrer">
          Pergunte no WhatsApp
        </a>
      </p>
    </form>
  )
}

/** Botão compacto "Meu celular" que abre o seletor */
export function DeviceChip({ className = '' }: { className?: string }) {
  const { deviceId } = useDevice()
  const ui = useUI()
  return (
    <button type="button" className={`device-chip ${className}`} onClick={() => ui.open('device')}>
      <Icon name="phone" size={18} />
      <span>
        <small>Meu celular</small>
        {deviceId ? deviceLabel(deviceId) : 'Escolher modelo'}
      </span>
      <Icon name="chevronDown" size={16} />
    </button>
  )
}
