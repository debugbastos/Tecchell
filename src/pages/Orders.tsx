import { useEffect, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from '../lib/router'
import { readStorage, useSeo, writeStorage } from '../lib/hooks'
import { money } from '../lib/commerce'
import { errorMessage, rpc } from '../lib/api'
import { maskPhone, onlyDigits } from '../lib/masks'
import { openWhatsApp, PAYMENT_LABEL, waLink, type LocalOrder } from '../lib/whatsapp'
import { Breadcrumbs, EmptyState } from '../components/ui/Primitives'
import { Icon } from '../components/ui/Icon'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/StoreContext'
import { STORE } from '../config/store'
import type { PaymentMethod } from '../lib/commerce'

/* ================= histórico local (sem CPF) ================= */
const LOCAL_KEY = 'orders-v2'
export const getLocalOrders = () => readStorage<LocalOrder[]>(LOCAL_KEY, [])
export const saveLocalOrder = (o: LocalOrder) => writeStorage(LOCAL_KEY, [o, ...getLocalOrders().filter((x) => x.number !== o.number)].slice(0, 30))
export const clearLocalOrders = () => writeStorage(LOCAL_KEY, [])

const dateFmt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
export const fmtDate = (d: string) => dateFmt.format(new Date(d))

/* ================= status ================= */
export const STATUS_LABEL: Record<string, string> = {
  novo: 'Aguardando confirmação',
  confirmado: 'Confirmado',
  pago: 'Pagamento aprovado',
  separacao: 'Em separação',
  enviado: 'Enviado',
  entregue: 'Entregue',
  cancelado: 'Cancelado',
  devolucao_solicitada: 'Devolução solicitada',
  devolvido: 'Devolvido',
}
const FLOW = ['novo', 'confirmado', 'pago', 'separacao', 'enviado', 'entregue']

export function StatusPill({ status }: { status: string }) {
  return <span className={`status status-${status}`}>{STATUS_LABEL[status] ?? status}</span>
}

/* ================= pedido completo (mesmo formato para conta e acompanhamento) ================= */
export interface OrderDetail {
  id?: string
  number: string
  status: string
  payment_status: string
  created_at: string
  delivery_method: 'entrega' | 'retirada'
  city?: string | null
  state?: string | null
  address_text?: string | null
  shipping_label: string | null
  shipping_cost: number | null
  payment_method: PaymentMethod
  installments: number
  subtotal: number
  coupon_discount: number
  pix_discount: number
  total: number
  tracking_code: string | null
  tracking_url: string | null
  items: { name: string; slug: string | null; image: string | null; qty: number; unit_price: number; line_total: number; color: string | null; storage: string | null; device_label: string | null }[]
  events: { status: string; note: string | null; created_at: string }[]
}

export function OrderView({ order, actions }: { order: OrderDetail; actions?: ReactNode }) {
  const cancelled = order.status === 'cancelado' || order.status === 'devolvido' || order.status === 'devolucao_solicitada'
  const flow = order.delivery_method === 'retirada' ? FLOW.filter((s) => s !== 'enviado') : FLOW
  const at = flow.indexOf(order.status)
  const n = (v: unknown) => Number(v ?? 0)
  return (
    <article className="order-view">
      <header className="order-view-head">
        <div>
          <h2>Pedido {order.number}</h2>
          <p className="muted">Feito em {fmtDate(order.created_at)}</p>
        </div>
        <StatusPill status={order.status} />
      </header>

      {!cancelled && (
        <ol className="order-track" aria-label="Andamento do pedido">
          {flow.map((s, i) => (
            <li key={s} className={i < at ? 'is-done' : i === at ? 'is-current' : ''}>
              <span className="order-track-dot">{i < at ? <Icon name="check" size={13} /> : i + 1}</span>
              <span className="order-track-label">{s === 'enviado' ? 'Enviado' : STATUS_LABEL[s]}</span>
            </li>
          ))}
        </ol>
      )}

      {order.tracking_code && (
        <div className="note-box">
          <Icon name="truck" size={18} />
          <p>
            Código de rastreio: <strong>{order.tracking_code}</strong>
            {order.tracking_url && (
              <>
                {' '}
                <a href={order.tracking_url} target="_blank" rel="noopener noreferrer">
                  Rastrear entrega
                </a>
              </>
            )}
          </p>
        </div>
      )}

      <ul className="order-lines">
        {order.items.map((it, i) => (
          <li key={i}>
            {it.image && <img src={it.image} alt="" width={56} height={56} />}
            <span>
              {it.qty}x {it.slug ? <Link to={`/produto/${it.slug}`}>{it.name}</Link> : it.name}
              {(it.color || it.storage || it.device_label) && <small>{[it.color, it.storage, it.device_label].filter(Boolean).join(' / ')}</small>}
            </span>
            <strong>{money(n(it.line_total))}</strong>
          </li>
        ))}
      </ul>

      <dl className="sum-totals">
        <div>
          <dt>Subtotal</dt>
          <dd>{money(n(order.subtotal))}</dd>
        </div>
        {n(order.coupon_discount) > 0 && (
          <div className="is-discount">
            <dt>Cupom</dt>
            <dd>−{money(n(order.coupon_discount))}</dd>
          </div>
        )}
        {n(order.pix_discount) > 0 && (
          <div className="is-discount">
            <dt>Desconto Pix</dt>
            <dd>−{money(n(order.pix_discount))}</dd>
          </div>
        )}
        <div>
          <dt>Frete</dt>
          <dd>
            {order.delivery_method === 'retirada'
              ? 'Retirada na loja'
              : order.shipping_cost != null
                ? `${n(order.shipping_cost) === 0 ? 'Grátis' : money(n(order.shipping_cost))}${order.shipping_label ? ` – ${order.shipping_label}` : ''}`
                : order.shipping_label || 'Informado no atendimento'}
          </dd>
        </div>
        <div className="sum-total">
          <dt>Total</dt>
          <dd>{money(n(order.total))}</dd>
        </div>
      </dl>

      <dl className="order-meta">
        <div>
          <dt>{order.delivery_method === 'retirada' ? 'Retirada' : 'Entrega'}</dt>
          <dd>{order.delivery_method === 'retirada' ? 'Na loja' : order.address_text || [order.city, order.state].filter(Boolean).join('/')}</dd>
        </div>
        <div>
          <dt>Pagamento</dt>
          <dd>
            {PAYMENT_LABEL[order.payment_method]}
            {order.payment_method === 'credito' && order.installments > 1 && ` em ${order.installments}x`} –{' '}
            {order.payment_status === 'pago' ? 'pago' : order.payment_status === 'estornado' ? 'estornado' : 'pendente'}
          </dd>
        </div>
      </dl>

      {order.events.length > 0 && (
        <section className="order-events" aria-label="Histórico">
          <h3>Histórico</h3>
          <ol>
            {[...order.events].reverse().map((e, i) => (
              <li key={i}>
                <strong>{STATUS_LABEL[e.status] ?? e.status}</strong>
                {e.note && <span>{e.note}</span>}
                <time>{fmtDate(e.created_at)}</time>
              </li>
            ))}
          </ol>
        </section>
      )}
      {actions && <div className="order-actions">{actions}</div>}
    </article>
  )
}

/* ================= confirmação depois do checkout ================= */
export function OrderConfirmation({ number }: { number: string }) {
  const order = getLocalOrders().find((o) => o.number === number)
  const { notify } = useToast()
  const { user } = useAuth()
  useSeo({ title: 'Pedido enviado', noindex: true })

  let message = order?.message ?? ''
  try {
    const last = JSON.parse(sessionStorage.getItem('techcell:last-order') ?? 'null') as { number: string; message: string } | null
    if (last && last.number === number) message = last.message
  } catch {
    /* ignore */
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message)
      notify({ title: 'Pedido copiado', description: 'Cole na conversa do WhatsApp se ela não abriu.' })
    } catch {
      notify({ title: 'Não foi possível copiar', description: 'Use o botão para abrir o WhatsApp de novo.', tone: 'error' })
    }
  }

  if (!order) {
    return (
      <div className="page">
        <div className="container">
          <EmptyState icon="receipt" title="Pedido não encontrado neste aparelho" text="Consulte o andamento com o número do pedido e o WhatsApp usado na compra.">
            <Link to={`/acompanhar?n=${encodeURIComponent(number)}`} className="btn btn-primary">
              Acompanhar pedido
            </Link>
          </EmptyState>
        </div>
      </div>
    )
  }

  const steps = [
    { title: 'Envie a mensagem', text: 'A conversa abriu com o pedido já escrito. Se ainda não enviou, toque em enviar.' },
    { title: 'Aguarde a confirmação', text: `A loja confirma estoque, frete e prazo. Sem confirmação em ${STORE.expireHours} h, o pedido é cancelado.` },
    { title: 'Pague e receba', text: 'Com tudo confirmado, você recebe a chave Pix ou o link de pagamento.' },
  ]

  return (
    <div className="page confirm-page">
      <div className="container confirm">
        <div className="confirm-head">
          <span className="confirm-icon">
            <Icon name={order.registered ? 'check' : 'whatsapp'} size={30} />
          </span>
          <h1>{order.registered ? `Pedido ${order.number} registrado` : 'Pedido enviado pelo WhatsApp'}</h1>
          <p>
            {order.registered
              ? `Os itens estão reservados. Abrimos a conversa com ${STORE.whatsappDisplay} e o pedido completo; envie a mensagem para a loja confirmar.`
              : `Não conseguimos registrar no sistema agora, então o pedido seguiu só pelo WhatsApp ${STORE.whatsappDisplay}. A equipe confere estoque e valores com você.`}
          </p>
          <div className="confirm-actions">
            <button type="button" className="btn btn-primary btn-lg" onClick={() => openWhatsApp(message)}>
              <Icon name="whatsapp" size={20} />
              Abrir o WhatsApp de novo
            </button>
            <button type="button" className="btn btn-ghost" onClick={copy}>
              <Icon name="copy" size={18} />
              Copiar pedido
            </button>
          </div>
        </div>

        <ol className="how-steps how-steps-compact">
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

        <article className="order-card">
          <header className="order-head">
            <div>
              <h2>{order.registered ? `Pedido ${order.number}` : 'Resumo enviado'}</h2>
              <p className="muted">{fmtDate(order.createdAt)}</p>
            </div>
            <strong>{money(order.total)}</strong>
          </header>
          <ul className="order-lines">
            {order.lines.map((l, i) => (
              <li key={i}>
                <img src={l.image} alt="" width={56} height={56} />
                <span>
                  {l.qty}x <Link to={`/produto/${l.slug}`}>{l.name}</Link>
                  {l.details.length > 0 && <small>{l.details.join(' / ')}</small>}
                </span>
                <strong>{money(l.unit * l.qty)}</strong>
              </li>
            ))}
          </ul>
        </article>

        <div className="confirm-foot">
          {order.registered && (
            <Link to={user ? `/conta/pedidos/${order.number}` : `/acompanhar?n=${order.number}`} className="btn btn-dark">
              Acompanhar pedido
            </Link>
          )}
          <Link to="/loja" className="btn btn-ghost">
            Continuar comprando
          </Link>
        </div>
      </div>
    </div>
  )
}

/* ================= acompanhar sem conta ================= */
export function TrackOrder() {
  const [params] = useSearchParams()
  const { user } = useAuth()
  const locals = getLocalOrders().filter((o) => o.registered)
  const initial = params.get('n') ?? ''
  const [number, setNumber] = useState(initial)
  const [phone, setPhone] = useState(() => maskPhone(locals.find((o) => o.number === initial)?.phone ?? ''))
  const [state, setState] = useState<{ s: 'idle' | 'loading' | 'notfound' | 'error'; msg?: string }>({ s: 'idle' })
  const [order, setOrder] = useState<OrderDetail | null>(null)
  useSeo({ title: 'Acompanhar pedido', noindex: true })

  const search = async (n = number, p = phone) => {
    if (!n.trim() || onlyDigits(p).length < 10) {
      setState({ s: 'error', msg: 'Informe o número do pedido e o WhatsApp com DDD usado na compra.' })
      return
    }
    setState({ s: 'loading' })
    setOrder(null)
    try {
      const r = await rpc<OrderDetail | null>('get_order_public', { p_number: n.trim(), p_phone: onlyDigits(p) })
      if (!r) setState({ s: 'notfound' })
      else {
        setOrder(r)
        setState({ s: 'idle' })
      }
    } catch (e) {
      setState({ s: 'error', msg: errorMessage(e) })
    }
  }

  useEffect(() => {
    if (initial && onlyDigits(phone).length >= 10) search(initial, phone)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className="page">
      <div className="container narrow">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Acompanhar pedido' }]} />
        <h1 className="page-title">Acompanhar pedido</h1>
        <p className="muted page-lead">
          Use o número do pedido (começa com TC) e o WhatsApp informado na compra.
          {!user && (
            <>
              {' '}
              Com uma <Link to="/conta">conta</Link>, os pedidos aparecem sozinhos.
            </>
          )}
        </p>
        <form
          className="track-form"
          onSubmit={(e) => {
            e.preventDefault()
            search()
          }}
        >
          <div className="field">
            <label htmlFor="tr-n">Número do pedido</label>
            <input id="tr-n" value={number} onChange={(e) => setNumber(e.target.value.toUpperCase())} placeholder="TC1001" autoCapitalize="characters" />
          </div>
          <div className="field">
            <label htmlFor="tr-p">WhatsApp</label>
            <input id="tr-p" value={phone} onChange={(e) => setPhone(maskPhone(e.target.value))} inputMode="numeric" placeholder="(00) 00000-0000" />
          </div>
          <button type="submit" className="btn btn-primary" disabled={state.s === 'loading'}>
            {state.s === 'loading' ? 'Buscando…' : 'Ver andamento'}
          </button>
        </form>
        {state.s === 'notfound' && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={18} />
            Não achamos um pedido com esse número e esse WhatsApp. Confira os dados ou fale com a loja.
          </p>
        )}
        {state.s === 'error' && state.msg && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={18} />
            {state.msg}
          </p>
        )}

        {order && (
          <OrderView
            order={order}
            actions={
              <a className="btn btn-dark btn-sm" href={waLink(`Olá, ${STORE.name}! Quero falar sobre o pedido ${order.number}.`)} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={16} />
                Falar sobre este pedido
              </a>
            }
          />
        )}

        {locals.length > 0 && !order && (
          <section className="section-tight-top">
            <h2 className="sub-title">Pedidos feitos neste aparelho</h2>
            <ul className="local-orders">
              {locals.map((o) => (
                <li key={o.number}>
                  <span>
                    <strong>{o.number}</strong> {fmtDate(o.createdAt)} – {money(o.total)}
                  </span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setNumber(o.number)
                      setPhone(maskPhone(o.phone))
                      search(o.number, o.phone)
                    }}
                  >
                    Ver andamento
                  </button>
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="link-btn"
              onClick={() => {
                clearLocalOrders()
                location.reload()
              }}
            >
              Apagar esta lista do aparelho
            </button>
          </section>
        )}
      </div>
    </div>
  )
}
