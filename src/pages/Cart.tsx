import { useMemo, useState } from 'react'
import { Link } from '../lib/router'
import { useSeo } from '../lib/hooks'
import { useCart, useToast, useWishlist } from '../context/StoreContext'
import { money } from '../lib/commerce'
import { useQuote } from '../lib/quote'
import { Breadcrumbs, EmptyState, QuantityStepper } from '../components/ui/Primitives'
import { Icon } from '../components/ui/Icon'
import { ProductGrid } from '../components/product/ProductParts'
import { SummaryTotals } from '../components/product/OrderSummary'
import { ShippingEstimator } from '../components/product/Shipping'
import { FreeShippingBar } from '../components/layout/Overlays'
import { PRODUCTS } from '../data/products'
import { STORE } from '../config/store'

export default function Cart() {
  const cart = useCart()
  const wishlist = useWishlist()
  const { notify } = useToast()
  const [code, setCode] = useState('')
  useSeo({ title: 'Carrinho', noindex: true })

  const { totals, status } = useQuote(cart.lines, cart.coupon)
  const blocked = cart.lines.filter((l) => l.max < l.qty)

  const applyCoupon = () => {
    const c = code.trim().toUpperCase()
    if (!c) return
    cart.setCoupon(c)
    setCode('')
  }

  const couponState = !cart.coupon
    ? null
    : totals.couponCode
      ? { tone: 'ok' as const, text: totals.couponDescription || `Cupom ${totals.couponCode} aplicado.` }
      : status === 'loading' || status === 'idle'
        ? { tone: 'wait' as const, text: 'Conferindo o cupom…' }
        : status === 'offline' || status === 'error'
          ? { tone: 'wait' as const, text: 'Sem conexão com a loja agora: o cupom será conferido no atendimento.' }
          : { tone: 'error' as const, text: totals.couponMessage || 'Cupom inválido.' }

  const suggestions = useMemo(() => {
    const inCart = new Set(cart.lines.map((l) => l.productId))
    const models = new Set(cart.lines.map((l) => l.model).filter(Boolean) as string[])
    const cats = new Set(cart.lines.flatMap((l) => l.product.categories))
    const pairs: [string, string][] = [
      ['capinhas', 'peliculas'],
      ['peliculas', 'capinhas'],
      ['carregadores', 'cabos'],
      ['cabos', 'carregadores'],
      ['smartphones', 'capinhas'],
    ]
    return PRODUCTS.filter((p) => !inCart.has(p.id) && p.stock > 0)
      .map((p) => {
        let s = 0
        if (Array.isArray(p.compat) && p.compat.some((m) => models.has(m))) s += 3
        for (const [a, b] of pairs) if (cats.has(a) && p.categories.includes(b)) s += 2
        return { p, s }
      })
      .sort((a, b) => b.s - a.s || a.p.salesRank - b.p.salesRank)
      .slice(0, 4)
      .map((x) => x.p)
  }, [cart.lines])

  if (cart.lines.length === 0) {
    return (
      <div className="page">
        <div className="container">
          <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Carrinho' }]} />
          <EmptyState icon="bag" title="Seu carrinho está vazio" text="Escolha seu celular e veja os acessórios que servem nele.">
            <Link to="/loja" className="btn btn-primary">
              Ver produtos
            </Link>
            <Link to="/favoritos" className="btn btn-ghost">
              Ver favoritos
            </Link>
          </EmptyState>
          <section className="section">
            <div className="section-head">
              <h2>Mais vendidos</h2>
            </div>
            <ProductGrid products={[...PRODUCTS].filter((p) => p.stock > 0).sort((a, b) => a.salesRank - b.salesRank).slice(0, 4)} />
          </section>
        </div>
      </div>
    )
  }

  return (
    <div className="page cart-page">
      <div className="container">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Carrinho' }]} />
        <h1 className="page-title">Carrinho</h1>

        <div className="checkout-layout">
          <div>
            <FreeShippingBar subtotal={totals.subtotal - totals.couponDiscount} />
            {blocked.length > 0 && (
              <div className="note-box note-warn" role="alert">
                <Icon name="alert" size={18} />
                <p>Alguns itens mudaram de estoque. Ajuste as quantidades marcadas para continuar.</p>
              </div>
            )}
            <ul className="cart-lines">
              {cart.lines.map((l) => (
                <li key={l.key} className={`cart-line ${l.max < l.qty ? 'is-blocked' : ''}`}>
                  <Link to={`/produto/${l.product.slug}`} className="cart-img">
                    <img src={l.image} alt="" width={112} height={112} />
                  </Link>
                  <div className="cart-info">
                    <Link to={`/produto/${l.product.slug}`} className="cart-name">
                      {l.product.name}
                    </Link>
                    {l.details.length > 0 && <p className="cart-details">{l.details.join(' / ')}</p>}
                    <p className="cart-unit">{money(l.unit)} cada</p>
                    {l.max === 0 ? (
                      <p className="cart-low is-out">Esgotou. Remova o item para continuar.</p>
                    ) : l.max < l.qty ? (
                      <p className="cart-low is-out">Só restam {l.max}. Diminua a quantidade.</p>
                    ) : (
                      l.max <= 3 && <p className="cart-low">Últimas {l.max} unidades</p>
                    )}
                    <div className="cart-actions">
                      <button
                        type="button"
                        className="link-btn"
                        onClick={() => {
                          if (!wishlist.has(l.productId)) wishlist.toggle(l.productId)
                          cart.remove(l.key)
                          notify({ title: 'Salvo nos favoritos', description: l.product.name, action: { label: 'Ver favoritos', to: '/favoritos' } })
                        }}
                      >
                        Salvar para depois
                      </button>
                      <button type="button" className="link-btn" onClick={() => cart.remove(l.key)}>
                        Remover
                      </button>
                    </div>
                  </div>
                  <div className="cart-qty">
                    <QuantityStepper value={l.qty} max={Math.max(1, l.max)} onChange={(n) => cart.setQty(l.key, n)} label={`Quantidade de ${l.product.name}`} />
                    <strong>{money(l.unit * l.qty)}</strong>
                  </div>
                </li>
              ))}
            </ul>
            <Link to="/loja" className="text-link">
              <Icon name="arrowLeft" size={16} /> Continuar comprando
            </Link>
          </div>

          <aside className="summary" aria-label="Resumo do pedido">
            <h2>Resumo</h2>
            <div className="coupon">
              {cart.coupon ? (
                <div className={`coupon-applied coupon-${couponState?.tone}`}>
                  <span>
                    <strong>{cart.coupon}</strong> {couponState?.text}
                  </span>
                  <button type="button" className="link-btn" onClick={() => cart.setCoupon(null)}>
                    Remover
                  </button>
                </div>
              ) : (
                <form
                  className="coupon-form"
                  onSubmit={(e) => {
                    e.preventDefault()
                    applyCoupon()
                  }}
                >
                  <label htmlFor="cupom">Cupom de desconto</label>
                  <div>
                    <input id="cupom" value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="Digite o código" autoCapitalize="characters" />
                    <button type="submit" className="btn btn-ghost btn-sm">
                      Aplicar
                    </button>
                  </div>
                </form>
              )}
            </div>
            <ShippingEstimator subtotal={totals.subtotal - totals.couponDiscount} compact />
            <SummaryTotals totals={totals} loading={status === 'loading'} />
            {blocked.length > 0 ? (
              <button type="button" className="btn btn-primary btn-lg btn-block" disabled>
                Ajuste o estoque para continuar
              </button>
            ) : (
              <Link to="/checkout" className="btn btn-primary btn-lg btn-block">
                Continuar para entrega e pagamento
              </Link>
            )}
            <p className="summary-note">
              <Icon name="shield" size={16} />
              Sem dados de cartão no site. O pedido é registrado e confirmado com você pelo WhatsApp {STORE.whatsappDisplay}.
            </p>
          </aside>
        </div>

        {suggestions.length > 0 && (
          <section className="section">
            <div className="section-head">
              <h2>Leve também</h2>
            </div>
            <ProductGrid products={suggestions} />
          </section>
        )}
      </div>
    </div>
  )
}
