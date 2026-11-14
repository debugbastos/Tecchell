import { useState } from 'react'
import { Link } from '../lib/router'
import { rpc } from '../lib/api'
import { PAYMENT_LABEL } from '../lib/whatsapp'
import { STATUS_LABEL } from '../pages/Orders'
import { deviceLabel } from '../data/devices'
import { BarChart, Loading, PageHead, Stat, brlf, isoDay, useLoad } from './kit'
import type { PaymentMethod } from '../lib/commerce'

interface Dash {
  orders: number
  orders_valid: number
  gross: number
  revenue: number
  avg_ticket: number
  pending: number
  completed: number
  cancelled: number
  by_status: Record<string, number>
  by_payment: Record<string, number>
  series: { day: string; orders: number; gross: number }[]
  top_products: { product_id: string; name: string; slug: string; qty: number; revenue: number }[]
  coupons: { code: string; uses: number; discount: number }[]
  customers_total: number
  customers_new: number
  low_stock: { id: string; product_id: string; name: string; slug: string; color: string | null; storage: string | null; device_id: string | null; stock: number; low_stock_threshold: number }[]
  out_of_stock_products: number
  stale_orders: number
  open_requests: number
  pending_reviews: number
  stock_alerts_ready: number
  newsletter: number
}

const PRESETS = [
  { id: 'hoje', label: 'Hoje', days: 0 },
  { id: '7', label: '7 dias', days: 6 },
  { id: '30', label: '30 dias', days: 29 },
  { id: '90', label: '90 dias', days: 89 },
]

export function Dashboard() {
  const today = new Date()
  const [range, setRange] = useState(() => ({ from: isoDay(new Date(Date.now() - 29 * 864e5)), to: isoDay(today), preset: '30' }))
  const res = useLoad(() => rpc<Dash>('admin_dashboard', { p_from: range.from, p_to: range.to }), [range.from, range.to])
  const d = res.data

  const pick = (p: (typeof PRESETS)[number]) => setRange({ from: isoDay(new Date(Date.now() - p.days * 864e5)), to: isoDay(today), preset: p.id })
  const variantText = (v: Dash['low_stock'][number]) => [v.color, v.storage, v.device_id && deviceLabel(v.device_id)].filter(Boolean).join(' / ')

  return (
    <>
      <PageHead title="Visão geral" text="Vendas, pedidos e pendências do período." />
      <div className="ad-toolbar">
        <div className="chip-row" role="group" aria-label="Período">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" className={`chip ${range.preset === p.id ? 'is-on' : ''}`} aria-pressed={range.preset === p.id} onClick={() => pick(p)}>
              {p.label}
            </button>
          ))}
          <button
            type="button"
            className={`chip ${range.preset === 'mes' ? 'is-on' : ''}`}
            onClick={() => setRange({ from: isoDay(new Date(today.getFullYear(), today.getMonth(), 1)), to: isoDay(today), preset: 'mes' })}
          >
            Este mês
          </button>
        </div>
        <div className="ad-dates">
          <label>
            De <input type="date" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value, preset: '' })} />
          </label>
          <label>
            até <input type="date" value={range.to} min={range.from} max={isoDay(today)} onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value, preset: '' })} />
          </label>
        </div>
      </div>

      <Loading state={res} />
      {d && (
        <>
          {(d.stale_orders > 0 || d.open_requests > 0 || d.pending_reviews > 0 || d.stock_alerts_ready > 0 || d.out_of_stock_products > 0) && (
            <ul className="ad-alerts">
              {d.stale_orders > 0 && (
                <li>
                  <Link to="/admin/pedidos?status=novo">{d.stale_orders} pedido(s) sem confirmação há muito tempo</Link>
                </li>
              )}
              {d.open_requests > 0 && (
                <li>
                  <Link to="/admin/solicitacoes">{d.open_requests} solicitação(ões) de clientes em aberto</Link>
                </li>
              )}
              {d.pending_reviews > 0 && (
                <li>
                  <Link to="/admin/avaliacoes">{d.pending_reviews} avaliação(ões) aguardando moderação</Link>
                </li>
              )}
              {d.stock_alerts_ready > 0 && (
                <li>
                  <Link to="/admin/espera">{d.stock_alerts_ready} cliente(s) para avisar que o produto voltou</Link>
                </li>
              )}
              {d.out_of_stock_products > 0 && (
                <li>
                  <Link to="/admin/estoque?filtro=esgotado">{d.out_of_stock_products} produto(s) ativo(s) sem estoque</Link>
                </li>
              )}
            </ul>
          )}

          <div className="ad-stats">
            <Stat icon="cash" label="Faturamento recebido" value={brlf(d.revenue)} hint="Pedidos marcados como pagos" tone="ok" />
            <Stat icon="chart" label="Vendas no período" value={brlf(d.gross)} hint={`${d.orders_valid} pedido(s) válidos`} />
            <Stat icon="receipt" label="Ticket médio" value={brlf(d.avg_ticket)} />
            <Stat icon="clock" label="Em andamento" value={d.pending} hint="Novos, confirmados, pagos e em separação" tone={d.pending ? 'warn' : undefined} />
            <Stat icon="check" label="Entregues" value={d.completed} />
            <Stat icon="close" label="Cancelados" value={d.cancelled} tone={d.cancelled ? 'bad' : undefined} />
            <Stat icon="users" label="Clientes cadastrados" value={d.customers_total} hint={`${d.customers_new} novo(s) no período`} />
            <Stat icon="mail" label="Inscritos na newsletter" value={d.newsletter} />
          </div>

          <section className="ad-card">
            <h2>Vendas por dia</h2>
            <BarChart data={d.series.map((s) => ({ label: s.day.slice(8, 10) + '/' + s.day.slice(5, 7), value: Number(s.gross), sub: s.orders }))} format={brlf} />
          </section>

          <div className="ad-grid-2">
            <section className="ad-card">
              <h2>Mais vendidos</h2>
              {d.top_products.length ? (
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th className="num">Qtd.</th>
                      <th className="num">Receita</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.top_products.map((p) => (
                      <tr key={p.product_id ?? p.name}>
                        <td>{p.product_id ? <Link to={`/admin/produtos/${p.product_id}`}>{p.name}</Link> : p.name}</td>
                        <td className="num">{p.qty}</td>
                        <td className="num">{brlf(p.revenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="ad-empty">Sem vendas no período.</p>
              )}
            </section>
            <section className="ad-card">
              <h2>Estoque baixo</h2>
              {d.low_stock.length ? (
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th className="num">Estoque</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.low_stock.slice(0, 10).map((v) => (
                      <tr key={v.id}>
                        <td>
                          <Link to={`/admin/produtos/${v.product_id}`}>{v.name}</Link>
                          {variantText(v) && <small className="block muted">{variantText(v)}</small>}
                        </td>
                        <td className={`num ${v.stock === 0 ? 'txt-bad' : 'txt-warn'}`}>{v.stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p className="ad-empty">Nenhuma variação abaixo do mínimo.</p>
              )}
              <Link to="/admin/estoque" className="text-link">
                Ajustar estoque
              </Link>
            </section>
          </div>

          <div className="ad-grid-2">
            <section className="ad-card">
              <h2>Pedidos por situação</h2>
              <ul className="ad-bars">
                {Object.entries(d.by_status).map(([k, v]) => (
                  <li key={k}>
                    <span>{STATUS_LABEL[k] ?? k}</span>
                    <span className="ad-bar">
                      <i style={{ width: `${(v / Math.max(1, d.orders)) * 100}%` }} />
                    </span>
                    <strong>{v}</strong>
                  </li>
                ))}
                {!Object.keys(d.by_status).length && <li className="ad-empty">Sem pedidos no período.</li>}
              </ul>
            </section>
            <section className="ad-card">
              <h2>Formas de pagamento e cupons</h2>
              <ul className="ad-bars">
                {Object.entries(d.by_payment).map(([k, v]) => (
                  <li key={k}>
                    <span>{PAYMENT_LABEL[k as PaymentMethod] ?? k}</span>
                    <span className="ad-bar">
                      <i style={{ width: `${(v / Math.max(1, d.orders_valid)) * 100}%` }} />
                    </span>
                    <strong>{v}</strong>
                  </li>
                ))}
              </ul>
              {d.coupons.length > 0 && (
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Cupom</th>
                      <th className="num">Usos</th>
                      <th className="num">Desconto dado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.coupons.map((c) => (
                      <tr key={c.code}>
                        <td>{c.code}</td>
                        <td className="num">{c.uses}</td>
                        <td className="num">{brlf(c.discount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="muted small">Taxa de conversão precisa de dados de visitas: conecte o Google Analytics em Configurações para acompanhar.</p>
            </section>
          </div>
        </>
      )}
    </>
  )
}
