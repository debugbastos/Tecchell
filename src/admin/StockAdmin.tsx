import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from '../lib/router'
import { db, eq, errorMessage, rpc } from '../lib/api'
import { useToast } from '../context/StoreContext'
import { deviceLabel } from '../data/devices'
import { Icon } from '../components/ui/Icon'
import { AdModal, Empty, F, Loading, PageHead, dateTime, downloadCsv, useDebounced, useLoad } from './kit'

interface VRow {
  id: string
  color: string | null
  storage: string | null
  device_id: string | null
  stock: number
  low_stock_threshold: number
  sku: string | null
  products: { id: string; name: string; slug: string; active: boolean; images: string[] }
}
interface Move {
  id: number
  delta: number
  balance: number | null
  reason: string
  note: string | null
  created_at: string
  order_id: string | null
  variant_id: string | null
  products: { name: string } | null
  product_variants: { color: string | null; storage: string | null; device_id: string | null } | null
}

const REASON: Record<string, string> = { entrada: 'Entrada', saida: 'Saída', venda: 'Venda', cancelamento: 'Cancelamento', ajuste: 'Ajuste', devolucao: 'Devolução' }
const vText = (v: { color: string | null; storage: string | null; device_id: string | null }) =>
  [v.color, v.storage, v.device_id && deviceLabel(v.device_id)].filter(Boolean).join(' / ') || 'Única'

export function StockAdmin() {
  const [params] = useSearchParams()
  const { notify } = useToast()
  const [tab, setTab] = useState<'saldo' | 'historico'>('saldo')
  const [filter, setFilter] = useState<'todos' | 'baixo' | 'esgotado'>((params.get('filtro') as 'esgotado') || 'todos')
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const [adj, setAdj] = useState<VRow | null>(null)
  const [form, setForm] = useState({ kind: 'entrada', qty: '', note: '', threshold: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const list = useLoad(
    () =>
      db
        .select<VRow>(
          'product_variants',
          `select=id,color,storage,device_id,stock,low_stock_threshold,sku,products!inner(id,name,slug,active,images)&order=stock.asc${
            dq.trim() ? `&products.name=ilike.${encodeURIComponent(`*${dq.trim().replace(/[*,()]/g, ' ')}*`)}` : ''
          }${filter === 'esgotado' ? '&stock=eq.0' : ''}`,
        )
        .then((r) => r.rows),
    [dq, filter],
  )
  const moves = useLoad(
    () =>
      tab === 'historico'
        ? db
            .select<Move>('stock_movements', 'select=id,delta,balance,reason,note,created_at,order_id,variant_id,products(name),product_variants(color,storage,device_id)&order=created_at.desc&limit=200')
            .then((r) => r.rows)
        : Promise.resolve([] as Move[]),
    [tab],
  )

  const rows = (list.data ?? []).filter((v) => (filter === 'baixo' ? v.stock <= v.low_stock_threshold : true))

  const open = (v: VRow) => {
    setAdj(v)
    setErr('')
    setForm({ kind: 'entrada', qty: '', note: '', threshold: String(v.low_stock_threshold) })
  }

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!adj) return
    const qty = parseInt(form.qty, 10)
    const th = parseInt(form.threshold, 10)
    setBusy(true)
    setErr('')
    try {
      if (qty) {
        const delta = form.kind === 'saida' ? -qty : form.kind === 'ajuste' ? qty - adj.stock : qty
        if (delta !== 0) await rpc('admin_adjust_stock', { p_variant: adj.id, p_delta: delta, p_reason: form.kind, p_note: form.note })
      }
      if (!isNaN(th) && th !== adj.low_stock_threshold) await db.update('product_variants', eq('id', adj.id), { low_stock_threshold: Math.max(0, th) })
      notify({ title: 'Estoque atualizado', description: `${adj.products.name} – ${vText(adj)}` })
      setAdj(null)
      list.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHead
        title="Estoque"
        text="Saldo por variação. Toda entrada, saída, venda e cancelamento fica registrada."
        actions={
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              downloadCsv(
                'estoque',
                rows.map((v) => ({ produto: v.products.name, variacao: vText(v), sku: v.sku ?? '', estoque: v.stock, minimo: v.low_stock_threshold, ativo: v.products.active ? 'sim' : 'não' })),
              )
            }
          >
            <Icon name="download" size={16} /> Exportar CSV
          </button>
        }
      />
      <div className="ad-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'saldo'} className={tab === 'saldo' ? 'is-on' : ''} onClick={() => setTab('saldo')}>
          Saldo
        </button>
        <button type="button" role="tab" aria-selected={tab === 'historico'} className={tab === 'historico' ? 'is-on' : ''} onClick={() => setTab('historico')}>
          Movimentações
        </button>
      </div>

      {tab === 'saldo' ? (
        <>
          <div className="ad-toolbar">
            <input className="ad-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar produto" aria-label="Buscar produto" />
            <div className="chip-row">
              {(['todos', 'baixo', 'esgotado'] as const).map((s) => (
                <button key={s} type="button" className={`chip ${filter === s ? 'is-on' : ''}`} aria-pressed={filter === s} onClick={() => setFilter(s)}>
                  {s === 'todos' ? 'Todos' : s === 'baixo' ? 'Abaixo do mínimo' : 'Esgotados'}
                </button>
              ))}
            </div>
          </div>
          <Loading state={list} />
          {list.data &&
            (rows.length ? (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th />
                      <th>Produto</th>
                      <th>Variação</th>
                      <th className="num">Mínimo</th>
                      <th className="num">Estoque</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((v) => (
                      <tr key={v.id} className={v.products.active ? '' : 'is-muted'}>
                        <td className="ad-thumb">{v.products.images[0] && <img src={v.products.images[0]} alt="" width={40} height={40} loading="lazy" />}</td>
                        <td>
                          <Link to={`/admin/produtos/${v.products.id}`}>{v.products.name}</Link>
                        </td>
                        <td>{vText(v)}</td>
                        <td className="num muted">{v.low_stock_threshold}</td>
                        <td className={`num strong ${v.stock === 0 ? 'txt-bad' : v.stock <= v.low_stock_threshold ? 'txt-warn' : ''}`}>{v.stock}</td>
                        <td className="num">
                          <button type="button" className="btn btn-ghost btn-sm" onClick={() => open(v)}>
                            Ajustar
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="Nada para mostrar com esse filtro." />
            ))}
        </>
      ) : (
        <>
          <Loading state={moves} />
          {moves.data &&
            (moves.data.length ? (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Quando</th>
                      <th>Produto</th>
                      <th>Motivo</th>
                      <th className="num">Qtd.</th>
                      <th className="num">Saldo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moves.data.map((m) => (
                      <tr key={m.id}>
                        <td className="muted">{dateTime(m.created_at)}</td>
                        <td>
                          {m.products?.name ?? 'Produto removido'}
                          {m.product_variants && <small className="block muted">{vText(m.product_variants)}</small>}
                        </td>
                        <td>
                          {REASON[m.reason] ?? m.reason}
                          {m.note && <small className="block muted">{m.note}</small>}
                        </td>
                        <td className={`num strong ${m.delta < 0 ? 'txt-bad' : 'txt-ok'}`}>{m.delta > 0 ? `+${m.delta}` : m.delta}</td>
                        <td className="num">{m.balance ?? '–'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="Nenhuma movimentação registrada." />
            ))}
        </>
      )}

      <AdModal open={!!adj} title="Ajustar estoque" onClose={() => setAdj(null)}>
        {adj && (
          <form className="ad-stack" onSubmit={save}>
            <p>
              <strong>{adj.products.name}</strong>
              <br />
              {vText(adj)} – saldo atual <strong>{adj.stock}</strong>
            </p>
            <div className="chip-row" role="radiogroup" aria-label="Tipo de movimentação">
              {(
                [
                  ['entrada', 'Entrada (chegou mercadoria)'],
                  ['saida', 'Saída (perda, uso, venda no balcão)'],
                  ['devolucao', 'Devolução de cliente'],
                  ['ajuste', 'Contagem (definir saldo)'],
                ] as const
              ).map(([k, l]) => (
                <button key={k} type="button" role="radio" aria-checked={form.kind === k} className={`chip ${form.kind === k ? 'is-on' : ''}`} onClick={() => setForm({ ...form, kind: k })}>
                  {l}
                </button>
              ))}
            </div>
            <F label={form.kind === 'ajuste' ? 'Saldo contado' : 'Quantidade'}>
              <input data-autofocus value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value.replace(/\D/g, '') })} inputMode="numeric" />
            </F>
            <F label="Observação (opcional)">
              <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Nota fiscal, fornecedor, motivo…" />
            </F>
            <F label="Avisar quando ficar com até" hint="Unidades. Aparece em Estoque baixo na visão geral.">
              <input value={form.threshold} onChange={(e) => setForm({ ...form, threshold: e.target.value.replace(/\D/g, '') })} inputMode="numeric" />
            </F>
            {err && (
              <p className="form-error" role="alert">
                <Icon name="alert" size={18} />
                {err}
              </p>
            )}
            <div className="row-actions">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar'}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setAdj(null)}>
                Cancelar
              </button>
            </div>
          </form>
        )}
      </AdModal>
    </>
  )
}
