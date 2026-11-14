import { useMemo, useState } from 'react'
import { Link, useSearchParams } from '../lib/router'
import { useSeo } from '../lib/hooks'
import { PRODUCTS, type Product } from '../data/products'
import { CATEGORIES, getCategory } from '../data/categories'
import { DEVICE_BRANDS, deviceLabel, devicesByBrand, getDevice } from '../data/devices'
import { isCompatible, isOnSale, discountPercent, money } from '../lib/commerce'
import { searchProducts } from '../lib/search'
import { Breadcrumbs, Drawer, EmptyState } from '../components/ui/Primitives'
import { Icon } from '../components/ui/Icon'
import { ProductGrid } from '../components/product/ProductParts'
import { useDevice, useUI } from '../context/StoreContext'
import { waLink } from '../lib/whatsapp'
import { NotFound } from './InfoPages'
import { CONTENT } from '../lib/catalog'
import { useEffect } from 'react'
import { Stars } from '../components/product/ProductParts'

const PAGE = 24

const SORTS = [
  { id: 'relevancia', label: 'Mais relevantes', onlySearch: true },
  { id: 'mais-vendidos', label: 'Mais vendidos' },
  { id: 'menor-preco', label: 'Menor preço' },
  { id: 'maior-preco', label: 'Maior preço' },
  { id: 'novidades', label: 'Mais recentes' },
  { id: 'avaliados', label: 'Melhor avaliados' },
  { id: 'maior-desconto', label: 'Maior desconto' },
  { id: 'a-z', label: 'Nome de A a Z' },
]

const PRICE_RANGES = [
  { id: '0-50', label: 'Até R$ 50', min: 0, max: 50 },
  { id: '50-100', label: 'R$ 50 a R$ 100', min: 50, max: 100 },
  { id: '100-200', label: 'R$ 100 a R$ 200', min: 100, max: 200 },
  { id: '200-', label: 'Acima de R$ 200', min: 200, max: Infinity },
]

interface Filters {
  tag: string | null
  brands: string[]
  rating: boolean
  q: string
  cats: string[]
  ap: string | null
  price: string | null
  colors: string[]
  stock: boolean
  sale: boolean
}

const list = (v: string | null) => (v ? v.split(',').filter(Boolean) : [])

function applyFilters(base: Product[], f: Filters, skip?: keyof Filters) {
  const range = PRICE_RANGES.find((r) => r.id === f.price)
  return base.filter((p) => {
    if (skip !== 'cats' && f.cats.length && !p.categories.some((c) => f.cats.includes(c))) return false
    if (skip !== 'ap' && f.ap && !isCompatible(p, f.ap)) return false
    if (skip !== 'price' && range && (p.price < range.min || p.price >= range.max)) return false
    if (skip !== 'colors' && f.colors.length && !p.colors?.some((c) => f.colors.includes(c.name))) return false
    if (skip !== 'stock' && f.stock && p.stock <= 0) return false
    if (skip !== 'sale' && f.sale && !isOnSale(p)) return false
    if (skip !== 'brands' && f.brands.length && !f.brands.includes(p.brand)) return false
    if (skip !== 'rating' && f.rating && !((p.rating?.average ?? 0) >= 4)) return false
    return true
  })
}

function sortProducts(items: Product[], sort: string) {
  const arr = [...items]
  switch (sort) {
    case 'menor-preco':
      return arr.sort((a, b) => a.price - b.price)
    case 'maior-preco':
      return arr.sort((a, b) => b.price - a.price)
    case 'novidades':
      return arr.sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    case 'maior-desconto':
      return arr.sort((a, b) => discountPercent(b) - discountPercent(a) || a.salesRank - b.salesRank)
    case 'avaliados':
      return arr.sort((a, b) => (b.rating?.average ?? 0) - (a.rating?.average ?? 0) || (b.rating?.count ?? 0) - (a.rating?.count ?? 0))
    case 'a-z':
      return arr.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
    case 'relevancia':
      return arr
    default:
      return arr.sort((a, b) => (a.stock <= 0 ? 1 : 0) - (b.stock <= 0 ? 1 : 0) || a.salesRank - b.salesRank)
  }
}

export default function Catalog({ slug, offers = false }: { slug?: string; offers?: boolean }) {
  const [params, setParams] = useSearchParams()
  const { deviceId, setDeviceId } = useDevice()
  const ui = useUI()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const category = slug ? getCategory(slug) : undefined

  const f: Filters = {
    tag: params.get('tag'),
    brands: list(params.get('marca')),
    rating: params.get('nota') === '4',
    q: params.get('q') ?? '',
    cats: list(params.get('cat')),
    ap: params.get('ap'),
    price: params.get('preco'),
    colors: list(params.get('cor')),
    stock: params.get('estoque') === '1',
    sale: params.get('oferta') === '1',
  }
  const sort = params.get('ordem') ?? (f.q ? 'relevancia' : 'mais-vendidos')
  const shown = Math.max(PAGE, Number(params.get('n')) || PAGE)

  const base = useMemo(() => {
    let b = PRODUCTS
    if (slug) b = b.filter((p) => p.categories.includes(slug))
    if (offers) b = b.filter(isOnSale)
    if (f.tag) b = b.filter((p) => p.tags.includes(f.tag!))
    if (f.q) b = searchProducts(f.q, b)
    return b
  }, [slug, offers, f.q, f.tag])

  const results = useMemo(() => sortProducts(applyFilters(base, f), sort), [base, params.toString(), sort]) // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => {
    const byCat = applyFilters(base, f, 'cats')
    const byPrice = applyFilters(base, f, 'price')
    const byColor = applyFilters(base, f, 'colors')
    return {
      cat: (s: string) => byCat.filter((p) => p.categories.includes(s)).length,
      price: (id: string) => {
        const r = PRICE_RANGES.find((x) => x.id === id)!
        return byPrice.filter((p) => p.price >= r.min && p.price < r.max).length
      },
      color: (c: string) => byColor.filter((p) => p.colors?.some((x) => x.name === c)).length,
      stock: applyFilters(base, f, 'stock').filter((p) => p.stock > 0).length,
      sale: applyFilters(base, f, 'sale').filter(isOnSale).length,
      brand: (b: string) => applyFilters(base, f, 'brands').filter((p) => p.brand === b).length,
      rating: applyFilters(base, f, 'rating').filter((p) => (p.rating?.average ?? 0) >= 4).length,
    }
  }, [base, params.toString()]) // eslint-disable-line react-hooks/exhaustive-deps

  const brandOptions = useMemo(() => Array.from(new Set(base.map((p) => p.brand))).sort((a, b) => a.localeCompare(b, 'pt-BR')), [base])
  const anyRated = useMemo(() => base.some((p) => p.rating), [base])

  useEffect(() => {
    if (params.get('filtros') === '1') {
      setFiltersOpen(true)
      const next = new URLSearchParams(params)
      next.delete('filtros')
      setParams(next)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const colorOptions = useMemo(() => {
    const m = new Map<string, string>()
    base.forEach((p) => p.colors?.forEach((c) => m.set(c.name, c.hex)))
    return Array.from(m.entries())
  }, [base])

  /* ---- alterar parâmetros ---- */
  const update = (mut: (p: URLSearchParams) => void) => {
    const next = new URLSearchParams(params)
    mut(next)
    next.delete('n')
    setParams(next)
  }
  const toggleList = (key: string, value: string) =>
    update((p) => {
      const cur = list(p.get(key))
      const nxt = cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value]
      if (nxt.length) p.set(key, nxt.join(','))
      else p.delete(key)
    })
  const setOne = (key: string, value: string | null) =>
    update((p) => {
      if (value) p.set(key, value)
      else p.delete(key)
    })
  const clearAll = () => update((p) => ['cat', 'ap', 'preco', 'cor', 'estoque', 'oferta', 'marca', 'nota', 'tag'].forEach((k) => p.delete(k)))

  const chips: { label: string; remove: () => void }[] = []
  f.cats.forEach((c) => chips.push({ label: getCategory(c)?.name ?? c, remove: () => toggleList('cat', c) }))
  if (f.ap) chips.push({ label: `Serve no ${deviceLabel(f.ap)}`, remove: () => setOne('ap', null) })
  if (f.price) chips.push({ label: PRICE_RANGES.find((r) => r.id === f.price)?.label ?? f.price, remove: () => setOne('preco', null) })
  f.colors.forEach((c) => chips.push({ label: `Cor: ${c}`, remove: () => toggleList('cor', c) }))
  if (f.stock) chips.push({ label: 'Em estoque', remove: () => setOne('estoque', null) })
  if (f.sale) chips.push({ label: 'Em oferta', remove: () => setOne('oferta', null) })
  f.brands.forEach((b) => chips.push({ label: `Marca: ${b}`, remove: () => toggleList('marca', b) }))
  if (f.rating) chips.push({ label: '4 estrelas ou mais', remove: () => setOne('nota', null) })
  const tagTitle = f.tag ? CONTENT.inspirations.find((i) => i.link.includes(`tag=${f.tag}`))?.title ?? `#${f.tag}` : null
  if (tagTitle) chips.push({ label: tagTitle, remove: () => setOne('tag', null) })

  /* ---- textos ---- */
  const title = category ? category.name : offers ? 'Ofertas' : f.q ? `Resultados para “${f.q}”` : tagTitle ?? 'Todos os produtos'
  const intro = category
    ? category.description
    : offers
      ? 'Produtos com preço reduzido enquanto durar o estoque.'
      : f.q
        ? null
        : 'Acessórios e celulares da Techcell. Escolha seu aparelho para ver só o que serve nele.'

  useSeo({
    title: f.q ? `Busca: ${f.q}` : title,
    description: intro ?? `Resultados da busca por ${f.q} na Techcell.`,
    noindex: !!f.q,
  })

  if (slug && !category) return <NotFound />

  const apDevice = getDevice(f.ap)
  const visible = results.slice(0, shown)

  const filterPanel = (
    <div className="filters">
      {!slug && (
        <fieldset className="filter-group">
          <legend>Categoria</legend>
          {CATEGORIES.map((c) => {
            const n = counts.cat(c.slug)
            const on = f.cats.includes(c.slug)
            if (!n && !on) return null
            return (
              <label key={c.slug} className="check">
                <input type="checkbox" checked={on} onChange={() => toggleList('cat', c.slug)} />
                <span>{c.name}</span>
                <em>{n}</em>
              </label>
            )
          })}
        </fieldset>
      )}

      <fieldset className="filter-group">
        <legend>Serve no aparelho</legend>
        <label className="select-wrap">
          <span className="sr-only">Modelo do celular</span>
          <select
            value={f.ap ?? ''}
            onChange={(e) => {
              const v = e.target.value || null
              if (v) setDeviceId(v)
              setOne('ap', v)
            }}
          >
            <option value="">Qualquer aparelho</option>
            {DEVICE_BRANDS.map((b) => (
              <optgroup key={b} label={b}>
                {devicesByBrand(b).map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <Icon name="chevronDown" size={18} />
        </label>
      </fieldset>

      {brandOptions.length > 1 && (
        <fieldset className="filter-group">
          <legend>Marca</legend>
          {brandOptions.map((b) => {
            const n = counts.brand(b)
            const on = f.brands.includes(b)
            if (!n && !on) return null
            return (
              <label key={b} className="check">
                <input type="checkbox" checked={on} onChange={() => toggleList('marca', b)} />
                <span>{b}</span>
                <em>{n}</em>
              </label>
            )
          })}
        </fieldset>
      )}

      {anyRated && (
        <fieldset className="filter-group">
          <legend>Avaliação</legend>
          <label className="check">
            <input type="checkbox" checked={f.rating} onChange={() => setOne('nota', f.rating ? null : '4')} />
            <span>
              <Stars value={4} size={13} /> ou mais
            </span>
            <em>{counts.rating}</em>
          </label>
        </fieldset>
      )}

      <fieldset className="filter-group">
        <legend>Preço</legend>
        {PRICE_RANGES.map((r) => {
          const n = counts.price(r.id)
          return (
            <label key={r.id} className="check check-radio">
              <input
                type="radio"
                name="preco"
                checked={f.price === r.id}
                onChange={() => setOne('preco', r.id)}
                onClick={() => f.price === r.id && setOne('preco', null)}
                disabled={!n && f.price !== r.id}
              />
              <span>{r.label}</span>
              <em>{n}</em>
            </label>
          )
        })}
      </fieldset>

      {colorOptions.length > 1 && (
        <fieldset className="filter-group">
          <legend>Cor</legend>
          <div className="swatch-list">
            {colorOptions.map(([name, hex]) => {
              const on = f.colors.includes(name)
              return (
                <button
                  key={name}
                  type="button"
                  className={`swatch-btn ${on ? 'is-on' : ''}`}
                  aria-pressed={on}
                  onClick={() => toggleList('cor', name)}
                >
                  <span style={{ background: hex }} />
                  {name} <em>{counts.color(name)}</em>
                </button>
              )
            })}
          </div>
        </fieldset>
      )}

      <fieldset className="filter-group">
        <legend>Disponibilidade</legend>
        <label className="check">
          <input type="checkbox" checked={f.stock} onChange={() => setOne('estoque', f.stock ? null : '1')} />
          <span>Só com estoque</span>
          <em>{counts.stock}</em>
        </label>
        {!offers && (
          <label className="check">
            <input type="checkbox" checked={f.sale} onChange={() => setOne('oferta', f.sale ? null : '1')} />
            <span>Só ofertas</span>
            <em>{counts.sale}</em>
          </label>
        )}
      </fieldset>

      {chips.length > 0 && (
        <button type="button" className="btn btn-ghost btn-sm btn-block" onClick={clearAll}>
          Limpar filtros
        </button>
      )}
    </div>
  )

  return (
    <div className="page catalog">
      <div className="container">
        <Breadcrumbs
          items={[
            { label: 'Início', to: '/' },
            ...(category || offers || f.q ? [{ label: 'Produtos', to: '/loja' }] : []),
            { label: category ? category.name : offers ? 'Ofertas' : f.q ? 'Busca' : 'Produtos' },
          ]}
        />
        <header className="catalog-head">
          <h1>{title}</h1>
          {intro && <p>{intro}</p>}
        </header>

        {slug && (
          <nav className="cat-chips" aria-label="Outras categorias">
            {CATEGORIES.map((c) => (
              <Link key={c.slug} to={`/categoria/${c.slug}${params.toString() ? `?${params.toString()}` : ''}`} aria-current={c.slug === slug ? 'page' : undefined}>
                {c.name}
              </Link>
            ))}
          </nav>
        )}

        {apDevice ? (
          <div className="device-banner">
            <Icon name="phone" size={20} />
            <p>
              Mostrando só o que serve no <strong>{deviceLabel(apDevice.id)}</strong>.
            </p>
            <button type="button" className="link-btn" onClick={() => ui.open('device')}>
              Trocar
            </button>
            <button type="button" className="link-btn" onClick={() => setOne('ap', null)}>
              Ver tudo
            </button>
          </div>
        ) : (
          deviceId && (
            <div className="device-banner device-banner-soft">
              <Icon name="phone" size={20} />
              <p>Seu aparelho é o {deviceLabel(deviceId)}.</p>
              <button type="button" className="link-btn" onClick={() => setOne('ap', deviceId)}>
                Mostrar só o que serve nele
              </button>
            </div>
          )
        )}

        <div className="catalog-layout">
          <aside className="catalog-aside" aria-label="Filtros">
            {filterPanel}
          </aside>

          <div className="catalog-main">
            <div className="toolbar">
              <button type="button" className="btn btn-ghost btn-sm toolbar-filter" onClick={() => setFiltersOpen(true)}>
                <Icon name="sliders" size={17} />
                Filtros{chips.length ? ` (${chips.length})` : ''}
              </button>
              <p className="toolbar-count" aria-live="polite">
                {results.length} {results.length === 1 ? 'produto' : 'produtos'}
              </p>
              <label className="select-wrap toolbar-sort">
                <span className="toolbar-sort-label">Ordenar por</span>
                <select value={sort} onChange={(e) => setOne('ordem', e.target.value)}>
                  {SORTS.filter((s) => (!s.onlySearch || f.q) && (s.id !== 'avaliados' || anyRated)).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
                <Icon name="chevronDown" size={18} />
              </label>
            </div>

            {chips.length > 0 && (
              <ul className="active-chips" aria-label="Filtros aplicados">
                {chips.map((c) => (
                  <li key={c.label}>
                    <button type="button" onClick={c.remove} aria-label={`Remover filtro ${c.label}`}>
                      {c.label}
                      <Icon name="close" size={14} />
                    </button>
                  </li>
                ))}
                <li>
                  <button type="button" className="link-btn" onClick={clearAll}>
                    Limpar tudo
                  </button>
                </li>
              </ul>
            )}

            {results.length === 0 ? (
              <EmptyState
                icon="search"
                title={f.q ? `Nada encontrado para “${f.q}”` : 'Nenhum produto com esses filtros'}
                text="Tente tirar algum filtro, buscar pelo tipo de acessório ou pergunte para a gente: muitas vezes temos na loja e ainda não está no site."
              >
                {chips.length > 0 && (
                  <button type="button" className="btn btn-dark" onClick={clearAll}>
                    Limpar filtros
                  </button>
                )}
                <a className="btn btn-ghost" href={waLink(`Olá! Procuro ${f.q || 'um acessório'}${f.ap ? ` para ${deviceLabel(f.ap)}` : ''}. Vocês têm?`)} target="_blank" rel="noopener noreferrer">
                  <Icon name="whatsapp" size={18} />
                  Perguntar no WhatsApp
                </a>
                <div className="empty-cats">
                  {CATEGORIES.slice(0, 6).map((c) => (
                    <Link key={c.slug} to={`/categoria/${c.slug}`}>
                      {c.name}
                    </Link>
                  ))}
                </div>
              </EmptyState>
            ) : (
              <>
                <ProductGrid products={visible} priority={4} showCompare />
                <div className="load-more">
                  <p>
                    Mostrando {visible.length} de {results.length}
                  </p>
                  <div className="load-track" aria-hidden="true">
                    <span style={{ width: `${(visible.length / results.length) * 100}%` }} />
                  </div>
                  {visible.length < results.length && (
                    <button
                      type="button"
                      className="btn btn-dark"
                      onClick={() => {
                        const next = new URLSearchParams(params)
                        next.set('n', String(shown + PAGE))
                        setParams(next)
                      }}
                    >
                      Carregar mais produtos
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <Drawer
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        side="left"
        title="Filtros"
        footer={
          <button type="button" className="btn btn-primary btn-block" onClick={() => setFiltersOpen(false)}>
            Ver {results.length} {results.length === 1 ? 'produto' : 'produtos'}
          </button>
        }
      >
        {filterPanel}
      </Drawer>
    </div>
  )
}

export const formatRange = (min: number, max: number) => (max === Infinity ? `acima de ${money(min)}` : `${money(min)} a ${money(max)}`)
