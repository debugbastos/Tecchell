import { useEffect, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from '../lib/router'
import { db, eq, errorMessage, rpc } from '../lib/api'
import { useToast } from '../context/StoreContext'
import { useAuth } from '../context/AuthContext'
import { STATUS_LABEL, StatusPill } from '../pages/Orders'
import { PAYMENT_LABEL, customerMessage, waLink } from '../lib/whatsapp'
import { Icon } from '../components/ui/Icon'
import { Empty, F, Loading, PageHead, Pager, brlf, dateTime, downloadCsv, phoneFmt, useConfirm, useDebounced, useLoad } from './kit'
import type { PaymentMethod } from '../lib/commerce'

const PAGE = 25
const STATUSES = Object.keys(STATUS_LABEL)

interface Row {
  id: string
  number: string
  status: string
  payment_status: string
  customer_name: string
  customer_phone: string
  total: number
  created_at: string
  delivery_method: string
  payment_method: PaymentMethod
}

export function OrdersAdmin({ id }: { id?: string }) {
  return id ? <OrderDetailAdmin number={id} /> : <OrderList />
}

function OrderList() {
  const [params, setParams] = useSearchParams()
  const status = params.get('status') ?? ''
  const [q, setQ] = useState(params.get('q') ?? '')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const dq = useDebounced(q)

  const filter = () => {
    const f: string[] = []
    if (status) f.push(eq('status', status))
    if (from) f.push(`created_at=gte.${from}T00:00:00-03:00`)
    if (to) f.push(`created_at=lte.${to}T23:59:59-03:00`)
    const t = dq.trim().replace(/[*,()]/g, ' ')
    if (t) {
      const digits = t.replace(/\D/g, '')
      const ors = [`number.ilike.*${t}*`, `customer_name.ilike.*${t}*`, `customer_email.ilike.*${t}*`]
      if (digits.length >= 4) ors.push(`customer_phone.like.*${digits}*`)
      f.push(`or=(${encodeURIComponent(ors.join(','))})`)
    }
    return f.join('&')
  }

  useEffect(() => setPage(0), [status, dq, from, to])
  const res = useLoad(
    () =>
      db.select<Row>('orders', `select=id,number,status,payment_status,customer_name,customer_phone,total,created_at,delivery_method,payment_method&order=created_at.desc&${filter()}`, {
        count: true,
        range: [page * PAGE, page * PAGE + PAGE - 1],
      }),
    [status, dq, from, to, page],
  )

  const exportAll = async () => {
    const { rows } = await db.select<Record<string, unknown>>('orders', `select=number,created_at,status,payment_status,customer_name,customer_phone,customer_email,delivery_method,shipping_cost,payment_method,installments,coupon_code,subtotal,coupon_discount,pix_discount,total,tracking_code&order=created_at.desc&${filter()}`)
    downloadCsv('pedidos', rows)
  }

  return (
    <>
      <PageHead
        title="Pedidos"
        text="Pedidos registrados pelo site. Confirme com o cliente no WhatsApp e atualize a situação aqui."
        actions={
          <button type="button" className="btn btn-ghost btn-sm" onClick={exportAll}>
            <Icon name="download" size={16} /> Exportar CSV
          </button>
        }
      />
      <div className="ad-toolbar">
        <input className="ad-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Número, nome, e-mail ou telefone" aria-label="Buscar pedidos" />
        <div className="select-wrap">
          <select
            value={status}
            aria-label="Situação"
            onChange={(e) => {
              const n = new URLSearchParams(params)
              if (e.target.value) n.set('status', e.target.value)
              else n.delete('status')
              setParams(n)
            }}
          >
            <option value="">Todas as situações</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
          <Icon name="chevronDown" size={16} />
        </div>
        <div className="ad-dates">
          <label>
            De <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label>
            até <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
        </div>
      </div>
      <Loading state={res} />
      {res.data &&
        (res.data.rows.length ? (
          <>
            <div className="ad-table-wrap">
              <table className="ad-table ad-table-click">
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Cliente</th>
                    <th>Situação</th>
                    <th>Pagamento</th>
                    <th className="num">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {res.data.rows.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link to={`/admin/pedidos/${o.number}`} className="strong">
                          {o.number}
                        </Link>
                        <small className="block muted">{dateTime(o.created_at)}</small>
                      </td>
                      <td>
                        {o.customer_name}
                        <small className="block muted">
                          {phoneFmt(o.customer_phone)} · {o.delivery_method === 'retirada' ? 'Retirada' : 'Entrega'}
                        </small>
                      </td>
                      <td>
                        <StatusPill status={o.status} />
                      </td>
                      <td>
                        {PAYMENT_LABEL[o.payment_method]}
                        <small className={`block ${o.payment_status === 'pago' ? 'txt-ok' : 'muted'}`}>{o.payment_status}</small>
                      </td>
                      <td className="num">{brlf(o.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pager page={page} size={PAGE} total={res.data.count ?? 0} onPage={setPage} />
          </>
        ) : (
          <Empty text="Nenhum pedido com esses filtros." />
        ))}
    </>
  )
}

interface Full {
  id: string
  number: string
  user_id: string | null
  status: string
  payment_status: string
  customer_name: string
  customer_phone: string
  customer_email: string | null
  customer_cpf: string | null
  delivery_method: 'entrega' | 'retirada'
  address: Record<string, string> | null
  shipping_label: string | null
  shipping_cost: number | null
  payment_method: PaymentMethod
  installments: number
  change_for: string | null
  coupon_code: string | null
  subtotal: number
  coupon_discount: number
  pix_discount: number
  total: number
  notes: string | null
  tracking_code: string | null
  tracking_url: string | null
  cancel_reason: string | null
  created_at: string
  order_items: { id: number; name: string; slug: string | null; image: string | null; qty: number; unit_price: number; line_total: number; color: string | null; storage: string | null; device_label: string | null }[]
  order_events: { id: number; status: string; note: string | null; visible_to_customer: boolean; created_at: string }[]
  order_requests: { id: string; kind: string; message: string; status: string; response: string | null; created_at: string }[]
}

function OrderDetailAdmin({ number }: { number: string }) {
  const { notify } = useToast()
  const { isManager } = useAuth()
  const { confirm, node } = useConfirm()
  const res = useLoad(
    () =>
      db
        .select<Full>('orders', `select=*,order_items(*),order_events(*),order_requests(id,kind,message,status,response,created_at)&${eq('number', number)}`)
        .then((r) => r.rows[0] ?? null),
    [number],
  )
  const o = res.data
  const [form, setForm] = useState({ status: '', payment_status: '', shipping_cost: '', shipping_label: '', tracking_code: '', tracking_url: '', note: '', visible: true })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!o) return
    setForm({
      status: o.status,
      payment_status: o.payment_status,
      shipping_cost: o.shipping_cost != null ? String(o.shipping_cost) : '',
      shipping_label: o.shipping_label ?? '',
      tracking_code: o.tracking_code ?? '',
      tracking_url: o.tracking_url ?? '',
      note: '',
      visible: true,
    })
  }, [o])

  const save = async (e?: FormEvent, override?: Partial<typeof form>) => {
    e?.preventDefault()
    if (!o) return
    const f = { ...form, ...override }
    setBusy(true)
    try {
      await rpc('admin_update_order', {
        p_id: o.id,
        p: {
          status: f.status,
          payment_status: f.payment_status,
          shipping_cost: f.shipping_cost.replace(',', '.'),
          shipping_label: f.shipping_label,
          tracking_code: f.tracking_code,
          tracking_url: f.tracking_url,
          note: f.note,
          visible: f.visible,
        },
      })
      notify({ title: `Pedido ${o.number} atualizado` })
      res.reload()
    } catch (e2) {
      notify({ title: 'Não foi possível salvar', description: errorMessage(e2), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  if (!o)
    return (
      <>
        <PageHead title={`Pedido ${number}`} actions={<Link to="/admin/pedidos" className="btn btn-ghost btn-sm">Voltar</Link>} />
        <Loading state={res} />
        {!res.loading && !res.error && <Empty text="Pedido não encontrado." />}
      </>
    )

  const closed = o.status === 'cancelado' || o.status === 'devolvido'
  const a = o.address
  const wa = (text: string) => waLink(text, `55${o.customer_phone}`)
  const quick = (status: string, note: string) => () => save(undefined, { status, note })

  return (
    <>
      {node}
      <PageHead
        title={`Pedido ${o.number}`}
        text={`Feito em ${dateTime(o.created_at)}`}
        actions={
          <>
            <Link to="/admin/pedidos" className="btn btn-ghost btn-sm">
              <Icon name="arrowLeft" size={16} /> Pedidos
            </Link>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
              Imprimir
            </button>
          </>
        }
      />
      <div className="ad-grid-main">
        <div className="ad-stack">
          <section className="ad-card">
            <div className="ad-card-head">
              <h2>Itens</h2>
              <StatusPill status={o.status} />
            </div>
            <table className="ad-table">
              <tbody>
                {o.order_items.map((i) => (
                  <tr key={i.id}>
                    <td className="ad-thumb">{i.image && <img src={i.image} alt="" width={44} height={44} />}</td>
                    <td>
                      {i.qty}x {i.name}
                      {(i.color || i.storage || i.device_label) && <small className="block muted">{[i.color, i.storage, i.device_label].filter(Boolean).join(' / ')}</small>}
                    </td>
                    <td className="num ad-items-unit">{brlf(i.unit_price)}</td>
                    <td className="num strong">{brlf(i.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <dl className="sum-totals">
              <div>
                <dt>Subtotal</dt>
                <dd>{brlf(o.subtotal)}</dd>
              </div>
              {Number(o.coupon_discount) > 0 && (
                <div className="is-discount">
                  <dt>Cupom {o.coupon_code}</dt>
                  <dd>−{brlf(o.coupon_discount)}</dd>
                </div>
              )}
              {Number(o.pix_discount) > 0 && (
                <div className="is-discount">
                  <dt>Desconto Pix</dt>
                  <dd>−{brlf(o.pix_discount)}</dd>
                </div>
              )}
              <div>
                <dt>Frete</dt>
                <dd>{o.delivery_method === 'retirada' ? 'Retirada' : o.shipping_cost != null ? brlf(o.shipping_cost) : 'A definir'}</dd>
              </div>
              <div className="sum-total">
                <dt>Total</dt>
                <dd>{brlf(o.total)}</dd>
              </div>
            </dl>
          </section>

          <section className="ad-card">
            <h2>Atualizar pedido</h2>
            {!closed && (
              <div className="chip-row ad-quick">
                {o.status === 'novo' && (
                  <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={quick('confirmado', 'Estoque e frete confirmados com o cliente')}>
                    Confirmar pedido
                  </button>
                )}
                {o.payment_status !== 'pago' && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={quick('pago', 'Pagamento recebido')}>
                    Marcar como pago
                  </button>
                )}
                {['pago', 'confirmado'].includes(o.status) && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={quick('separacao', 'Pedido em separação')}>
                    Em separação
                  </button>
                )}
                {o.status !== 'entregue' && (
                  <button type="button" className="btn btn-ghost btn-sm" disabled={busy} onClick={quick('entregue', o.delivery_method === 'retirada' ? 'Retirado na loja' : 'Entregue')}>
                    Marcar entregue
                  </button>
                )}
                <button type="button" className="btn btn-danger btn-sm" disabled={busy} onClick={() => confirm(`Cancelar o pedido ${o.number}? Os itens voltam ao estoque.`, quick('cancelado', 'Cancelado pela loja'), true)}>
                  Cancelar
                </button>
              </div>
            )}
            <form className="form-grid" onSubmit={save}>
              <F label="Situação">
                <div className="select-wrap">
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} disabled={closed}>
                    {STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                  <Icon name="chevronDown" size={16} />
                </div>
              </F>
              <F label="Pagamento">
                <div className="select-wrap">
                  <select value={form.payment_status} onChange={(e) => setForm({ ...form, payment_status: e.target.value })}>
                    <option value="pendente">Pendente</option>
                    <option value="pago">Pago</option>
                    <option value="estornado">Estornado</option>
                  </select>
                  <Icon name="chevronDown" size={16} />
                </div>
              </F>
              {o.delivery_method === 'entrega' && (
                <>
                  <F label="Valor do frete (R$)" hint="Somado ao total do pedido">
                    <input value={form.shipping_cost} onChange={(e) => setForm({ ...form, shipping_cost: e.target.value })} inputMode="decimal" placeholder="Ex.: 18,90" />
                  </F>
                  <F label="Modalidade de envio">
                    <input value={form.shipping_label} onChange={(e) => setForm({ ...form, shipping_label: e.target.value })} placeholder="PAC, Sedex, motoboy…" />
                  </F>
                  <F label="Código de rastreio">
                    <input value={form.tracking_code} onChange={(e) => setForm({ ...form, tracking_code: e.target.value.toUpperCase() })} />
                  </F>
                  <F label="Link de rastreio (opcional)">
                    <input value={form.tracking_url} onChange={(e) => setForm({ ...form, tracking_url: e.target.value })} placeholder="https://" />
                  </F>
                </>
              )}
              <F label="Observação no histórico" span>
                <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Ex.: cliente pediu entrega à tarde" />
              </F>
              <label className="check span-2">
                <input type="checkbox" checked={form.visible} onChange={(e) => setForm({ ...form, visible: e.target.checked })} />
                <span>Mostrar esta observação para o cliente</span>
              </label>
              <div className="span-2 row-actions">
                <button type="submit" className="btn btn-dark" disabled={busy}>
                  {busy ? 'Salvando…' : 'Salvar alterações'}
                </button>
              </div>
            </form>
          </section>

          {o.order_requests.length > 0 && (
            <section className="ad-card">
              <h2>Solicitações do cliente</h2>
              <ul className="req-list">
                {o.order_requests.map((r) => (
                  <li key={r.id}>
                    <div className="req-top">
                      <strong>{r.kind}</strong>
                      <span className="status">{r.status}</span>
                    </div>
                    <p>{r.message}</p>
                    {r.response && <p className="review-reply">Resposta: {r.response}</p>}
                  </li>
                ))}
              </ul>
              <Link to="/admin/solicitacoes" className="text-link">
                Responder em Trocas e suporte
              </Link>
            </section>
          )}

          <section className="ad-card">
            <h2>Histórico</h2>
            <ol className="ad-timeline">
              {[...o.order_events].sort((x, y) => y.created_at.localeCompare(x.created_at)).map((e) => (
                <li key={e.id}>
                  <strong>{STATUS_LABEL[e.status] ?? e.status}</strong>
                  {e.note && <span>{e.note}</span>}
                  <time>
                    {dateTime(e.created_at)}
                    {!e.visible_to_customer && ' · interno'}
                  </time>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="ad-stack">
          <section className="ad-card">
            <h2>Cliente</h2>
            <p className="strong">{o.customer_name}</p>
            <p>{phoneFmt(o.customer_phone)}</p>
            {o.customer_email && <p>{o.customer_email}</p>}
            {o.customer_cpf && <p>CPF {o.customer_cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')}</p>}
            <p className="muted small">{o.user_id ? 'Cliente com conta' : 'Compra sem cadastro'}</p>
            <div className="ad-stack-sm">
              <a className="btn btn-dark btn-sm btn-block" href={wa(customerMessage(o.customer_name, o.number, STATUS_LABEL[o.status].toLowerCase()))} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={16} /> Enviar situação no WhatsApp
              </a>
              {o.tracking_code && (
                <a className="btn btn-ghost btn-sm btn-block" href={wa(customerMessage(o.customer_name, o.number, `enviado! Código de rastreio ${o.tracking_code}${o.tracking_url ? ` – ${o.tracking_url}` : ''}`))} target="_blank" rel="noopener noreferrer">
                  Enviar rastreio
                </a>
              )}
            </div>
          </section>
          <section className="ad-card">
            <h2>{o.delivery_method === 'retirada' ? 'Retirada na loja' : 'Entrega'}</h2>
            {a ? (
              <p>
                {a.street}, {a.number}
                {a.complement ? `, ${a.complement}` : ''}
                <br />
                {a.district} – {a.city}/{a.state}
                <br />
                CEP {String(a.cep).replace(/(\d{5})(\d{3})/, '$1-$2')}
              </p>
            ) : (
              <p className="muted">Cliente retira na loja.</p>
            )}
            {o.shipping_label && <p className="muted small">{o.shipping_label}</p>}
          </section>
          <section className="ad-card">
            <h2>Pagamento</h2>
            <p>
              {PAYMENT_LABEL[o.payment_method]}
              {o.payment_method === 'credito' && ` em ${o.installments}x`}
            </p>
            {o.change_for && <p className="muted small">Troco para {o.change_for}</p>}
            <p className={o.payment_status === 'pago' ? 'txt-ok strong' : 'muted'}>{o.payment_status === 'pago' ? 'Pago' : o.payment_status === 'estornado' ? 'Estornado' : 'Aguardando pagamento'}</p>
            {!isManager && <p className="muted small">Estornos são feitos por gerentes.</p>}
          </section>
          {(o.notes || o.cancel_reason) && (
            <section className="ad-card">
              <h2>Observações</h2>
              {o.notes && <p>{o.notes}</p>}
              {o.cancel_reason && <p className="txt-bad">Cancelamento: {o.cancel_reason}</p>}
            </section>
          )}
        </aside>
      </div>
    </>
  )
}
