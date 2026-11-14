import { useState, type FormEvent } from 'react'
import { Link } from '../lib/router'
import { db, eq, errorMessage, rpc, storage } from '../lib/api'
import { useToast } from '../context/StoreContext'
import { useAuth } from '../context/AuthContext'
import { deviceLabel } from '../data/devices'
import { waLink } from '../lib/whatsapp'
import { Icon } from '../components/ui/Icon'
import { AdModal, Empty, F, Loading, PageHead, brlf, dateOnly, dateTime, downloadCsv, phoneFmt, slugify, useConfirm, useLoad } from './kit'

/* ---------- campo de imagem única ---------- */
function ImageField({ value, onChange, label, hint }: { value: string; onChange: (v: string) => void; label: string; hint?: string }) {
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)
  return (
    <div className="field span-2">
      <span className="field-label">{label}</span>
      <div className="ad-imgfield">
        {value ? <img src={value} alt="" width={120} height={68} /> : <span className="ad-imgfield-empty">Sem imagem</span>}
        <div className="ad-stack-sm">
          <label className="btn btn-ghost btn-sm">
            <Icon name="upload" size={16} /> {busy ? 'Enviando…' : 'Enviar imagem'}
            <input
              type="file"
              hidden
              accept="image/jpeg,image/png,image/webp,image/avif"
              onChange={async (e) => {
                const f = e.target.files?.[0]
                if (!f) return
                setBusy(true)
                try {
                  onChange(await storage.upload('site', f))
                } catch (err) {
                  notify({ title: 'Falha ao enviar', description: errorMessage(err), tone: 'error' })
                } finally {
                  setBusy(false)
                }
              }}
            />
          </label>
          <input value={value} onChange={(e) => onChange(e.target.value)} placeholder="ou cole o endereço da imagem" aria-label={`${label}: endereço`} />
        </div>
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  )
}

const toLocal = (v: string | null) => (v ? new Date(new Date(v).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '')
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null)

/* ===================================================================
   CUPONS
   =================================================================== */
interface Coupon {
  code: string
  description: string | null
  kind: 'percent' | 'fixed'
  value: number
  min_subtotal: number
  starts_at: string | null
  ends_at: string | null
  usage_limit: number | null
  used_count: number
  category_slug: string | null
  product_id: string | null
  active: boolean
}
const EMPTY_COUPON: Coupon = { code: '', description: '', kind: 'percent', value: 10, min_subtotal: 0, starts_at: null, ends_at: null, usage_limit: null, used_count: 0, category_slug: null, product_id: null, active: true }

export function CouponsAdmin() {
  const { notify } = useToast()
  const { confirm, node } = useConfirm()
  const res = useLoad(() => db.select<Coupon>('coupons', 'select=*&order=created_at.desc').then((r) => r.rows))
  const cats = useLoad(() => db.select<{ slug: string; name: string }>('categories', 'select=slug,name&order=position').then((r) => r.rows))
  const prods = useLoad(() => db.select<{ id: string; name: string }>('products', 'select=id,name&order=name').then((r) => r.rows))
  const [edit, setEdit] = useState<(Coupon & { isNew?: boolean }) | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!edit) return
    if (!/^[A-Z0-9_-]{3,30}$/.test(edit.code)) return setErr('Código: 3 a 30 letras maiúsculas, números, hífen ou _.')
    if (!(edit.value > 0)) return setErr('Informe o valor do desconto.')
    if (edit.kind === 'percent' && edit.value > 90) return setErr('Desconto percentual de no máximo 90%.')
    setBusy(true)
    setErr('')
    const { isNew, used_count, ...row } = edit
    void used_count
    try {
      if (isNew) await db.insert('coupons', row)
      else await db.update('coupons', eq('code', edit.code), row)
      notify({ title: 'Cupom salvo', description: edit.code })
      setEdit(null)
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }

  const status = (c: Coupon) => {
    const now = Date.now()
    if (!c.active) return ['Inativo', 'status-cancelado']
    if (c.ends_at && new Date(c.ends_at).getTime() < now) return ['Encerrado', 'status-cancelado']
    if (c.starts_at && new Date(c.starts_at).getTime() > now) return ['Agendado', 'status-novo']
    if (c.usage_limit && c.used_count >= c.usage_limit) return ['Esgotado', 'status-cancelado']
    return ['Valendo', 'status-entregue']
  }

  return (
    <>
      {node}
      <PageHead
        title="Cupons"
        text="O desconto é calculado e conferido pelo sistema no carrinho e ao registrar o pedido."
        actions={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => { setErr(''); setEdit({ ...EMPTY_COUPON, isNew: true }) }}>
            <Icon name="plus" size={16} /> Novo cupom
          </button>
        }
      />
      <Loading state={res} />
      {res.data &&
        (res.data.length ? (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Desconto</th>
                  <th>Regras</th>
                  <th className="num">Usos</th>
                  <th>Situação</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {res.data.map((c) => {
                  const [label, cls] = status(c)
                  return (
                    <tr key={c.code}>
                      <td>
                        <strong>{c.code}</strong>
                        {c.description && <small className="block muted">{c.description}</small>}
                      </td>
                      <td>{c.kind === 'percent' ? `${Number(c.value)}%` : brlf(c.value)}</td>
                      <td className="small">
                        {Number(c.min_subtotal) > 0 && <span className="block">Mínimo {brlf(c.min_subtotal)}</span>}
                        {c.category_slug && <span className="block">Só em {c.category_slug}</span>}
                        {c.product_id && <span className="block">Só em 1 produto</span>}
                        {(c.starts_at || c.ends_at) && (
                          <span className="block muted">
                            {dateOnly(c.starts_at)} a {dateOnly(c.ends_at)}
                          </span>
                        )}
                      </td>
                      <td className="num">
                        {c.used_count}
                        {c.usage_limit ? ` / ${c.usage_limit}` : ''}
                      </td>
                      <td>
                        <span className={`status ${cls}`}>{label}</span>
                      </td>
                      <td className="num">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setErr(''); setEdit({ ...c }) }}>
                          Editar
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty text="Nenhum cupom criado." />
        ))}

      <AdModal open={!!edit} title={edit?.isNew ? 'Novo cupom' : `Cupom ${edit?.code}`} onClose={() => setEdit(null)} wide>
        {edit && (
          <form className="form-grid" onSubmit={save} noValidate>
            <F label="Código">
              <input value={edit.code} disabled={!edit.isNew} onChange={(e) => setEdit({ ...edit, code: e.target.value.toUpperCase().replace(/\s/g, '') })} data-autofocus />
            </F>
            <F label="Descrição (aparece para o cliente)">
              <input value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} placeholder="10% na primeira compra" />
            </F>
            <F label="Tipo">
              <div className="select-wrap">
                <select value={edit.kind} onChange={(e) => setEdit({ ...edit, kind: e.target.value as Coupon['kind'] })}>
                  <option value="percent">Porcentagem</option>
                  <option value="fixed">Valor fixo (R$)</option>
                </select>
                <Icon name="chevronDown" size={16} />
              </div>
            </F>
            <F label={edit.kind === 'percent' ? 'Desconto (%)' : 'Desconto (R$)'}>
              <input value={edit.value} onChange={(e) => setEdit({ ...edit, value: Number(e.target.value.replace(',', '.')) || 0 })} inputMode="decimal" />
            </F>
            <F label="Compra mínima (R$)">
              <input value={edit.min_subtotal} onChange={(e) => setEdit({ ...edit, min_subtotal: Number(e.target.value.replace(',', '.')) || 0 })} inputMode="decimal" />
            </F>
            <F label="Limite de usos" hint="Vazio = sem limite">
              <input value={edit.usage_limit ?? ''} onChange={(e) => setEdit({ ...edit, usage_limit: e.target.value ? parseInt(e.target.value.replace(/\D/g, ''), 10) || null : null })} inputMode="numeric" />
            </F>
            <F label="Começa em">
              <input type="datetime-local" value={toLocal(edit.starts_at)} onChange={(e) => setEdit({ ...edit, starts_at: fromLocal(e.target.value) })} />
            </F>
            <F label="Termina em">
              <input type="datetime-local" value={toLocal(edit.ends_at)} onChange={(e) => setEdit({ ...edit, ends_at: fromLocal(e.target.value) })} />
            </F>
            <F label="Só para a categoria">
              <div className="select-wrap">
                <select value={edit.category_slug ?? ''} onChange={(e) => setEdit({ ...edit, category_slug: e.target.value || null })}>
                  <option value="">Qualquer categoria</option>
                  {(cats.data ?? []).map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name}
                    </option>
                  ))}
                </select>
                <Icon name="chevronDown" size={16} />
              </div>
            </F>
            <F label="Só para o produto">
              <div className="select-wrap">
                <select value={edit.product_id ?? ''} onChange={(e) => setEdit({ ...edit, product_id: e.target.value || null })}>
                  <option value="">Qualquer produto</option>
                  {(prods.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <Icon name="chevronDown" size={16} />
              </div>
            </F>
            <label className="check span-2">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              <span>Cupom ativo</span>
            </label>
            {err && (
              <p className="form-error span-2" role="alert">
                <Icon name="alert" size={18} />
                {err}
              </p>
            )}
            <div className="row-actions span-2">
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy ? 'Salvando…' : 'Salvar cupom'}
              </button>
              {!edit.isNew && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() =>
                    confirm(
                      `Excluir o cupom ${edit.code}? Pedidos que já usaram continuam registrados.`,
                      async () => {
                        try {
                          await db.remove('coupons', eq('code', edit.code))
                          setEdit(null)
                          res.reload()
                        } catch (e2) {
                          notify({ title: 'Não foi possível excluir', description: errorMessage(e2), tone: 'error' })
                        }
                      },
                      true,
                    )
                  }
                >
                  Excluir
                </button>
              )}
            </div>
          </form>
        )}
      </AdModal>
    </>
  )
}

/* ===================================================================
   PÁGINA INICIAL: banners, ideias, categorias e aparelhos
   =================================================================== */
interface Banner {
  id?: string
  placement: 'hero' | 'promo'
  eyebrow: string | null
  title: string
  subtitle: string | null
  cta_label: string | null
  cta_link: string | null
  secondary_label: string | null
  secondary_link: string | null
  image: string
  image_mobile: string | null
  badge: string | null
  position: number
  active: boolean
  starts_at: string | null
  ends_at: string | null
}
interface Insp {
  id?: string
  title: string
  subtitle: string | null
  image: string
  link: string
  position: number
  active: boolean
}
interface Cat {
  slug: string
  name: string
  description: string | null
  image: string | null
  icon: string | null
  position: number
  in_menu: boolean
  active: boolean
  isNew?: boolean
}
interface Dev {
  id: string
  brand: string
  name: string
  port: 'usb-c' | 'lightning'
  magsafe: boolean
  position: number
  active: boolean
  isNew?: boolean
}

export function ContentAdmin({ onSaved }: { onSaved: () => void }) {
  const [tab, setTab] = useState<'banners' | 'ideias' | 'categorias' | 'aparelhos'>('banners')
  return (
    <>
      <PageHead title="Página inicial" text="Banners, ideias, categorias e aparelhos que aparecem na loja. Salvou, já aparece para os clientes." />
      <div className="ad-tabs" role="tablist">
        {(
          [
            ['banners', 'Banners'],
            ['ideias', 'Ideias e inspirações'],
            ['categorias', 'Categorias'],
            ['aparelhos', 'Aparelhos'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>
      {tab === 'banners' && <BannersTab onSaved={onSaved} />}
      {tab === 'ideias' && <InspTab onSaved={onSaved} />}
      {tab === 'categorias' && <CatsTab onSaved={onSaved} />}
      {tab === 'aparelhos' && <DevicesTab onSaved={onSaved} />}
    </>
  )
}

function useCrud<T>(table: string, key: keyof T & string, onSaved: () => void) {
  const { notify } = useToast()
  const save = async (row: T, isNew: boolean) => {
    const clean = { ...row } as Record<string, unknown>
    delete clean.isNew
    if (isNew && !clean[key]) delete clean[key]
    if (isNew) await db.insert(table, clean)
    else await db.update(table, eq(key, String(row[key])), clean)
    notify({ title: 'Salvo' })
    onSaved()
  }
  const remove = async (row: T) => {
    try {
      await db.remove(table, eq(key, String(row[key])))
      notify({ title: 'Excluído' })
      onSaved()
      return true
    } catch (e) {
      notify({ title: 'Não foi possível excluir', description: errorMessage(e), tone: 'error' })
      return false
    }
  }
  return { save, remove }
}

function BannersTab({ onSaved }: { onSaved: () => void }) {
  const res = useLoad(() => db.select<Banner>('banners', 'select=*&order=placement,position').then((r) => r.rows))
  const crud = useCrud<Banner>('banners', 'id', onSaved)
  const { confirm, node } = useConfirm()
  const [edit, setEdit] = useState<Banner | null>(null)
  const [err, setErr] = useState('')
  const blank: Banner = { placement: 'hero', eyebrow: '', title: '', subtitle: '', cta_label: 'Ver produtos', cta_link: '/loja', secondary_label: '', secondary_link: '', image: '', image_mobile: '', badge: '', position: (res.data?.length ?? 0) + 1, active: true, starts_at: null, ends_at: null }
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!edit) return
    if (!edit.title.trim() || !edit.image.trim()) return setErr('Título e imagem são obrigatórios.')
    try {
      await crud.save(edit, !edit.id)
      setEdit(null)
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    }
  }
  return (
    <>
      {node}
      <div className="ad-toolbar">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setErr(''); setEdit(blank) }}>
          <Icon name="plus" size={16} /> Novo banner
        </button>
        <p className="muted small">Banners “topo” formam o carrossel principal. “Promoção” aparece entre as vitrines.</p>
      </div>
      <Loading state={res} />
      {res.data && (
        <ul className="ad-cards">
          {res.data.map((b) => (
            <li key={b.id} className={b.active ? '' : 'is-muted'}>
              <img src={b.image} alt="" width={240} height={135} loading="lazy" />
              <div>
                <small className="muted">
                  {b.placement === 'hero' ? 'Topo' : 'Promoção'} · posição {b.position} {!b.active && '· inativo'}
                  {b.ends_at && ` · até ${dateOnly(b.ends_at)}`}
                </small>
                <strong>{b.title}</strong>
                <div className="row-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setErr(''); setEdit({ ...b }) }}>
                    Editar
                  </button>
                  <button type="button" className="link-btn" onClick={() => confirm(`Excluir o banner "${b.title}"?`, async () => (await crud.remove(b)) && res.reload(), true)}>
                    Excluir
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <AdModal open={!!edit} title={edit?.id ? 'Editar banner' : 'Novo banner'} onClose={() => setEdit(null)} wide>
        {edit && (
          <form className="form-grid" onSubmit={submit} noValidate>
            <F label="Lugar">
              <div className="select-wrap">
                <select value={edit.placement} onChange={(e) => setEdit({ ...edit, placement: e.target.value as Banner['placement'] })}>
                  <option value="hero">Topo (carrossel)</option>
                  <option value="promo">Promoção (entre vitrines)</option>
                </select>
                <Icon name="chevronDown" size={16} />
              </div>
            </F>
            <F label="Posição">
              <input value={edit.position} onChange={(e) => setEdit({ ...edit, position: parseInt(e.target.value, 10) || 0 })} inputMode="numeric" />
            </F>
            <F label="Chamada pequena">
              <input value={edit.eyebrow ?? ''} onChange={(e) => setEdit({ ...edit, eyebrow: e.target.value })} placeholder="Linha magnética" />
            </F>
            <F label="Selo (opcional)">
              <input value={edit.badge ?? ''} onChange={(e) => setEdit({ ...edit, badge: e.target.value })} placeholder="Novidades" />
            </F>
            <F label="Título" span>
              <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} data-autofocus />
            </F>
            <F label="Texto" span>
              <textarea rows={2} value={edit.subtitle ?? ''} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} />
            </F>
            <F label="Botão principal">
              <input value={edit.cta_label ?? ''} onChange={(e) => setEdit({ ...edit, cta_label: e.target.value })} />
            </F>
            <F label="Link do botão" hint="Ex.: /categoria/capinhas ou /produto/…">
              <input value={edit.cta_link ?? ''} onChange={(e) => setEdit({ ...edit, cta_link: e.target.value })} />
            </F>
            <F label="Botão secundário (opcional)">
              <input value={edit.secondary_label ?? ''} onChange={(e) => setEdit({ ...edit, secondary_label: e.target.value })} />
            </F>
            <F label="Link do secundário">
              <input value={edit.secondary_link ?? ''} onChange={(e) => setEdit({ ...edit, secondary_link: e.target.value })} />
            </F>
            <ImageField label="Imagem (computador)" value={edit.image} onChange={(v) => setEdit({ ...edit, image: v })} hint="Horizontal, mínimo 1600×700." />
            <ImageField label="Imagem para celular (opcional)" value={edit.image_mobile ?? ''} onChange={(v) => setEdit({ ...edit, image_mobile: v })} hint="Quadrada ou vertical. Sem ela, usamos a do computador." />
            <F label="Mostrar a partir de">
              <input type="datetime-local" value={toLocal(edit.starts_at)} onChange={(e) => setEdit({ ...edit, starts_at: fromLocal(e.target.value) })} />
            </F>
            <F label="Tirar do ar em">
              <input type="datetime-local" value={toLocal(edit.ends_at)} onChange={(e) => setEdit({ ...edit, ends_at: fromLocal(e.target.value) })} />
            </F>
            <label className="check span-2">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              <span>Ativo</span>
            </label>
            {err && <p className="form-error span-2">{err}</p>}
            <div className="row-actions span-2">
              <button type="submit" className="btn btn-primary">
                Salvar banner
              </button>
            </div>
          </form>
        )}
      </AdModal>
    </>
  )
}

function InspTab({ onSaved }: { onSaved: () => void }) {
  const res = useLoad(() => db.select<Insp>('inspirations', 'select=*&order=position').then((r) => r.rows))
  const crud = useCrud<Insp>('inspirations', 'id', onSaved)
  const { confirm, node } = useConfirm()
  const [edit, setEdit] = useState<Insp | null>(null)
  const [err, setErr] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!edit) return
    if (!edit.title.trim() || !edit.image || !edit.link) return setErr('Título, imagem e link são obrigatórios.')
    try {
      await crud.save(edit, !edit.id)
      setEdit(null)
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    }
  }
  return (
    <>
      {node}
      <div className="ad-toolbar">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setErr(''); setEdit({ title: '', subtitle: '', image: '', link: '/loja', position: (res.data?.length ?? 0) + 1, active: true }) }}>
          <Icon name="plus" size={16} /> Nova ideia
        </button>
        <p className="muted small">Cartões “Ideias para você” da página inicial. O link pode ser uma categoria ou uma busca, como /loja?q=suporte.</p>
      </div>
      <Loading state={res} />
      {res.data && (
        <ul className="ad-cards">
          {res.data.map((b) => (
            <li key={b.id} className={b.active ? '' : 'is-muted'}>
              <img src={b.image} alt="" width={240} height={135} loading="lazy" />
              <div>
                <small className="muted">
                  posição {b.position} · {b.link}
                </small>
                <strong>{b.title}</strong>
                <div className="row-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setErr(''); setEdit({ ...b }) }}>
                    Editar
                  </button>
                  <button type="button" className="link-btn" onClick={() => confirm(`Excluir "${b.title}"?`, async () => (await crud.remove(b)) && res.reload(), true)}>
                    Excluir
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <AdModal open={!!edit} title={edit?.id ? 'Editar ideia' : 'Nova ideia'} onClose={() => setEdit(null)} wide>
        {edit && (
          <form className="form-grid" onSubmit={submit} noValidate>
            <F label="Título">
              <input value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} data-autofocus />
            </F>
            <F label="Posição">
              <input value={edit.position} onChange={(e) => setEdit({ ...edit, position: parseInt(e.target.value, 10) || 0 })} inputMode="numeric" />
            </F>
            <F label="Texto curto" span>
              <input value={edit.subtitle ?? ''} onChange={(e) => setEdit({ ...edit, subtitle: e.target.value })} />
            </F>
            <F label="Link" span>
              <input value={edit.link} onChange={(e) => setEdit({ ...edit, link: e.target.value })} />
            </F>
            <ImageField label="Imagem" value={edit.image} onChange={(v) => setEdit({ ...edit, image: v })} />
            <label className="check span-2">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              <span>Ativo</span>
            </label>
            {err && <p className="form-error span-2">{err}</p>}
            <div className="row-actions span-2">
              <button type="submit" className="btn btn-primary">
                Salvar
              </button>
            </div>
          </form>
        )}
      </AdModal>
    </>
  )
}

function CatsTab({ onSaved }: { onSaved: () => void }) {
  const res = useLoad(() => db.select<Cat>('categories', 'select=*&order=position').then((r) => r.rows))
  const crud = useCrud<Cat>('categories', 'slug', onSaved)
  const { confirm, node } = useConfirm()
  const [edit, setEdit] = useState<Cat | null>(null)
  const [err, setErr] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!edit) return
    if (!edit.name.trim() || !/^[a-z0-9-]+$/.test(edit.slug)) return setErr('Informe o nome e um endereço válido.')
    try {
      await crud.save(edit, !!edit.isNew)
      setEdit(null)
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    }
  }
  return (
    <>
      {node}
      <div className="ad-toolbar">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setErr(''); setEdit({ slug: '', name: '', description: '', image: '', icon: '', position: (res.data?.length ?? 0) + 1, in_menu: true, active: true, isNew: true }) }}>
          <Icon name="plus" size={16} /> Nova categoria
        </button>
      </div>
      <Loading state={res} />
      {res.data && (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th />
                <th>Categoria</th>
                <th className="num">Ordem</th>
                <th>No menu</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {res.data.map((c) => (
                <tr key={c.slug} className={c.active ? '' : 'is-muted'}>
                  <td className="ad-thumb">{c.image && <img src={c.image} alt="" width={40} height={40} />}</td>
                  <td>
                    <strong>{c.name}</strong>
                    <small className="block muted">/categoria/{c.slug}</small>
                  </td>
                  <td className="num">{c.position}</td>
                  <td>{c.in_menu ? 'Sim' : 'Não'}</td>
                  <td className="num">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setErr(''); setEdit({ ...c }) }}>
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AdModal open={!!edit} title={edit?.isNew ? 'Nova categoria' : `Categoria ${edit?.name}`} onClose={() => setEdit(null)} wide>
        {edit && (
          <form className="form-grid" onSubmit={submit} noValidate>
            <F label="Nome">
              <input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value, slug: edit.isNew ? slugify(e.target.value) : edit.slug })} data-autofocus />
            </F>
            <F label="Endereço" hint={edit.isNew ? `/categoria/${edit.slug || '…'}` : 'Não muda depois de criada'}>
              <input value={edit.slug} disabled={!edit.isNew} onChange={(e) => setEdit({ ...edit, slug: slugify(e.target.value) })} />
            </F>
            <F label="Descrição" span>
              <textarea rows={2} value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
            </F>
            <ImageField label="Imagem" value={edit.image ?? ''} onChange={(v) => setEdit({ ...edit, image: v })} />
            <F label="Ordem">
              <input value={edit.position} onChange={(e) => setEdit({ ...edit, position: parseInt(e.target.value, 10) || 0 })} inputMode="numeric" />
            </F>
            <label className="check">
              <input type="checkbox" checked={edit.in_menu} onChange={(e) => setEdit({ ...edit, in_menu: e.target.checked })} />
              <span>Mostrar no menu</span>
            </label>
            <label className="check span-2">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              <span>Ativa</span>
            </label>
            {err && <p className="form-error span-2">{err}</p>}
            <div className="row-actions span-2">
              <button type="submit" className="btn btn-primary">
                Salvar categoria
              </button>
              {!edit.isNew && (
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => confirm(`Excluir a categoria ${edit.name}? Os produtos continuam cadastrados, só saem desta categoria.`, async () => { if (await crud.remove(edit)) { setEdit(null); res.reload() } }, true)}
                >
                  Excluir
                </button>
              )}
            </div>
          </form>
        )}
      </AdModal>
    </>
  )
}

function DevicesTab({ onSaved }: { onSaved: () => void }) {
  const res = useLoad(() => db.select<Dev>('devices', 'select=*&order=brand,position,name').then((r) => r.rows))
  const crud = useCrud<Dev>('devices', 'id', onSaved)
  const [edit, setEdit] = useState<Dev | null>(null)
  const [err, setErr] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!edit) return
    if (!edit.brand.trim() || !edit.name.trim() || !/^[a-z0-9-]+$/.test(edit.id)) return setErr('Informe marca e modelo.')
    try {
      await crud.save(edit, !!edit.isNew)
      setEdit(null)
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    }
  }
  return (
    <>
      <div className="ad-toolbar">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => { setErr(''); setEdit({ id: '', brand: 'Apple', name: '', port: 'usb-c', magsafe: false, position: 0, active: true, isNew: true }) }}>
          <Icon name="plus" size={16} /> Novo aparelho
        </button>
        <p className="muted small">Lista usada no seletor “Qual é o seu celular?” e na compatibilidade dos produtos.</p>
      </div>
      <Loading state={res} />
      {res.data && (
        <div className="ad-table-wrap">
          <table className="ad-table">
            <thead>
              <tr>
                <th>Marca</th>
                <th>Modelo</th>
                <th>Entrada</th>
                <th>Magnético</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {res.data.map((d) => (
                <tr key={d.id} className={d.active ? '' : 'is-muted'}>
                  <td>{d.brand}</td>
                  <td>{d.name}</td>
                  <td>{d.port === 'usb-c' ? 'USB-C' : 'Lightning'}</td>
                  <td>{d.magsafe ? 'Sim' : 'Não'}</td>
                  <td className="num">
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setErr(''); setEdit({ ...d }) }}>
                      Editar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <AdModal open={!!edit} title={edit?.isNew ? 'Novo aparelho' : `${edit?.brand} ${edit?.name}`} onClose={() => setEdit(null)}>
        {edit && (
          <form className="form-grid" onSubmit={submit} noValidate>
            <F label="Marca">
              <input value={edit.brand} onChange={(e) => setEdit({ ...edit, brand: e.target.value, id: edit.isNew ? slugify(`${e.target.value === 'Apple' ? '' : e.target.value} ${edit.name}`) : edit.id })} />
            </F>
            <F label="Modelo">
              <input value={edit.name} data-autofocus onChange={(e) => setEdit({ ...edit, name: e.target.value, id: edit.isNew ? slugify(`${edit.brand === 'Apple' ? '' : edit.brand} ${e.target.value}`) : edit.id })} />
            </F>
            <F label="Entrada de carga">
              <div className="select-wrap">
                <select value={edit.port} onChange={(e) => setEdit({ ...edit, port: e.target.value as Dev['port'] })}>
                  <option value="usb-c">USB-C</option>
                  <option value="lightning">Lightning</option>
                </select>
                <Icon name="chevronDown" size={16} />
              </div>
            </F>
            <F label="Ordem">
              <input value={edit.position} onChange={(e) => setEdit({ ...edit, position: parseInt(e.target.value, 10) || 0 })} inputMode="numeric" />
            </F>
            <label className="check">
              <input type="checkbox" checked={edit.magsafe} onChange={(e) => setEdit({ ...edit, magsafe: e.target.checked })} />
              <span>Tem ímã (MagSafe/Qi2)</span>
            </label>
            <label className="check">
              <input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} />
              <span>Ativo</span>
            </label>
            {err && <p className="form-error span-2">{err}</p>}
            <div className="row-actions span-2">
              <button type="submit" className="btn btn-primary">
                Salvar
              </button>
            </div>
          </form>
        )}
      </AdModal>
    </>
  )
}

/* ===================================================================
   AVALIAÇÕES
   =================================================================== */
interface Review {
  id: string
  author_name: string
  rating: number
  title: string | null
  body: string | null
  photos: string[]
  verified: boolean
  status: 'pendente' | 'aprovada' | 'rejeitada'
  reply: string | null
  created_at: string
  products: { name: string; slug: string } | null
}

export function ReviewsAdmin() {
  const { user } = useAuth()
  const { notify } = useToast()
  const [status, setStatus] = useState<'pendente' | 'aprovada' | 'rejeitada'>('pendente')
  const res = useLoad(() => db.select<Review>('reviews', `select=*,products(name,slug)&${eq('status', status)}&order=created_at.desc&limit=100`).then((r) => r.rows), [status])
  const [replies, setReplies] = useState<Record<string, string>>({})

  const act = async (r: Review, next: Review['status']) => {
    try {
      await db.update('reviews', eq('id', r.id), { status: next, reply: (replies[r.id] ?? r.reply ?? '').trim() || null, moderated_by: user!.id, moderated_at: new Date().toISOString() })
      notify({ title: next === 'aprovada' ? 'Avaliação publicada' : next === 'rejeitada' ? 'Avaliação recusada' : 'Resposta salva' })
      res.reload()
    } catch (e) {
      notify({ title: 'Não foi possível salvar', description: errorMessage(e), tone: 'error' })
    }
  }

  return (
    <>
      <PageHead title="Avaliações" text="Avaliações só aparecem na loja depois de aprovadas. Não edite o texto do cliente: responda, aprove ou recuse." />
      <div className="ad-tabs" role="tablist">
        {(['pendente', 'aprovada', 'rejeitada'] as const).map((s) => (
          <button key={s} type="button" role="tab" aria-selected={status === s} className={status === s ? 'is-on' : ''} onClick={() => setStatus(s)}>
            {s === 'pendente' ? 'Aguardando' : s === 'aprovada' ? 'Publicadas' : 'Recusadas'}
          </button>
        ))}
      </div>
      <Loading state={res} />
      {res.data &&
        (res.data.length ? (
          <ul className="ad-reviews">
            {res.data.map((r) => (
              <li key={r.id} className="ad-card">
                <div className="ad-card-head">
                  <div>
                    <strong>{r.products ? <a href={`/produto/${r.products.slug}`} target="_blank" rel="noopener">{r.products.name}</a> : 'Produto removido'}</strong>
                    <small className="block muted">
                      {r.author_name} · {dateTime(r.created_at)} {r.verified && '· compra verificada'}
                    </small>
                  </div>
                  <span className="stars-text" aria-label={`${r.rating} de 5`}>
                    {'★'.repeat(r.rating)}
                    <span>{'★'.repeat(5 - r.rating)}</span>
                  </span>
                </div>
                {r.title && <strong>{r.title}</strong>}
                {r.body && <p>{r.body}</p>}
                {r.photos.length > 0 && (
                  <div className="ad-review-photos">
                    {r.photos.map((p) => (
                      <a key={p} href={p} target="_blank" rel="noopener">
                        <img src={p} alt="Foto enviada pelo cliente" width={80} height={80} />
                      </a>
                    ))}
                  </div>
                )}
                <F label="Resposta pública da loja (opcional)">
                  <input value={replies[r.id] ?? r.reply ?? ''} onChange={(e) => setReplies({ ...replies, [r.id]: e.target.value })} />
                </F>
                <div className="row-actions">
                  {r.status !== 'aprovada' && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => act(r, 'aprovada')}>
                      Aprovar
                    </button>
                  )}
                  {r.status !== 'rejeitada' && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(r, 'rejeitada')}>
                      Recusar
                    </button>
                  )}
                  {r.status === 'aprovada' && (
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => act(r, 'aprovada')}>
                      Salvar resposta
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <Empty text="Nada por aqui." />
        ))}
    </>
  )
}

/* ===================================================================
   TROCAS, DEVOLUÇÕES E SUPORTE
   =================================================================== */
interface Req {
  id: string
  kind: string
  message: string
  status: 'aberta' | 'em_andamento' | 'resolvida' | 'recusada'
  response: string | null
  created_at: string
  user_id: string | null
  orders: { number: string; customer_name: string; customer_phone: string } | null
}
const KIND: Record<string, string> = { cancelamento: 'Cancelamento', devolucao: 'Devolução', troca: 'Troca', suporte: 'Suporte' }
const RSTATUS: Record<string, string> = { aberta: 'Aberta', em_andamento: 'Em andamento', resolvida: 'Resolvida', recusada: 'Recusada' }

export function RequestsAdmin() {
  const { notify } = useToast()
  const [open, setOpen] = useState(true)
  const res = useLoad(
    () =>
      db
        .select<Req>('order_requests', `select=*,orders(number,customer_name,customer_phone)&status=${open ? 'in.(aberta,em_andamento)' : 'in.(resolvida,recusada)'}&order=created_at.desc&limit=100`)
        .then(async (r) => {
          const ids = Array.from(new Set(r.rows.filter((x) => !x.orders && x.user_id).map((x) => x.user_id!)))
          const people = ids.length ? (await db.select<{ id: string; full_name: string | null; email: string | null; phone: string | null }>('profiles', `select=id,full_name,email,phone&id=in.(${ids.join(',')})`)).rows : []
          return r.rows.map((x) => ({ ...x, person: people.find((p) => p.id === x.user_id) }))
        }),
    [open],
  )
  const [resp, setResp] = useState<Record<string, string>>({})

  const update = async (r: Req, status: Req['status']) => {
    try {
      await db.update('order_requests', eq('id', r.id), { status, response: (resp[r.id] ?? r.response ?? '').trim() || null })
      notify({ title: 'Solicitação atualizada' })
      res.reload()
    } catch (e) {
      notify({ title: 'Não foi possível salvar', description: errorMessage(e), tone: 'error' })
    }
  }

  return (
    <>
      <PageHead title="Trocas e suporte" text={`Pedidos de cancelamento, troca, devolução e dúvidas. Arrependimento em até 7 dias: aceite e reembolse o valor e o frete.`} />
      <div className="ad-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={open} className={open ? 'is-on' : ''} onClick={() => setOpen(true)}>
          Em aberto
        </button>
        <button type="button" role="tab" aria-selected={!open} className={!open ? 'is-on' : ''} onClick={() => setOpen(false)}>
          Encerradas
        </button>
      </div>
      <Loading state={res} />
      {res.data &&
        (res.data.length ? (
          <ul className="ad-reviews">
            {res.data.map((r) => {
              const name = r.orders?.customer_name ?? r.person?.full_name ?? r.person?.email ?? 'Cliente'
              const phone = r.orders?.customer_phone ?? r.person?.phone ?? ''
              return (
                <li key={r.id} className="ad-card">
                  <div className="ad-card-head">
                    <div>
                      <strong>
                        {KIND[r.kind]} {r.orders && <Link to={`/admin/pedidos/${r.orders.number}`}>· pedido {r.orders.number}</Link>}
                      </strong>
                      <small className="block muted">
                        {name} {phone && `· ${phoneFmt(phone)}`} · {dateTime(r.created_at)}
                      </small>
                    </div>
                    <span className="status">{RSTATUS[r.status]}</span>
                  </div>
                  <p>{r.message}</p>
                  <F label="Resposta para o cliente (aparece na conta dele)">
                    <textarea rows={2} value={resp[r.id] ?? r.response ?? ''} onChange={(e) => setResp({ ...resp, [r.id]: e.target.value })} />
                  </F>
                  <div className="row-actions">
                    {r.status === 'aberta' && (
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => update(r, 'em_andamento')}>
                        Em andamento
                      </button>
                    )}
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => update(r, 'resolvida')}>
                      Resolver
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => update(r, 'recusada')}>
                      Recusar
                    </button>
                    {phone && (
                      <a className="btn btn-ghost btn-sm" href={waLink(`Olá, ${name.split(' ')[0]}! Aqui é da Techcell sobre sua solicitação de ${KIND[r.kind].toLowerCase()}${r.orders ? ` do pedido ${r.orders.number}` : ''}.`, `55${phone}`)} target="_blank" rel="noopener noreferrer">
                        <Icon name="whatsapp" size={16} /> WhatsApp
                      </a>
                    )}
                  </div>
                  {r.kind === 'devolucao' && r.orders && <p className="muted small">Depois de receber o produto, marque o pedido como “Devolvido” para voltar ao estoque e registre o estorno no pagamento.</p>}
                </li>
              )
            })}
          </ul>
        ) : (
          <Empty text={open ? 'Nenhuma solicitação em aberto.' : 'Nenhuma solicitação encerrada.'} />
        ))}
    </>
  )
}

/* ===================================================================
   AVISOS DE ESTOQUE, NEWSLETTER E CARRINHOS ABANDONADOS
   =================================================================== */
interface Alert {
  id: string
  name: string | null
  phone: string | null
  email: string | null
  created_at: string
  available_at: string | null
  notified_at: string | null
  products: { name: string; slug: string } | null
  product_variants: { color: string | null; storage: string | null; device_id: string | null } | null
}
interface Sub {
  email: string
  name: string | null
  consent_text: string
  consent_at: string
  source: string | null
  unsubscribed_at: string | null
}
interface Abandoned {
  user_id: string
  name: string | null
  email: string | null
  phone: string | null
  marketing_opt_in: boolean
  updated_at: string
  items: number
  value: number
  lines: { name: string; qty: number; slug: string }[]
}

export function WaitingAdmin() {
  const { notify } = useToast()
  const [tab, setTab] = useState<'avisos' | 'carrinhos' | 'newsletter'>('avisos')
  const alerts = useLoad(
    () =>
      tab === 'avisos'
        ? db.select<Alert>('stock_alerts', 'select=*,products(name,slug),product_variants(color,storage,device_id)&notified_at=is.null&order=available_at.desc.nullslast,created_at.desc&limit=200').then((r) => r.rows)
        : Promise.resolve([] as Alert[]),
    [tab],
  )
  const carts = useLoad(() => (tab === 'carrinhos' ? rpc<Abandoned[] | null>('admin_abandoned_carts').then((r) => r ?? []) : Promise.resolve([] as Abandoned[])), [tab])
  const subs = useLoad(() => (tab === 'newsletter' ? db.select<Sub>('newsletter_subscribers', 'select=*&order=consent_at.desc').then((r) => r.rows) : Promise.resolve([] as Sub[])), [tab])

  const markNotified = async (a: Alert) => {
    try {
      await db.update('stock_alerts', eq('id', a.id), { notified_at: new Date().toISOString() })
      alerts.reload()
    } catch (e) {
      notify({ title: 'Não foi possível salvar', description: errorMessage(e), tone: 'error' })
    }
  }

  return (
    <>
      <PageHead title="Avisos e carrinhos" text="Clientes esperando reposição, carrinhos esquecidos e inscritos na newsletter." />
      <div className="ad-tabs" role="tablist">
        {(
          [
            ['avisos', 'Avise-me (reposição)'],
            ['carrinhos', 'Carrinhos abandonados'],
            ['newsletter', 'Newsletter'],
          ] as const
        ).map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} className={tab === k ? 'is-on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      {tab === 'avisos' && (
        <>
          <Loading state={alerts} />
          {alerts.data &&
            (alerts.data.length ? (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th>Cliente</th>
                      <th>Situação</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {alerts.data.map((a) => {
                      const v = a.product_variants
                      const vt = v ? [v.color, v.storage, v.device_id && deviceLabel(v.device_id)].filter(Boolean).join(' / ') : ''
                      return (
                        <tr key={a.id}>
                          <td>
                            {a.products?.name}
                            {vt && <small className="block muted">{vt}</small>}
                          </td>
                          <td>
                            {a.name || 'Sem nome'}
                            <small className="block muted">{[phoneFmt(a.phone), a.email].filter(Boolean).join(' · ')}</small>
                          </td>
                          <td>{a.available_at ? <span className="status status-entregue">Voltou ao estoque</span> : <span className="status status-novo">Aguardando</span>}</td>
                          <td className="num">
                            {a.available_at && a.phone && (
                              <a
                                className="btn btn-dark btn-sm"
                                href={waLink(`Olá${a.name ? `, ${a.name.split(' ')[0]}` : ''}! O ${a.products?.name}${vt ? ` (${vt})` : ''} que você pediu para avisar voltou ao estoque na Techcell: ${location.origin}/produto/${a.products?.slug}`, `55${a.phone}`)}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() => markNotified(a)}
                              >
                                <Icon name="whatsapp" size={16} /> Avisar
                              </a>
                            )}
                            {a.available_at && !a.phone && (
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => markNotified(a)}>
                                Marcar avisado
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="Ninguém esperando reposição." />
            ))}
        </>
      )}

      {tab === 'carrinhos' && (
        <>
          <p className="muted small">Clientes com conta que deixaram itens no carrinho há mais de 2 horas e não fizeram pedido. Só envie oferta para quem autorizou.</p>
          <Loading state={carts} />
          {carts.data &&
            (carts.data.length ? (
              <ul className="ad-reviews">
                {carts.data.map((c) => (
                  <li key={c.user_id} className="ad-card">
                    <div className="ad-card-head">
                      <div>
                        <strong>{c.name || c.email}</strong>
                        <small className="block muted">
                          {phoneFmt(c.phone)} · {c.email} · {dateTime(c.updated_at)}
                        </small>
                      </div>
                      <strong>{brlf(c.value)}</strong>
                    </div>
                    <p className="small">{c.lines.map((l) => `${l.qty}x ${l.name}`).join(', ')}</p>
                    <div className="row-actions">
                      {c.phone && (
                        <a className="btn btn-dark btn-sm" href={waLink(`Olá, ${(c.name ?? '').split(' ')[0]}! Vimos que você deixou ${c.lines.map((l) => l.name).join(', ')} no carrinho da Techcell. Posso ajudar a finalizar?`, `55${c.phone}`)} target="_blank" rel="noopener noreferrer">
                          <Icon name="whatsapp" size={16} /> Chamar no WhatsApp
                        </a>
                      )}
                      <span className={`status ${c.marketing_opt_in ? 'status-entregue' : 'status-cancelado'}`}>{c.marketing_opt_in ? 'Aceita ofertas' : 'Não aceita ofertas'}</span>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <Empty text="Nenhum carrinho abandonado." />
            ))}
        </>
      )}

      {tab === 'newsletter' && (
        <>
          <div className="ad-toolbar">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                downloadCsv(
                  'newsletter',
                  (subs.data ?? []).filter((s) => !s.unsubscribed_at).map((s) => ({ email: s.email, nome: s.name ?? '', inscrito_em: dateTime(s.consent_at), origem: s.source ?? '', consentimento: s.consent_text })),
                )
              }
            >
              <Icon name="download" size={16} /> Exportar inscritos ativos
            </button>
          </div>
          <Loading state={subs} />
          {subs.data &&
            (subs.data.length ? (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>E-mail</th>
                      <th>Inscrição</th>
                      <th>Situação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subs.data.map((s) => (
                      <tr key={s.email} className={s.unsubscribed_at ? 'is-muted' : ''}>
                        <td>{s.email}</td>
                        <td>
                          {dateTime(s.consent_at)}
                          <small className="block muted">{s.source}</small>
                        </td>
                        <td>{s.unsubscribed_at ? `Saiu em ${dateOnly(s.unsubscribed_at)}` : 'Ativo'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="Nenhum inscrito ainda." />
            ))}
        </>
      )}
    </>
  )
}
