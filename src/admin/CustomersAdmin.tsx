import { useState } from 'react'
import { Link } from '../lib/router'
import { db, eq, rpc } from '../lib/api'
import { waLink } from '../lib/whatsapp'
import { StatusPill } from '../pages/Orders'
import { Icon } from '../components/ui/Icon'
import { AdModal, Empty, Loading, PageHead, Stat, brlf, dateOnly, dateTime, downloadCsv, phoneFmt, useDebounced, useLoad } from './kit'

interface Customer {
  key: string
  user_id: string | null
  name: string | null
  email: string | null
  phone: string | null
  orders: number
  spent: number
  last_order: string | null
  registered_at: string | null
  marketing_opt_in: boolean
  registered: boolean
}

export function CustomersAdmin() {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState<'todos' | 'conta' | 'sem-conta' | 'ofertas'>('todos')
  const [sel, setSel] = useState<Customer | null>(null)
  const dq = useDebounced(q)
  const res = useLoad(() => rpc<Customer[] | null>('admin_customers', { p_search: dq }).then((r) => r ?? []), [dq])
  const rows = (res.data ?? []).filter((c) => (kind === 'conta' ? c.registered : kind === 'sem-conta' ? !c.registered : kind === 'ofertas' ? c.marketing_opt_in : true))
  const orders = useLoad(
    () =>
      sel
        ? db
            .select<{ id: string; number: string; status: string; total: number; created_at: string }>(
              'orders',
              `select=id,number,status,total,created_at&order=created_at.desc&${sel.user_id ? eq('user_id', sel.user_id) : eq('customer_phone', sel.phone ?? '')}`,
            )
            .then((r) => r.rows)
        : Promise.resolve([]),
    [sel?.key],
  )

  return (
    <>
      <PageHead
        title="Clientes"
        text="Quem tem conta e quem comprou sem cadastro (agrupado pelo WhatsApp)."
        actions={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              downloadCsv(
                'clientes',
                rows.map((c) => ({
                  nome: c.name,
                  email: c.email,
                  whatsapp: phoneFmt(c.phone),
                  conta: c.registered ? 'sim' : 'não',
                  aceita_ofertas: c.marketing_opt_in ? 'sim' : 'não',
                  pedidos: c.orders,
                  total_gasto: Number(c.spent).toFixed(2).replace('.', ','),
                  ultimo_pedido: dateOnly(c.last_order),
                  cadastro: dateOnly(c.registered_at),
                })),
              )
            }
          >
            <Icon name="download" size={16} /> Exportar CSV
          </button>
        }
      />
      <div className="ad-toolbar">
        <input className="ad-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nome, e-mail ou telefone" aria-label="Buscar clientes" />
        <div className="chip-row">
          {(['todos', 'conta', 'sem-conta', 'ofertas'] as const).map((k) => (
            <button key={k} type="button" className={`chip ${kind === k ? 'is-on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'todos' ? 'Todos' : k === 'conta' ? 'Com conta' : k === 'sem-conta' ? 'Sem cadastro' : 'Aceitam ofertas'}
            </button>
          ))}
        </div>
      </div>
      <Loading state={res} />
      {res.data &&
        (rows.length ? (
          <div className="ad-table-wrap">
            <table className="ad-table ad-table-click">
              <thead>
                <tr>
                  <th>Cliente</th>
                  <th>Contato</th>
                  <th className="num">Pedidos</th>
                  <th className="num">Total gasto</th>
                  <th>Último pedido</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.key} onClick={() => setSel(c)}>
                    <td>
                      <button type="button" className="link-plain strong" onClick={() => setSel(c)}>
                        {c.name || 'Sem nome'}
                      </button>
                      <small className="block muted">{c.registered ? `Conta desde ${dateOnly(c.registered_at)}` : 'Sem cadastro'}</small>
                    </td>
                    <td>
                      {phoneFmt(c.phone)}
                      {c.email && <small className="block muted">{c.email}</small>}
                    </td>
                    <td className="num">{c.orders}</td>
                    <td className="num">{brlf(c.spent)}</td>
                    <td>{dateOnly(c.last_order)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="Nenhum cliente encontrado." />
        ))}

      <AdModal open={!!sel} title={sel?.name || 'Cliente'} onClose={() => setSel(null)} wide>
        {sel && (
          <div className="ad-stack">
            <div className="ad-stats ad-stats-3">
              <Stat label="Pedidos válidos" value={sel.orders} />
              <Stat label="Total gasto" value={brlf(sel.spent)} />
              <Stat label="Ticket médio" value={brlf(sel.orders ? Number(sel.spent) / sel.orders : 0)} />
            </div>
            <p>
              {phoneFmt(sel.phone)}
              {sel.email && <> · {sel.email}</>}
              <br />
              <span className="muted small">
                {sel.registered ? 'Tem conta' : 'Comprou sem cadastro'} · {sel.marketing_opt_in ? 'aceita receber ofertas' : 'não autorizou ofertas'}
              </span>
            </p>
            {sel.phone && (
              <a className="btn btn-dark btn-sm" href={waLink(`Olá, ${(sel.name ?? '').split(' ')[0]}! Aqui é da Techcell.`, `55${sel.phone}`)} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={16} /> Conversar no WhatsApp
              </a>
            )}
            <h3 className="ad-h3">Pedidos</h3>
            <Loading state={orders} />
            {orders.data &&
              (orders.data.length ? (
                <table className="ad-table">
                  <tbody>
                    {orders.data.map((o) => (
                      <tr key={o.id}>
                        <td>
                          <Link to={`/admin/pedidos/${o.number}`}>{o.number}</Link>
                          <small className="block muted">{dateTime(o.created_at)}</small>
                        </td>
                        <td>
                          <StatusPill status={o.status} />
                        </td>
                        <td className="num">{brlf(o.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <Empty text="Sem pedidos." />
              ))}
          </div>
        )}
      </AdModal>
    </>
  )
}
