import { useEffect, useState, type FormEvent } from 'react'
import { db, eq, errorMessage, ilike, rpc } from '../lib/api'
import { useToast } from '../context/StoreContext'
import { useAuth, ROLE_LABEL, type Role } from '../context/AuthContext'
import { STATUS_LABEL } from '../pages/Orders'
import { maskCep, maskPhone } from '../lib/masks'
import { Icon } from '../components/ui/Icon'
import { Empty, F, Loading, PageHead, dateTime, downloadCsv, isoDay, useConfirm, useDebounced, useLoad } from './kit'

type Json = Record<string, unknown>

/* ===================================================================
   CONFIGURAÇÕES (somente administrador)
   =================================================================== */
interface Settings {
  store: {
    name: string
    tagline: string
    siteUrl: string
    legalName: string
    cnpj: string
    whatsapp: string
    whatsappDisplay: string
    email: string
    instagram: string
    address: { street: string; district: string; city: string; state: string; cep: string }
    hours: { days: string; time: string }[]
  }
  payments: { methods: Record<string, boolean>; maxInstallments: number; pixDiscountPercent: number; minInstallmentValue: number; interestFreeInstallments: number }
  delivery: { localCities: { city: string; state: string; price: number; days?: string }[]; localPickup: boolean; nationalLabel: string; freeShippingFrom: number | null }
  policies: { returnDays: number; warrantyDays: number }
  orders: { expireHours: number; maxPerHourPerPhone: number }
  site: { social: { instagram: string; facebook: string; tiktok: string; youtube: string }; analytics?: { gaId: string; gscToken: string } } & Json
}

const maskCnpj = (v: string) =>
  v
    .replace(/\D/g, '')
    .slice(0, 14)
    .replace(/^(\d{2})(\d)/, '$1.$2')
    .replace(/^(\d{2})\.(\d{3})(\d)/, '$1.$2.$3')
    .replace(/\.(\d{3})(\d)/, '.$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2')

export function SettingsAdmin({ onSaved }: { onSaved: () => void }) {
  const { notify } = useToast()
  const res = useLoad(() =>
    db.select<{ key: string; value: Json }>('settings', 'select=key,value').then((r) => {
      const m = Object.fromEntries(r.rows.map((x) => [x.key, x.value])) as unknown as Settings
      m.store = { name: 'Techcell', tagline: '', siteUrl: '', legalName: '', cnpj: '', whatsapp: '', whatsappDisplay: '', email: '', instagram: '', hours: [], ...((m.store ?? {}) as Partial<Settings['store']>), address: { street: '', district: '', city: '', state: '', cep: '', ...((m.store?.address ?? {}) as Partial<Settings['store']['address']>) } }
      m.site = { ...(m.site ?? {}), social: { instagram: '', facebook: '', tiktok: '', youtube: '', ...((m.site?.social ?? {}) as Partial<Settings['site']['social']>) }, analytics: { gaId: '', gscToken: '', ...(m.site?.analytics ?? {}) } }
      m.delivery = { localCities: [], localPickup: true, nationalLabel: '', freeShippingFrom: null, ...((m.delivery ?? {}) as Partial<Settings['delivery']>) }
      return m
    }),
  )
  const [s, setS] = useState<Settings | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  useEffect(() => {
    if (res.data) setS(structuredClone(res.data))
  }, [res.data])

  if (!s)
    return (
      <>
        <PageHead title="Configurações" />
        <Loading state={res} />
      </>
    )

  const st = s.store
  const setStore = (patch: Partial<Settings['store']>) => setS({ ...s, store: { ...st, ...patch } })
  const setAddr = (patch: Partial<Settings['store']['address']>) => setStore({ address: { ...st.address, ...patch } })

  const save = async (e: FormEvent) => {
    e.preventDefault()
    const p = s.payments
    if (p.pixDiscountPercent < 0 || p.pixDiscountPercent > 30) return setErr('Desconto no Pix entre 0% e 30%.')
    if (p.interestFreeInstallments > p.maxInstallments) return setErr('Parcelas sem juros não podem passar do máximo de parcelas.')
    if (s.policies.returnDays < 7 || s.policies.warrantyDays < 90) return setErr('Os prazos legais mínimos são 7 dias para desistir e 90 dias de garantia.')
    const wa = st.whatsapp.replace(/\D/g, '')
    if (wa.length < 10) return setErr('Informe o WhatsApp que recebe os pedidos, com DDD.')
    setBusy(true)
    setErr('')
    try {
      const payload: [string, unknown][] = [
        ['store', { ...st, whatsapp: wa.length <= 11 ? `55${wa}` : wa, whatsappDisplay: maskPhone(wa.length <= 11 ? wa : wa.slice(2)) }],
        ['payments', s.payments],
        ['delivery', s.delivery],
        ['policies', s.policies],
        ['orders', s.orders],
        ['site', s.site],
      ]
      for (const [key, value] of payload) await db.update('settings', eq('key', key), { value })
      notify({ title: 'Configurações salvas', description: 'A loja já usa os novos dados.' })
      onSaved()
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }

  const n = (v: string) => Number(v.replace(',', '.')) || 0

  return (
    <>
      <PageHead title="Configurações" text="Dados da empresa, pagamento, entrega e políticas. A lei exige razão social, CNPJ, endereço e e-mail visíveis no site." />
      <form className="ad-stack" onSubmit={save} noValidate>
        <section className="ad-card">
          <h2>Empresa</h2>
          <div className="form-grid">
            <F label="Nome da loja">
              <input value={st.name} onChange={(e) => setStore({ name: e.target.value })} />
            </F>
            <F label="Frase da marca">
              <input value={st.tagline} onChange={(e) => setStore({ tagline: e.target.value })} />
            </F>
            <F label="Razão social">
              <input value={st.legalName} onChange={(e) => setStore({ legalName: e.target.value })} />
            </F>
            <F label="CNPJ">
              <input value={st.cnpj} onChange={(e) => setStore({ cnpj: maskCnpj(e.target.value) })} inputMode="numeric" />
            </F>
            <F label="WhatsApp que recebe os pedidos" hint="Com DDD. Ex.: 32985137560">
              <input value={st.whatsapp.length > 11 ? st.whatsapp.slice(2) : st.whatsapp} onChange={(e) => setStore({ whatsapp: e.target.value.replace(/\D/g, '').slice(0, 11) })} inputMode="numeric" />
            </F>
            <F label="E-mail de atendimento">
              <input type="email" value={st.email} onChange={(e) => setStore({ email: e.target.value })} />
            </F>
            <F label="Endereço do site" hint="Ex.: https://techcell.com.br (usado no Google e nos links)">
              <input value={st.siteUrl} onChange={(e) => setStore({ siteUrl: e.target.value.replace(/\/$/, '') })} placeholder="https://" />
            </F>
            <F label="Instagram (sem @)">
              <input value={st.instagram} onChange={(e) => setStore({ instagram: e.target.value.replace(/^@/, '') })} />
            </F>
          </div>
          <h3 className="ad-h3">Endereço da loja física</h3>
          <div className="form-grid">
            <F label="Rua e número" span>
              <input value={st.address.street} onChange={(e) => setAddr({ street: e.target.value })} />
            </F>
            <F label="Bairro">
              <input value={st.address.district} onChange={(e) => setAddr({ district: e.target.value })} />
            </F>
            <F label="CEP">
              <input value={st.address.cep} onChange={(e) => setAddr({ cep: maskCep(e.target.value) })} inputMode="numeric" />
            </F>
            <F label="Cidade">
              <input value={st.address.city} onChange={(e) => setAddr({ city: e.target.value })} />
            </F>
            <F label="UF">
              <input value={st.address.state} maxLength={2} onChange={(e) => setAddr({ state: e.target.value.toUpperCase() })} />
            </F>
          </div>
          <h3 className="ad-h3">Horários</h3>
          {st.hours.map((h, i) => (
            <div key={i} className="ad-row">
              <input value={h.days} onChange={(e) => setStore({ hours: st.hours.map((x, k) => (k === i ? { ...x, days: e.target.value } : x)) })} placeholder="Segunda a sexta" aria-label="Dias" />
              <input value={h.time} onChange={(e) => setStore({ hours: st.hours.map((x, k) => (k === i ? { ...x, time: e.target.value } : x)) })} placeholder="9h às 18h" aria-label="Horário" />
              <button type="button" className="icon-btn icon-btn-sm" aria-label="Remover horário" onClick={() => setStore({ hours: st.hours.filter((_, k) => k !== i) })}>
                <Icon name="trash" size={16} />
              </button>
            </div>
          ))}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setStore({ hours: [...st.hours, { days: '', time: '' }] })}>
            <Icon name="plus" size={16} /> Horário
          </button>
        </section>

        <section className="ad-card">
          <h2>Pagamento</h2>
          <div className="chip-row">
            {(
              [
                ['pix', 'Pix'],
                ['credito', 'Crédito'],
                ['debito', 'Débito'],
                ['dinheiro', 'Dinheiro'],
              ] as const
            ).map(([k, l]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={s.payments.methods[k] !== false} onChange={(e) => setS({ ...s, payments: { ...s.payments, methods: { ...s.payments.methods, [k]: e.target.checked } } })} />
                <span>{l}</span>
              </label>
            ))}
          </div>
          <div className="form-grid">
            <F label="Desconto no Pix (%)">
              <input value={s.payments.pixDiscountPercent} onChange={(e) => setS({ ...s, payments: { ...s.payments, pixDiscountPercent: n(e.target.value) } })} inputMode="decimal" />
            </F>
            <F label="Parcelas sem juros">
              <input value={s.payments.interestFreeInstallments} onChange={(e) => setS({ ...s, payments: { ...s.payments, interestFreeInstallments: n(e.target.value) } })} inputMode="numeric" />
            </F>
            <F label="Máximo de parcelas">
              <input value={s.payments.maxInstallments} onChange={(e) => setS({ ...s, payments: { ...s.payments, maxInstallments: n(e.target.value) } })} inputMode="numeric" />
            </F>
            <F label="Parcela mínima (R$)">
              <input value={s.payments.minInstallmentValue} onChange={(e) => setS({ ...s, payments: { ...s.payments, minInstallmentValue: n(e.target.value) } })} inputMode="decimal" />
            </F>
          </div>
        </section>

        <section className="ad-card">
          <h2>Entrega</h2>
          <label className="check">
            <input type="checkbox" checked={s.delivery.localPickup} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, localPickup: e.target.checked } })} />
            <span>Permitir retirada na loja</span>
          </label>
          <div className="form-grid">
            <F label="Frete grátis na entrega local a partir de (R$)" hint="Vazio desliga o frete grátis">
              <input
                value={s.delivery.freeShippingFrom ?? ''}
                onChange={(e) => setS({ ...s, delivery: { ...s.delivery, freeShippingFrom: e.target.value.trim() === '' ? null : n(e.target.value) } })}
                inputMode="decimal"
              />
            </F>
            <F label="Texto do envio para outras cidades">
              <input value={s.delivery.nationalLabel} onChange={(e) => setS({ ...s, delivery: { ...s.delivery, nationalLabel: e.target.value } })} />
            </F>
          </div>
          <h3 className="ad-h3">Cidades com entrega local (valor fixo)</h3>
          <p className="field-hint">O frete dessas cidades é calculado na hora no carrinho e no pedido. Outras cidades recebem o valor pelo WhatsApp.</p>
          {s.delivery.localCities.map((c, i) => {
            const up = (patch: Partial<typeof c>) => setS({ ...s, delivery: { ...s.delivery, localCities: s.delivery.localCities.map((x, k) => (k === i ? { ...x, ...patch } : x)) } })
            return (
              <div key={i} className="ad-row">
                <input value={c.city} onChange={(e) => up({ city: e.target.value })} placeholder="Cidade" aria-label="Cidade" />
                <input value={c.state} maxLength={2} onChange={(e) => up({ state: e.target.value.toUpperCase() })} placeholder="UF" aria-label="UF" className="ad-uf" />
                <input value={c.price} onChange={(e) => up({ price: n(e.target.value) })} placeholder="Valor" aria-label="Valor do frete" inputMode="decimal" className="ad-num" />
                <input value={c.days ?? ''} onChange={(e) => up({ days: e.target.value })} placeholder="Prazo (ex.: no mesmo dia)" aria-label="Prazo" />
                <button type="button" className="icon-btn icon-btn-sm" aria-label="Remover cidade" onClick={() => setS({ ...s, delivery: { ...s.delivery, localCities: s.delivery.localCities.filter((_, k) => k !== i) } })}>
                  <Icon name="trash" size={16} />
                </button>
              </div>
            )
          })}
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setS({ ...s, delivery: { ...s.delivery, localCities: [...s.delivery.localCities, { city: st.address.city, state: st.address.state, price: 10, days: 'no mesmo dia' }] } })}>
            <Icon name="plus" size={16} /> Cidade
          </button>
        </section>

        <section className="ad-card">
          <h2>Políticas e pedidos</h2>
          <div className="form-grid">
            <F label="Dias para desistir (mínimo legal: 7)">
              <input value={s.policies.returnDays} onChange={(e) => setS({ ...s, policies: { ...s.policies, returnDays: n(e.target.value) } })} inputMode="numeric" />
            </F>
            <F label="Garantia em dias (mínimo legal: 90)">
              <input value={s.policies.warrantyDays} onChange={(e) => setS({ ...s, policies: { ...s.policies, warrantyDays: n(e.target.value) } })} inputMode="numeric" />
            </F>
            <F label="Cancelar pedidos sem confirmação depois de (horas)" hint="Os itens voltam ao estoque">
              <input value={s.orders.expireHours} onChange={(e) => setS({ ...s, orders: { ...s.orders, expireHours: n(e.target.value) } })} inputMode="numeric" />
            </F>
            <F label="Máximo de pedidos por WhatsApp por hora" hint="Proteção contra pedidos falsos">
              <input value={s.orders.maxPerHourPerPhone} onChange={(e) => setS({ ...s, orders: { ...s.orders, maxPerHourPerPhone: n(e.target.value) } })} inputMode="numeric" />
            </F>
          </div>
        </section>

        <section className="ad-card">
          <h2>Redes sociais e Google</h2>
          <div className="form-grid">
            {(['instagram', 'facebook', 'tiktok', 'youtube'] as const).map((k) => (
              <F key={k} label={k[0].toUpperCase() + k.slice(1)}>
                <input value={s.site.social[k]} onChange={(e) => setS({ ...s, site: { ...s.site, social: { ...s.site.social, [k]: e.target.value } } })} placeholder={k === 'instagram' ? 'usuário sem @' : 'https://'} />
              </F>
            ))}
            <F label="Google Analytics (ID G-XXXX)" hint="Só carrega para quem aceitar estatísticas no aviso de privacidade.">
              <input value={s.site.analytics?.gaId ?? ''} onChange={(e) => setS({ ...s, site: { ...s.site, analytics: { gaId: e.target.value.trim().toUpperCase(), gscToken: s.site.analytics?.gscToken ?? '' } } })} placeholder="G-XXXXXXXXXX" />
            </F>
            <F label="Search Console (código de verificação)" hint="O código da meta tag google-site-verification">
              <input value={s.site.analytics?.gscToken ?? ''} onChange={(e) => setS({ ...s, site: { ...s.site, analytics: { gaId: s.site.analytics?.gaId ?? '', gscToken: e.target.value.trim() } } })} />
            </F>
          </div>
        </section>

        {err && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={18} />
            {err}
          </p>
        )}
        <div className="ad-save ad-save-bar">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar configurações'}
          </button>
        </div>
      </form>
    </>
  )
}

/* ===================================================================
   EQUIPE E REGISTRO DE AÇÕES
   =================================================================== */
interface P {
  id: string
  email: string | null
  full_name: string | null
  role: Role
  created_at: string
}
interface Audit {
  id: number
  actor_email: string | null
  action: string
  entity: string
  entity_id: string | null
  details: Json | null
  created_at: string
}
const ROLE_HELP: Record<Role, string> = {
  customer: 'Sem acesso ao painel',
  atendente: 'Pedidos, clientes, avaliações e solicitações',
  gerente: 'Tudo do atendente + produtos, estoque, cupons, página inicial e relatórios',
  admin: 'Acesso total, inclusive configurações e equipe',
}

export function TeamAdmin() {
  const { user } = useAuth()
  const { notify } = useToast()
  const { confirm, node } = useConfirm()
  const [tab, setTab] = useState<'equipe' | 'registro'>('equipe')
  const [q, setQ] = useState('')
  const dq = useDebounced(q)
  const staff = useLoad(() => db.select<P>('profiles', 'select=id,email,full_name,role,created_at&role=neq.customer&order=role,full_name').then((r) => r.rows))
  const found = useLoad(
    () => (dq.trim().length >= 3 ? db.select<P>('profiles', `select=id,email,full_name,role,created_at&role=eq.customer&${ilike('email', dq.trim())}&limit=10`).then((r) => r.rows) : Promise.resolve([] as P[])),
    [dq],
  )
  const audit = useLoad(() => (tab === 'registro' ? db.select<Audit>('audit_log', 'select=*&order=created_at.desc&limit=300').then((r) => r.rows) : Promise.resolve([] as Audit[])), [tab])

  const setRole = async (p: P, role: Role) => {
    try {
      await rpc('admin_set_role', { p_user: p.id, p_role: role })
      notify({ title: 'Permissão alterada', description: `${p.email}: ${ROLE_LABEL[role]}` })
      staff.reload()
      found.reload()
    } catch (e) {
      notify({ title: 'Não foi possível alterar', description: errorMessage(e), tone: 'error' })
    }
  }

  const RoleSelect = ({ p }: { p: P }) => (
    <div className="select-wrap">
      <select
        value={p.role}
        aria-label={`Perfil de ${p.email}`}
        disabled={p.id === user?.id}
        onChange={(e) => {
          const r = e.target.value as Role
          confirm(`Mudar ${p.email} para ${ROLE_LABEL[r]}? ${ROLE_HELP[r]}.`, () => setRole(p, r), r === 'admin')
        }}
      >
        {(Object.keys(ROLE_LABEL) as Role[]).map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </select>
      <Icon name="chevronDown" size={16} />
    </div>
  )

  return (
    <>
      {node}
      <PageHead title="Equipe e registro" text="Quem acessa o painel e o que foi alterado." />
      <div className="ad-tabs" role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'equipe'} className={tab === 'equipe' ? 'is-on' : ''} onClick={() => setTab('equipe')}>
          Equipe
        </button>
        <button type="button" role="tab" aria-selected={tab === 'registro'} className={tab === 'registro' ? 'is-on' : ''} onClick={() => setTab('registro')}>
          Registro de ações
        </button>
      </div>
      {tab === 'equipe' ? (
        <>
          <ul className="ad-roles">
            {(['atendente', 'gerente', 'admin'] as Role[]).map((r) => (
              <li key={r}>
                <strong>{ROLE_LABEL[r]}</strong> {ROLE_HELP[r]}
              </li>
            ))}
          </ul>
          <Loading state={staff} />
          {staff.data && (
            <div className="ad-table-wrap">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Pessoa</th>
                    <th>Perfil</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.data.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {p.full_name || p.email}
                        <small className="block muted">{p.email}</small>
                      </td>
                      <td>
                        <RoleSelect p={p} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <section className="ad-card">
            <h2>Dar acesso a alguém</h2>
            <p className="muted small">A pessoa precisa criar uma conta na loja primeiro. Depois busque pelo e-mail.</p>
            <input className="ad-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="E-mail da conta" aria-label="Buscar conta por e-mail" />
            {dq.trim().length >= 3 && (found.data?.length ? (
              <table className="ad-table">
                <tbody>
                  {found.data.map((p) => (
                    <tr key={p.id}>
                      <td>
                        {p.full_name || p.email}
                        <small className="block muted">{p.email}</small>
                      </td>
                      <td>
                        <RoleSelect p={p} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              !found.loading && <Empty text="Nenhuma conta de cliente com esse e-mail." />
            ))}
          </section>
        </>
      ) : (
        <>
          <Loading state={audit} />
          {audit.data &&
            (audit.data.length ? (
              <div className="ad-table-wrap">
                <table className="ad-table">
                  <thead>
                    <tr>
                      <th>Quando</th>
                      <th>Quem</th>
                      <th>Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.data.map((a) => (
                      <tr key={a.id}>
                        <td className="muted">{dateTime(a.created_at)}</td>
                        <td>{a.actor_email ?? 'Sistema'}</td>
                        <td>
                          {a.action} em {a.entity}
                          {a.entity_id && <small className="block muted">{a.entity_id}</small>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty text="Nenhuma ação registrada." />
            ))}
        </>
      )}
    </>
  )
}

/* ===================================================================
   RELATÓRIOS (exportação CSV)
   =================================================================== */
export function ReportsAdmin() {
  const { notify } = useToast()
  const [from, setFrom] = useState(isoDay(new Date(Date.now() - 29 * 864e5)))
  const [to, setTo] = useState(isoDay(new Date()))
  const [busy, setBusy] = useState('')
  const range = `created_at=gte.${from}T00:00:00-03:00&created_at=lte.${to}T23:59:59-03:00`
  const money = (v: unknown) => Number(v ?? 0).toFixed(2).replace('.', ',')

  const run = async (id: string, fn: () => Promise<Record<string, unknown>[]>) => {
    setBusy(id)
    try {
      const rows = await fn()
      if (!rows.length) notify({ title: 'Nada para exportar', description: 'Não há registros no período.' })
      else downloadCsv(id, rows)
    } catch (e) {
      notify({ title: 'Não foi possível gerar', description: errorMessage(e), tone: 'error' })
    } finally {
      setBusy('')
    }
  }

  const reports: { id: string; title: string; text: string; fn: () => Promise<Record<string, unknown>[]> }[] = [
    {
      id: 'vendas',
      title: 'Vendas e faturamento',
      text: 'Um pedido por linha, com descontos, frete, pagamento e situação.',
      fn: async () =>
        (await db.select<Json>('orders', `select=number,created_at,status,payment_status,payment_method,installments,delivery_method,shipping_cost,coupon_code,subtotal,coupon_discount,pix_discount,total,customer_name&order=created_at&${range}`)).rows.map((o) => ({
          pedido: o.number,
          data: dateTime(o.created_at as string),
          situacao: STATUS_LABEL[o.status as string],
          pagamento: o.payment_method,
          parcelas: o.installments,
          pago: o.payment_status,
          entrega: o.delivery_method,
          cliente: o.customer_name,
          cupom: o.coupon_code ?? '',
          subtotal: money(o.subtotal),
          desconto_cupom: money(o.coupon_discount),
          desconto_pix: money(o.pix_discount),
          frete: money(o.shipping_cost),
          total: money(o.total),
        })),
    },
    {
      id: 'itens-vendidos',
      title: 'Produtos vendidos',
      text: 'Itens de pedidos não cancelados no período, para ver o que mais sai.',
      fn: async () =>
        (
          await db.select<Json & { orders: Json }>(
            'order_items',
            `select=name,color,storage,device_label,qty,unit_price,line_total,orders!inner(number,created_at,status)&orders.created_at=gte.${from}T00:00:00-03:00&orders.created_at=lte.${to}T23:59:59-03:00&orders.status=not.in.(cancelado,devolvido)`,
          )
        ).rows.map((i) => ({
          pedido: i.orders.number,
          data: dateTime(i.orders.created_at as string),
          produto: i.name,
          variacao: [i.color, i.storage, i.device_label].filter(Boolean).join(' / '),
          quantidade: i.qty,
          preco_unitario: money(i.unit_price),
          total: money(i.line_total),
        })),
    },
    {
      id: 'produtos',
      title: 'Catálogo e estoque',
      text: 'Todos os produtos com preço, situação e estoque somado.',
      fn: async () =>
        (await db.select<Json & { product_variants: { stock: number }[] }>('products', 'select=sku,name,brand,price,compare_at,active,featured,product_variants(stock)&order=name')).rows.map((p) => ({
          sku: p.sku ?? '',
          produto: p.name,
          marca: p.brand ?? '',
          preco: money(p.price),
          preco_de: p.compare_at ? money(p.compare_at) : '',
          ativo: p.active ? 'sim' : 'não',
          destaque: p.featured ? 'sim' : 'não',
          estoque: p.product_variants.reduce((a, v) => a + v.stock, 0),
        })),
    },
    {
      id: 'movimentacoes',
      title: 'Movimentações de estoque',
      text: 'Entradas, saídas, vendas e cancelamentos no período.',
      fn: async () =>
        (await db.select<Json & { products: { name: string } | null }>('stock_movements', `select=created_at,delta,balance,reason,note,products(name)&order=created_at&${range}`)).rows.map((m) => ({
          data: dateTime(m.created_at as string),
          produto: m.products?.name ?? '',
          motivo: m.reason,
          quantidade: m.delta,
          saldo: m.balance,
          observacao: m.note ?? '',
        })),
    },
    {
      id: 'clientes',
      title: 'Clientes',
      text: 'Clientes com e sem cadastro, total gasto e consentimento para ofertas.',
      fn: async () =>
        ((await rpc<Json[] | null>('admin_customers', { p_search: '' })) ?? []).map((c) => ({
          nome: c.name,
          email: c.email ?? '',
          whatsapp: c.phone ?? '',
          conta: c.registered ? 'sim' : 'não',
          aceita_ofertas: c.marketing_opt_in ? 'sim' : 'não',
          pedidos: c.orders,
          total_gasto: money(c.spent),
          ultimo_pedido: dateTime(c.last_order as string),
        })),
    },
    {
      id: 'cupons',
      title: 'Cupons',
      text: 'Uso e desconto concedido por cupom no período.',
      fn: async () => {
        const rows = (await db.select<Json>('orders', `select=coupon_code,coupon_discount,total&coupon_code=not.is.null&status=neq.cancelado&${range}`)).rows
        const m = new Map<string, { usos: number; desconto: number; vendas: number }>()
        rows.forEach((r) => {
          const k = r.coupon_code as string
          const x = m.get(k) ?? { usos: 0, desconto: 0, vendas: 0 }
          x.usos++
          x.desconto += Number(r.coupon_discount)
          x.vendas += Number(r.total)
          m.set(k, x)
        })
        return Array.from(m.entries()).map(([k, v]) => ({ cupom: k, usos: v.usos, desconto_total: money(v.desconto), vendas_com_cupom: money(v.vendas) }))
      },
    },
  ]

  return (
    <>
      <PageHead title="Relatórios" text="Arquivos CSV que abrem no Excel ou no Google Planilhas." />
      <div className="ad-toolbar">
        <div className="ad-dates">
          <label>
            De <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
          </label>
          <label>
            até <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
          </label>
        </div>
      </div>
      <ul className="ad-reports">
        {reports.map((r) => (
          <li key={r.id} className="ad-card">
            <div>
              <h2>{r.title}</h2>
              <p className="muted">{r.text}</p>
            </div>
            <button type="button" className="btn btn-ghost btn-sm" disabled={!!busy} onClick={() => run(r.id, r.fn)}>
              <Icon name="download" size={16} /> {busy === r.id ? 'Gerando…' : 'Baixar CSV'}
            </button>
          </li>
        ))}
      </ul>
      <p className="muted small">Valores em reais com vírgula. Para o resumo do período (vendas por dia, pagamento e cupons), use a Visão geral.</p>
    </>
  )
}
