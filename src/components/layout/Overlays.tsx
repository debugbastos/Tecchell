import { useEffect, useState } from 'react'
import { Link, useLocation } from '../../lib/router'
import { Icon } from '../ui/Icon'
import { Drawer, EmptyState, QuantityStepper } from '../ui/Primitives'
import { useCart, useCompare, useToast, useUI } from '../../context/StoreContext'
import { freeShippingGap, money, pixPrice } from '../../lib/commerce'
import { STORE } from '../../config/store'
import { getProductById } from '../../data/products'
import { readStorage } from '../../lib/hooks'
import { getConsent, setConsent } from '../../lib/analytics'
import { waLink } from '../../lib/whatsapp'

export function FreeShippingBar({ subtotal }: { subtotal: number }) {
  const gap = freeShippingGap(subtotal)
  if (!gap) return null
  const pct = Math.min(100, (subtotal / gap.threshold) * 100)
  return (
    <div className="ship-bar">
      <p>
        {gap.reached ? (
          <>
            <Icon name="truck" size={16} /> Frete grátis liberado na {STORE.delivery.freeShippingLabel}.
          </>
        ) : (
          <>
            Faltam <strong>{money(gap.missing)}</strong> para frete grátis na {STORE.delivery.freeShippingLabel}.
          </>
        )}
      </p>
      <div className="ship-track" aria-hidden="true">
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function CartDrawer() {
  const ui = useUI()
  const cart = useCart()
  const open = ui.panel === 'cart'
  return (
    <Drawer
      open={open}
      onClose={ui.close}
      title={`Seu carrinho${cart.count ? ` (${cart.count})` : ''}`}
      className="cart-drawer"
      footer={
        cart.lines.length > 0 && (
          <>
            <div className="mini-total">
              <span>Subtotal</span>
              <strong>{money(cart.subtotal)}</strong>
            </div>
            <p className="mini-pix">
              {money(pixPrice(cart.subtotal))} no Pix. Frete calculado no atendimento.
            </p>
            <Link to="/checkout" className="btn btn-primary btn-block" onClick={ui.close}>
              Finalizar pedido
            </Link>
            <Link to="/carrinho" className="btn btn-ghost btn-block" onClick={ui.close}>
              Ver carrinho completo
            </Link>
          </>
        )
      }
    >
      {cart.lines.length === 0 ? (
        <EmptyState icon="bag" title="Seu carrinho está vazio" text="Escolha seu celular e veja os acessórios que servem nele.">
          <Link to="/loja" className="btn btn-dark" onClick={ui.close}>
            Ver produtos
          </Link>
        </EmptyState>
      ) : (
        <>
          <FreeShippingBar subtotal={cart.subtotal} />
          <ul className="mini-lines">
            {cart.lines.map((l) => (
              <li key={l.key} className="mini-line">
                <Link to={`/produto/${l.product.slug}`} onClick={ui.close} className="mini-img">
                  <img src={l.image} alt="" width={72} height={72} />
                </Link>
                <div className="mini-info">
                  <Link to={`/produto/${l.product.slug}`} onClick={ui.close} className="mini-name">
                    {l.product.name}
                  </Link>
                  {l.details.length > 0 && <p className="mini-details">{l.details.join(' / ')}</p>}
                  {l.max < l.qty && <p className="mini-warn">{l.max === 0 ? 'Esgotou. Remova para continuar.' : `Só restam ${l.max}.`}</p>}
                  <div className="mini-row">
                    <QuantityStepper size="sm" value={l.qty} max={l.max} onChange={(n) => cart.setQty(l.key, n)} />
                    <strong>{money(l.unit * l.qty)}</strong>
                  </div>
                </div>
                <button type="button" className="icon-btn icon-btn-sm" aria-label={`Remover ${l.product.name}`} onClick={() => cart.remove(l.key)}>
                  <Icon name="trash" size={17} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Drawer>
  )
}

export function Toasts() {
  const { toasts, dismiss } = useToast()
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.tone === 'error' ? 'toast-error' : ''} ${t.leaving ? 'is-leaving' : ''}`}>
          {t.image ? <img src={t.image} alt="" width={48} height={48} /> : <Icon name={t.tone === 'error' ? 'alert' : 'check'} size={20} />}
          <div className="toast-text">
            <strong>{t.title}</strong>
            {t.description && <span>{t.description}</span>}
          </div>
          {t.action && (
            <Link to={t.action.to} className="toast-action" onClick={() => dismiss(t.id)}>
              {t.action.label}
            </Link>
          )}
          <button type="button" className="toast-close" aria-label="Fechar aviso" onClick={() => dismiss(t.id)}>
            <Icon name="close" size={16} />
          </button>
          <span className="toast-timer" aria-hidden="true" />
        </div>
      ))}
    </div>
  )
}

export function WhatsAppFloat() {
  const { pathname } = useLocation()
  if (pathname === '/checkout' || pathname.startsWith('/admin')) return null
  return (
    <a
      className={`wa-float ${pathname.startsWith('/produto/') ? 'wa-float-pdp' : ''}`}
      href={waLink('Olá, Techcell! Vim pelo site e quero ajuda.')}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Conversar no WhatsApp"
    >
      <Icon name="whatsapp" size={28} />
    </a>
  )
}

export function CookieBanner() {
  const [show, setShow] = useState(false)
  const { pathname } = useLocation()
  useEffect(() => {
    const t = window.setTimeout(() => {
      // com estatísticas configuradas, pergunta de novo a quem só viu o aviso antigo
      const needsChoice = !!STORE.analytics.gaId && getConsent() === null
      setShow(needsChoice || !readStorage('privacy-ok', false))
    }, 1200)
    return () => window.clearTimeout(t)
  }, [])
  if (!show || pathname.startsWith('/admin')) return null
  const ga = !!STORE.analytics.gaId
  const choose = (c: 'all' | 'essential') => {
    setConsent(c)
    setShow(false)
  }
  return (
    <div className="cookie" role="region" aria-label="Aviso de privacidade">
      <p>
        Guardamos no seu navegador o carrinho, os favoritos, o celular escolhido e, se você entrar, a sua sessão.
        {ga ? ' Com sua permissão, também medimos as visitas (Google Analytics) para melhorar a loja. Não usamos cookies de publicidade.' : ' Não usamos cookies de publicidade nem de rastreamento.'}{' '}
        <Link to="/politica-de-privacidade">Política de privacidade</Link>
      </p>
      {ga ? (
        <div className="row-actions">
          <button type="button" className="btn btn-dark btn-sm" onClick={() => choose('all')}>
            Aceitar estatísticas
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => choose('essential')}>
            Só o essencial
          </button>
        </div>
      ) : (
        <button type="button" className="btn btn-dark btn-sm" onClick={() => choose('essential')}>
          Entendi
        </button>
      )}
    </div>
  )
}

export function CompareTray() {
  const compare = useCompare()
  const { pathname } = useLocation()
  if (!compare.ids.length || pathname === '/comparar' || pathname === '/checkout' || pathname.startsWith('/admin')) return null
  return (
    <div className="compare-tray" role="region" aria-label="Produtos para comparar">
      <div className="compare-thumbs">
        {compare.ids.map((id) => {
          const p = getProductById(id)
          if (!p) return null
          return (
            <button key={id} type="button" onClick={() => compare.remove(id)} aria-label={`Tirar ${p.name} da comparação`} title={p.name}>
              <img src={p.images[0]} alt="" width={40} height={40} />
              <Icon name="close" size={12} />
            </button>
          )
        })}
      </div>
      <Link to="/comparar" className="btn btn-primary btn-sm">
        Comparar ({compare.ids.length})
      </Link>
      <button type="button" className="link-btn" onClick={compare.clear}>
        Limpar
      </button>
    </div>
  )
}

export function HelpLink({ text }: { text: string }) {
  return (
    <a className="help-link" href={waLink(text)} target="_blank" rel="noopener noreferrer">
      <Icon name="whatsapp" size={16} />
      Dúvida? Fale com a gente
    </a>
  )
}
