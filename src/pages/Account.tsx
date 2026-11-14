import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, NavLink, useNavigate, useSearchParams } from '../lib/router'
import { useSeo } from '../lib/hooks'
import { auth, db, eq, errorMessage, rpc } from '../lib/api'
import { useAuth, ROLE_LABEL } from '../context/AuthContext'
import { useToast, useWishlist } from '../context/StoreContext'
import { getProductById, type Product } from '../data/products'
import { money } from '../lib/commerce'
import { isValidCpf, isValidEmail, isValidPhone, lookupCep, maskCep, maskCpf, maskPhone, onlyDigits } from '../lib/masks'
import { waLink } from '../lib/whatsapp'
import { Breadcrumbs, EmptyState } from '../components/ui/Primitives'
import { Icon, type IconName } from '../components/ui/Icon'
import { ProductGrid } from '../components/product/ProductParts'
import { OrderView, StatusPill, fmtDate, type OrderDetail } from './Orders'
import { STORE } from '../config/store'

/* ===================================================================
   Entrar, criar conta e recuperar senha
   =================================================================== */
function AuthPanel() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [mode, setMode] = useState<'entrar' | 'criar' | 'recuperar'>(params.get('modo') === 'criar' ? 'criar' : 'entrar')
  const [form, setForm] = useState({ name: '', phone: '', email: '', password: '', marketing: false, terms: false })
  const [state, setState] = useState<{ s: 'idle' | 'sending' | 'done' | 'error'; msg?: string }>({ s: 'idle' })
  const set = (k: keyof typeof form, v: string | boolean) => setForm((f) => ({ ...f, [k]: v }))
  const back = params.get('voltar')

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!isValidEmail(form.email)) return setState({ s: 'error', msg: 'Digite um e-mail válido.' })
    if (mode !== 'recuperar' && form.password.length < 8) return setState({ s: 'error', msg: 'A senha precisa ter pelo menos 8 caracteres.' })
    if (mode === 'criar') {
      if (form.name.trim().split(/\s+/).length < 2) return setState({ s: 'error', msg: 'Escreva nome e sobrenome.' })
      if (!isValidPhone(form.phone)) return setState({ s: 'error', msg: 'Informe o WhatsApp com DDD.' })
      if (!form.terms) return setState({ s: 'error', msg: 'Aceite os termos de uso e a política de privacidade para criar a conta.' })
    }
    setState({ s: 'sending' })
    try {
      if (mode === 'entrar') {
        await auth.signIn(form.email, form.password)
        navigate(back && back.startsWith('/') ? back : '/conta')
      } else if (mode === 'criar') {
        const active = await auth.signUp({ email: form.email, password: form.password, name: form.name, phone: form.phone, marketing: form.marketing })
        if (active) navigate(back && back.startsWith('/') ? back : '/conta')
        else setState({ s: 'done', msg: `Enviamos um link de confirmação para ${form.email}. Abra o e-mail e toque no link para ativar a conta.` })
      } else {
        await auth.recover(form.email)
        setState({ s: 'done', msg: `Se existir uma conta com ${form.email}, você vai receber um link para criar uma senha nova.` })
      }
    } catch (err) {
      setState({ s: 'error', msg: errorMessage(err) })
    }
  }

  const titles = { entrar: 'Entrar na sua conta', criar: 'Criar conta', recuperar: 'Recuperar senha' }
  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="auth-tabs" role="tablist">
          <button type="button" role="tab" aria-selected={mode === 'entrar'} className={mode === 'entrar' ? 'is-on' : ''} onClick={() => { setMode('entrar'); setState({ s: 'idle' }) }}>
            Entrar
          </button>
          <button type="button" role="tab" aria-selected={mode === 'criar'} className={mode === 'criar' ? 'is-on' : ''} onClick={() => { setMode('criar'); setState({ s: 'idle' }) }}>
            Criar conta
          </button>
        </div>
        <h1>{titles[mode]}</h1>
        {state.s === 'done' ? (
          <div className="note-box note-ok" role="status">
            <Icon name="mail" size={20} />
            <p>{state.msg}</p>
          </div>
        ) : (
          <form className="auth-form" onSubmit={submit} noValidate>
            {mode === 'criar' && (
              <>
                <div className="field">
                  <label htmlFor="au-name">Nome completo</label>
                  <input id="au-name" value={form.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" />
                </div>
                <div className="field">
                  <label htmlFor="au-phone">WhatsApp</label>
                  <input id="au-phone" value={form.phone} onChange={(e) => set('phone', maskPhone(e.target.value))} inputMode="numeric" autoComplete="tel-national" placeholder="(00) 00000-0000" />
                </div>
              </>
            )}
            <div className="field">
              <label htmlFor="au-email">E-mail</label>
              <input id="au-email" type="email" value={form.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" inputMode="email" />
            </div>
            {mode !== 'recuperar' && (
              <div className="field">
                <label htmlFor="au-pass">Senha</label>
                <input
                  id="au-pass"
                  type="password"
                  value={form.password}
                  onChange={(e) => set('password', e.target.value)}
                  autoComplete={mode === 'criar' ? 'new-password' : 'current-password'}
                  minLength={8}
                />
                {mode === 'criar' && <p className="field-hint">Pelo menos 8 caracteres, com letras e números.</p>}
              </div>
            )}
            {mode === 'criar' && (
              <>
                <label className="check">
                  <input type="checkbox" checked={form.terms} onChange={(e) => set('terms', e.target.checked)} />
                  <span>
                    Li e aceito os <Link to="/termos-de-uso">termos de uso</Link> e a <Link to="/politica-de-privacidade">política de privacidade</Link>.
                  </span>
                </label>
                <label className="check">
                  <input type="checkbox" checked={form.marketing} onChange={(e) => set('marketing', e.target.checked)} />
                  <span>Quero receber ofertas e novidades por e-mail e WhatsApp (opcional, cancele quando quiser).</span>
                </label>
              </>
            )}
            {state.s === 'error' && (
              <p className="form-error" role="alert">
                <Icon name="alert" size={18} />
                {state.msg}
              </p>
            )}
            <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={state.s === 'sending'}>
              {state.s === 'sending' ? 'Aguarde…' : mode === 'entrar' ? 'Entrar' : mode === 'criar' ? 'Criar conta' : 'Enviar link'}
            </button>
          </form>
        )}
        <div className="auth-foot">
          {mode === 'entrar' && (
            <button type="button" className="link-btn" onClick={() => { setMode('recuperar'); setState({ s: 'idle' }) }}>
              Esqueci minha senha
            </button>
          )}
          {mode === 'recuperar' && (
            <button type="button" className="link-btn" onClick={() => { setMode('entrar'); setState({ s: 'idle' }) }}>
              Voltar para entrar
            </button>
          )}
          <Link to="/acompanhar" className="link-btn">
            Acompanhar pedido sem conta
          </Link>
        </div>
      </div>
      <ul className="auth-perks">
        <li>
          <Icon name="receipt" size={22} />
          <span>
            <strong>Pedidos e rastreio</strong> num lugar só
          </span>
        </li>
        <li>
          <Icon name="pin" size={22} />
          <span>
            <strong>Endereços salvos</strong> para comprar mais rápido
          </span>
        </li>
        <li>
          <Icon name="heart" size={22} />
          <span>
            <strong>Favoritos</strong> em qualquer aparelho
          </span>
        </li>
        <li>
          <Icon name="returns" size={22} />
          <span>
            <strong>Trocas e devoluções</strong> pedidas pela conta
          </span>
        </li>
      </ul>
    </div>
  )
}

/* ===================================================================
   Nova senha (link de recuperação)
   =================================================================== */
export function NewPassword() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [pass, setPass] = useState('')
  const [pass2, setPass2] = useState('')
  const [state, setState] = useState<{ s: 'idle' | 'sending' | 'error'; msg?: string }>({ s: 'idle' })
  const { notify } = useToast()
  useSeo({ title: 'Nova senha', noindex: true })

  useEffect(() => {
    auth.consumeRedirect().then((r) => r.error && setState({ s: 'error', msg: r.error }))
  }, [])

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (pass.length < 8) return setState({ s: 'error', msg: 'A senha precisa ter pelo menos 8 caracteres.' })
    if (pass !== pass2) return setState({ s: 'error', msg: 'As duas senhas não são iguais.' })
    setState({ s: 'sending' })
    try {
      await auth.updatePassword(pass)
      notify({ title: 'Senha alterada', description: 'Use a nova senha nas próximas vezes.' })
      navigate('/conta')
    } catch (err) {
      setState({ s: 'error', msg: errorMessage(err) })
    }
  }

  return (
    <div className="page">
      <div className="container">
        <div className="auth-wrap auth-single">
          <div className="auth-card">
            <h1>Criar nova senha</h1>
            {!user ? (
              <>
                <p className="muted">{state.msg || 'Abra o link que enviamos por e-mail para criar uma senha nova.'}</p>
                <Link to="/conta" className="btn btn-dark">
                  Ir para entrar
                </Link>
              </>
            ) : (
              <form className="auth-form" onSubmit={submit} noValidate>
                <div className="field">
                  <label htmlFor="np-1">Nova senha</label>
                  <input id="np-1" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
                </div>
                <div className="field">
                  <label htmlFor="np-2">Repita a senha</label>
                  <input id="np-2" type="password" value={pass2} onChange={(e) => setPass2(e.target.value)} autoComplete="new-password" />
                </div>
                {state.s === 'error' && (
                  <p className="form-error" role="alert">
                    <Icon name="alert" size={18} />
                    {state.msg}
                  </p>
                )}
                <button type="submit" className="btn btn-primary btn-block" disabled={state.s === 'sending'}>
                  {state.s === 'sending' ? 'Salvando…' : 'Salvar nova senha'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

/* ===================================================================
   Área do cliente
   =================================================================== */
const SECTIONS: { id: string; label: string; icon: IconName }[] = [
  { id: '', label: 'Resumo', icon: 'home' },
  { id: 'pedidos', label: 'Meus pedidos', icon: 'receipt' },
  { id: 'enderecos', label: 'Endereços', icon: 'pin' },
  { id: 'favoritos', label: 'Favoritos', icon: 'heart' },
  { id: 'avaliacoes', label: 'Avaliações', icon: 'star' },
  { id: 'solicitacoes', label: 'Trocas e suporte', icon: 'returns' },
  { id: 'dados', label: 'Meus dados', icon: 'user' },
  { id: 'privacidade', label: 'Privacidade', icon: 'shield' },
]

export function Account({ section = '', order }: { section?: string; order?: string }) {
  const { user, profile, loading, isStaff, signOut } = useAuth()
  const navigate = useNavigate()
  const [redirect, setRedirect] = useState<string | null>(null)
  useSeo({ title: user ? 'Minha conta' : 'Entrar', noindex: true })

  useEffect(() => {
    auth.consumeRedirect().then((r) => {
      if (r.type === 'recovery') navigate('/conta/nova-senha', { replace: true })
      else if (r.type === 'signup' || r.type === 'email_change') setRedirect('Conta confirmada. Boas compras!')
      else if (r.error) setRedirect(r.error)
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!user) {
    return (
      <div className="page">
        <div className="container">
          <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Minha conta' }]} />
          {redirect && (
            <div className="note-box" role="status">
              <Icon name="info" size={18} />
              <p>{redirect}</p>
            </div>
          )}
          <AuthPanel />
        </div>
      </div>
    )
  }

  const current = SECTIONS.find((s) => s.id === section) ?? SECTIONS[0]
  const first = (profile?.full_name || user.email).split(/[\s@]/)[0]

  return (
    <div className="page account-page">
      <div className="container">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Minha conta', to: '/conta' }, ...(current.id ? [{ label: current.label }] : [])]} />
        {redirect && (
          <div className="note-box note-ok" role="status">
            <Icon name="check" size={18} />
            <p>{redirect}</p>
          </div>
        )}
        <div className="account-layout">
          <aside className="account-nav" aria-label="Seções da conta">
            <div className="account-hello">
              <span className="account-avatar" aria-hidden="true">
                {first.charAt(0).toUpperCase()}
              </span>
              <div>
                <strong>Olá, {first}</strong>
                <small>{user.email}</small>
              </div>
            </div>
            <nav>
              {SECTIONS.map((s) => (
                <NavLink key={s.id} to={s.id ? `/conta/${s.id}` : '/conta'} end={!s.id}>
                  <Icon name={s.icon} size={18} />
                  {s.label}
                </NavLink>
              ))}
              {isStaff && (
                <Link to="/admin" className="account-admin">
                  <Icon name="settings" size={18} />
                  Painel da loja ({ROLE_LABEL[profile!.role]})
                </Link>
              )}
              <button type="button" onClick={() => signOut().then(() => navigate('/'))}>
                <Icon name="logout" size={18} />
                Sair
              </button>
            </nav>
          </aside>
          <section className="account-main" aria-labelledby="acc-title">
            {loading && !profile ? (
              <p className="muted">Carregando sua conta…</p>
            ) : current.id === 'pedidos' ? (
              order ? <OrderDetailSection number={order} /> : <OrdersSection />
            ) : current.id === 'enderecos' ? (
              <AddressesSection />
            ) : current.id === 'favoritos' ? (
              <FavoritesSection />
            ) : current.id === 'avaliacoes' ? (
              <ReviewsSection />
            ) : current.id === 'solicitacoes' ? (
              <RequestsSection />
            ) : current.id === 'dados' ? (
              <ProfileSection />
            ) : current.id === 'privacidade' ? (
              <PrivacySection />
            ) : (
              <OverviewSection />
            )}
          </section>
        </div>
      </div>
    </div>
  )
}

/* ---------- utilitário de carregamento ---------- */
function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const run = useCallback(() => {
    setState((s) => ({ ...s, loading: true, error: null }))
    fn()
      .then((data) => setState({ data, error: null, loading: false }))
      .catch((e) => setState({ data: null, error: errorMessage(e), loading: false }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(run, [run])
  return { ...state, reload: run }
}

function SectionTitle({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <header className="account-head">
      <div>
        <h1 id="acc-title">{title}</h1>
        {text && <p className="muted">{text}</p>}
      </div>
      {action}
    </header>
  )
}

function LoadState({ loading, error, reload }: { loading: boolean; error: string | null; reload: () => void }) {
  if (loading) return <div className="skeleton-list" aria-busy="true"><span /><span /><span /></div>
  if (error)
    return (
      <div className="form-error" role="alert">
        <Icon name="alert" size={18} />
        {error}{' '}
        <button type="button" className="link-btn" onClick={reload}>
          Tentar de novo
        </button>
      </div>
    )
  return null
}

interface OrderRow {
  id: string
  number: string
  status: string
  payment_status: string
  total: number
  created_at: string
  delivery_method: string
  order_items: { image: string | null; qty: number }[]
}

/* ---------- resumo ---------- */
function OverviewSection() {
  const { profile, notifications } = useAuth()
  const wishlist = useWishlist()
  const orders = useLoad(() => db.select<OrderRow>('orders', 'select=id,number,status,payment_status,total,created_at,delivery_method,order_items(image,qty)&order=created_at.desc&limit=3').then((r) => r.rows))
  const missing = [!profile?.phone && 'WhatsApp', !profile?.cpf && 'CPF para nota fiscal'].filter(Boolean)
  return (
    <>
      <SectionTitle title="Minha conta" text="Acompanhe pedidos, endereços e solicitações." />
      <div className="account-tiles">
        <Link to="/conta/pedidos" className="account-tile">
          <Icon name="receipt" size={22} />
          <strong>Pedidos</strong>
          <span>Andamento, rastreio e histórico</span>
        </Link>
        <Link to="/conta/enderecos" className="account-tile">
          <Icon name="pin" size={22} />
          <strong>Endereços</strong>
          <span>Para preencher o checkout</span>
        </Link>
        <Link to="/conta/favoritos" className="account-tile">
          <Icon name="heart" size={22} />
          <strong>Favoritos</strong>
          <span>{wishlist.ids.length} produto(s) salvos</span>
        </Link>
        <Link to="/conta/solicitacoes" className="account-tile">
          <Icon name="returns" size={22} />
          <strong>Trocas e suporte</strong>
          <span>Devolução, troca e dúvidas</span>
        </Link>
      </div>
      {missing.length > 0 && (
        <div className="note-box">
          <Icon name="info" size={18} />
          <p>
            Complete seu cadastro ({missing.join(' e ')}) para finalizar compras mais rápido. <Link to="/conta/dados">Completar dados</Link>
          </p>
        </div>
      )}
      <h2 className="sub-title">Últimos pedidos</h2>
      <LoadState {...orders} />
      {orders.data && (orders.data.length ? <OrderList rows={orders.data} /> : <p className="muted">Você ainda não fez pedidos com esta conta.</p>)}
      {notifications.length > 0 && (
        <>
          <h2 className="sub-title">Avisos recentes</h2>
          <ul className="notice-list">
            {notifications.slice(0, 5).map((n) => (
              <li key={n.id} className={n.read_at ? '' : 'is-unread'}>
                <strong>{n.title}</strong>
                {n.body && <span>{n.body}</span>}
                <time>{fmtDate(n.created_at)}</time>
                {n.link && <Link to={n.link}>Ver</Link>}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function OrderList({ rows }: { rows: OrderRow[] }) {
  return (
    <ul className="acc-orders">
      {rows.map((o) => (
        <li key={o.id}>
          <Link to={`/conta/pedidos/${o.number}`}>
            <span className="acc-orders-thumbs" aria-hidden="true">
              {o.order_items.slice(0, 3).map((i, k) => i.image && <img key={k} src={i.image} alt="" width={44} height={44} />)}
            </span>
            <span className="acc-orders-main">
              <strong>Pedido {o.number}</strong>
              <small>{fmtDate(o.created_at)}</small>
            </span>
            <StatusPill status={o.status} />
            <strong className="acc-orders-total">{money(Number(o.total))}</strong>
            <Icon name="chevronRight" size={18} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

/* ---------- pedidos ---------- */
function OrdersSection() {
  const [filter, setFilter] = useState<'todos' | 'andamento' | 'concluidos' | 'cancelados'>('todos')
  const orders = useLoad(() => db.select<OrderRow>('orders', 'select=id,number,status,payment_status,total,created_at,delivery_method,order_items(image,qty)&order=created_at.desc&limit=100').then((r) => r.rows))
  const list = (orders.data ?? []).filter((o) =>
    filter === 'todos'
      ? true
      : filter === 'andamento'
        ? ['novo', 'confirmado', 'pago', 'separacao', 'enviado', 'devolucao_solicitada'].includes(o.status)
        : filter === 'concluidos'
          ? o.status === 'entregue'
          : ['cancelado', 'devolvido'].includes(o.status),
  )
  return (
    <>
      <SectionTitle title="Meus pedidos" text="Pedidos feitos com esta conta. Para compras sem login, use Acompanhar pedido." />
      <div className="chip-row" role="group" aria-label="Filtrar pedidos">
        {(['todos', 'andamento', 'concluidos', 'cancelados'] as const).map((f) => (
          <button key={f} type="button" className={`chip ${filter === f ? 'is-on' : ''}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {f === 'todos' ? 'Todos' : f === 'andamento' ? 'Em andamento' : f === 'concluidos' ? 'Entregues' : 'Cancelados'}
          </button>
        ))}
      </div>
      <LoadState {...orders} />
      {orders.data &&
        (list.length ? (
          <OrderList rows={list} />
        ) : (
          <EmptyState icon="receipt" title="Nenhum pedido aqui" text="Quando você comprar logado, o pedido aparece nesta lista.">
            <Link to="/loja" className="btn btn-primary">
              Ver produtos
            </Link>
          </EmptyState>
        ))}
    </>
  )
}

interface OrderFull extends Omit<OrderDetail, 'items' | 'events'> {
  id: string
  address: { street: string; number: string; complement?: string | null; district: string; city: string; state: string; cep: string } | null
  order_items: OrderDetail['items']
  order_events: OrderDetail['events']
}

function OrderDetailSection({ number }: { number: string }) {
  const { notify } = useToast()
  const [form, setForm] = useState<{ kind: string; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const res = useLoad(
    () =>
      db
        .select<OrderFull>('orders', `select=*,order_items(name,slug,image,qty,unit_price,line_total,color,storage,device_label),order_events(status,note,created_at)&${eq('number', number)}`)
        .then((r) => r.rows[0] ?? null),
    [number],
  )
  const o = res.data

  const send = async (e: FormEvent) => {
    e.preventDefault()
    if (!o || !form) return
    setBusy(true)
    setErr('')
    try {
      if (form.kind === 'cancelar') {
        await rpc('customer_cancel_order', { p_order: o.id, p_reason: form.message })
        notify({ title: 'Pedido cancelado', description: 'Os itens voltaram ao estoque.' })
      } else {
        await rpc('create_order_request', { p_order: o.id, p_kind: form.kind, p_message: form.message })
        notify({ title: 'Solicitação enviada', description: 'Respondemos pela conta e pelo WhatsApp.' })
      }
      setForm(null)
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <SectionTitle
        title={`Pedido ${number}`}
        action={
          <Link to="/conta/pedidos" className="btn btn-ghost btn-sm">
            <Icon name="arrowLeft" size={16} /> Todos os pedidos
          </Link>
        }
      />
      <LoadState {...res} />
      {!res.loading && !res.error && !o && <p className="muted">Pedido não encontrado nesta conta.</p>}
      {o && (
        <OrderView
          order={{
            ...o,
            items: [...o.order_items],
            events: [...o.order_events].sort((a, b) => a.created_at.localeCompare(b.created_at)),
            address_text: o.address ? `${o.address.street}, ${o.address.number}${o.address.complement ? `, ${o.address.complement}` : ''} – ${o.address.district}, ${o.address.city}/${o.address.state}` : null,
          }}
          actions={
            <>
              <a className="btn btn-dark btn-sm" href={waLink(`Olá, ${STORE.name}! Quero falar sobre o pedido ${o.number}.`)} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={16} /> Falar com a loja
              </a>
              {o.status === 'novo' && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ kind: 'cancelar', message: '' })}>
                  Cancelar pedido
                </button>
              )}
              {['confirmado', 'pago', 'separacao'].includes(o.status) && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ kind: 'cancelamento', message: '' })}>
                  Pedir cancelamento
                </button>
              )}
              {['enviado', 'entregue'].includes(o.status) && (
                <>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ kind: 'devolucao', message: '' })}>
                    Devolver
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ kind: 'troca', message: '' })}>
                    Trocar
                  </button>
                </>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ kind: 'suporte', message: '' })}>
                Pedir ajuda
              </button>
            </>
          }
        />
      )}
      {o && form && (
        <form className="request-form" onSubmit={send}>
          <h2 className="sub-title">
            {form.kind === 'cancelar'
              ? 'Cancelar o pedido'
              : form.kind === 'devolucao'
                ? 'Devolução'
                : form.kind === 'troca'
                  ? 'Troca'
                  : form.kind === 'cancelamento'
                    ? 'Pedido de cancelamento'
                    : 'Ajuda com o pedido'}
          </h2>
          {form.kind === 'devolucao' && (
            <p className="muted">Você tem {STORE.returnDays} dias depois de receber para desistir, sem custo. Enviamos as instruções de postagem.</p>
          )}
          <div className="field">
            <label htmlFor="rq-msg">{form.kind === 'cancelar' ? 'Motivo (opcional)' : 'Conte o que aconteceu'}</label>
            <textarea id="rq-msg" rows={4} maxLength={2000} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
          </div>
          {err && (
            <p className="form-error" role="alert">
              <Icon name="alert" size={18} />
              {err}
            </p>
          )}
          <div className="row-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || (form.kind !== 'cancelar' && form.message.trim().length < 3)}>
              {busy ? 'Enviando…' : form.kind === 'cancelar' ? 'Confirmar cancelamento' : 'Enviar solicitação'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setForm(null)}>
              Voltar
            </button>
          </div>
        </form>
      )}
    </>
  )
}

/* ---------- endereços ---------- */
interface Address {
  id?: string
  label: string
  cep: string
  street: string
  number: string
  complement: string | null
  district: string
  city: string
  state: string
  is_default: boolean
}
const EMPTY_ADDR: Address = { label: 'Casa', cep: '', street: '', number: '', complement: '', district: '', city: '', state: '', is_default: false }

function AddressesSection() {
  const { user } = useAuth()
  const { notify } = useToast()
  const list = useLoad(() => db.select<Address>('addresses', 'select=*&order=is_default.desc,created_at.desc').then((r) => r.rows))
  const [edit, setEdit] = useState<Address | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!edit || !user) return
    if (onlyDigits(edit.cep).length !== 8 || !edit.street || !edit.number || !edit.district || !edit.city || edit.state.length !== 2)
      return setErr('Preencha CEP, rua, número, bairro, cidade e estado.')
    setBusy(true)
    setErr('')
    const row = { ...edit, cep: onlyDigits(edit.cep), state: edit.state.toUpperCase(), complement: edit.complement || null }
    try {
      if (row.is_default) await db.update('addresses', `${eq('user_id', user.id)}&is_default=is.true`, { is_default: false })
      if (row.id) await db.update('addresses', eq('id', row.id), { ...row, id: undefined })
      else await db.insert('addresses', { ...row, id: undefined, is_default: row.is_default || !(list.data ?? []).length })
      setEdit(null)
      notify({ title: 'Endereço salvo' })
      list.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }

  const remove = async (a: Address) => {
    try {
      await db.remove('addresses', eq('id', a.id!))
      list.reload()
    } catch (e) {
      notify({ title: 'Não foi possível remover', description: errorMessage(e), tone: 'error' })
    }
  }

  const fillCep = async (cep: string) => {
    setEdit((x) => x && { ...x, cep: maskCep(cep) })
    if (onlyDigits(cep).length !== 8) return
    try {
      const r = await lookupCep(cep)
      if (r) setEdit((x) => x && { ...x, street: r.street || x.street, district: r.district || x.district, city: r.city, state: r.state })
    } catch {
      /* preenche à mão */
    }
  }

  return (
    <>
      <SectionTitle
        title="Endereços"
        text="O endereço principal já vem preenchido no checkout."
        action={
          !edit && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setEdit({ ...EMPTY_ADDR })}>
              <Icon name="plus" size={16} /> Novo endereço
            </button>
          )
        }
      />
      {edit && (
        <form className="panel-form" onSubmit={save} noValidate>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="ad-label">Nome do endereço</label>
              <input id="ad-label" value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} placeholder="Casa, Trabalho…" />
            </div>
            <div className="field">
              <label htmlFor="ad-cep">CEP</label>
              <input id="ad-cep" value={edit.cep} onChange={(e) => fillCep(e.target.value)} inputMode="numeric" />
            </div>
            <div className="field span-2">
              <label htmlFor="ad-street">Rua</label>
              <input id="ad-street" value={edit.street} onChange={(e) => setEdit({ ...edit, street: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ad-number">Número</label>
              <input id="ad-number" value={edit.number} onChange={(e) => setEdit({ ...edit, number: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ad-comp">Complemento</label>
              <input id="ad-comp" value={edit.complement ?? ''} onChange={(e) => setEdit({ ...edit, complement: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ad-district">Bairro</label>
              <input id="ad-district" value={edit.district} onChange={(e) => setEdit({ ...edit, district: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ad-city">Cidade</label>
              <input id="ad-city" value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="ad-state">Estado (UF)</label>
              <input id="ad-state" value={edit.state} maxLength={2} onChange={(e) => setEdit({ ...edit, state: e.target.value.toUpperCase() })} />
            </div>
          </div>
          <label className="check">
            <input type="checkbox" checked={edit.is_default} onChange={(e) => setEdit({ ...edit, is_default: e.target.checked })} />
            <span>Usar como endereço principal</span>
          </label>
          {err && (
            <p className="form-error" role="alert">
              <Icon name="alert" size={18} />
              {err}
            </p>
          )}
          <div className="row-actions">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? 'Salvando…' : 'Salvar endereço'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setEdit(null)}>
              Cancelar
            </button>
          </div>
        </form>
      )}
      <LoadState {...list} />
      {list.data &&
        (list.data.length ? (
          <ul className="addr-list">
            {list.data.map((a) => (
              <li key={a.id}>
                <div>
                  <strong>
                    {a.label} {a.is_default && <span className="tag">Principal</span>}
                  </strong>
                  <p>
                    {a.street}, {a.number}
                    {a.complement ? `, ${a.complement}` : ''} – {a.district}
                    <br />
                    {a.city}/{a.state} – CEP {maskCep(a.cep)}
                  </p>
                </div>
                <div className="row-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit({ ...a, cep: maskCep(a.cep) })}>
                    Editar
                  </button>
                  <button type="button" className="link-btn" onClick={() => remove(a)}>
                    Remover
                  </button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          !edit && <p className="muted">Nenhum endereço salvo ainda.</p>
        ))}
    </>
  )
}

/* ---------- favoritos ---------- */
function FavoritesSection() {
  const wishlist = useWishlist()
  const products = wishlist.ids.map(getProductById).filter(Boolean) as Product[]
  return (
    <>
      <SectionTitle title="Favoritos" text="Ficam salvos na sua conta e aparecem em qualquer aparelho em que você entrar." />
      {products.length ? (
        <ProductGrid products={products} />
      ) : (
        <EmptyState icon="heart" title="Nenhum favorito ainda" text="Toque no coração de um produto para guardar e decidir depois.">
          <Link to="/loja" className="btn btn-primary">
            Ver produtos
          </Link>
        </EmptyState>
      )}
    </>
  )
}

/* ---------- avaliações ---------- */
interface MyReview {
  id: string
  rating: number
  title: string | null
  body: string | null
  status: 'pendente' | 'aprovada' | 'rejeitada'
  reply: string | null
  created_at: string
  products: { name: string; slug: string } | null
}
function ReviewsSection() {
  const { user } = useAuth()
  const res = useLoad(() => db.select<MyReview>('reviews', `select=id,rating,title,body,status,reply,created_at,products(name,slug)&${eq('user_id', user!.id)}&order=created_at.desc`).then((r) => r.rows))
  const label = { pendente: 'Em moderação', aprovada: 'Publicada', rejeitada: 'Não publicada' }
  return (
    <>
      <SectionTitle title="Minhas avaliações" text="Avalie produtos pela página de cada um. Compras confirmadas ganham o selo de compra verificada." />
      <LoadState {...res} />
      {res.data &&
        (res.data.length ? (
          <ul className="my-reviews">
            {res.data.map((r) => (
              <li key={r.id}>
                <div className="my-reviews-top">
                  {r.products ? <Link to={`/produto/${r.products.slug}`}>{r.products.name}</Link> : <span>Produto removido</span>}
                  <span className={`status status-rv-${r.status}`}>{label[r.status]}</span>
                </div>
                <p className="stars-text" aria-label={`${r.rating} de 5`}>
                  {'★'.repeat(r.rating)}
                  <span>{'★'.repeat(5 - r.rating)}</span>
                </p>
                {r.title && <strong>{r.title}</strong>}
                {r.body && <p>{r.body}</p>}
                {r.reply && <p className="review-reply">Resposta da loja: {r.reply}</p>}
                <time>{fmtDate(r.created_at)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Você ainda não avaliou nenhum produto.</p>
        ))}
    </>
  )
}

/* ---------- solicitações ---------- */
interface RequestRow {
  id: string
  kind: string
  message: string
  status: string
  response: string | null
  created_at: string
  orders: { number: string } | null
}
const KIND_LABEL: Record<string, string> = { cancelamento: 'Cancelamento', devolucao: 'Devolução', troca: 'Troca', suporte: 'Suporte' }
const REQ_STATUS: Record<string, string> = { aberta: 'Aberta', em_andamento: 'Em andamento', resolvida: 'Resolvida', recusada: 'Recusada' }

function RequestsSection() {
  const { notify } = useToast()
  const res = useLoad(() => db.select<RequestRow>('order_requests', 'select=id,kind,message,status,response,created_at,orders(number)&order=created_at.desc').then((r) => r.rows))
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const send = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await rpc('create_order_request', { p_order: null, p_kind: 'suporte', p_message: msg })
      setMsg('')
      notify({ title: 'Mensagem enviada', description: 'Respondemos por aqui e pelo WhatsApp.' })
      res.reload()
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }
  return (
    <>
      <SectionTitle title="Trocas e suporte" text="Para trocar ou devolver um produto, abra o pedido em Meus pedidos. Dúvidas gerais podem ser enviadas aqui." />
      <form className="request-form" onSubmit={send}>
        <div className="field">
          <label htmlFor="sp-msg">Nova mensagem para o suporte</label>
          <textarea id="sp-msg" rows={3} maxLength={2000} value={msg} onChange={(e) => setMsg(e.target.value)} />
        </div>
        {err && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={18} />
            {err}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || msg.trim().length < 3}>
          {busy ? 'Enviando…' : 'Enviar'}
        </button>
      </form>
      <LoadState {...res} />
      {res.data &&
        (res.data.length ? (
          <ul className="req-list">
            {res.data.map((r) => (
              <li key={r.id}>
                <div className="req-top">
                  <strong>
                    {KIND_LABEL[r.kind]}
                    {r.orders && ` – pedido ${r.orders.number}`}
                  </strong>
                  <span className={`status status-req-${r.status}`}>{REQ_STATUS[r.status]}</span>
                </div>
                <p>{r.message}</p>
                {r.response && <p className="review-reply">Resposta: {r.response}</p>}
                <time>{fmtDate(r.created_at)}</time>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">Nenhuma solicitação aberta.</p>
        ))}
    </>
  )
}

/* ---------- meus dados ---------- */
function ProfileSection() {
  const { user, profile, refreshProfile } = useAuth()
  const { notify } = useToast()
  const [form, setForm] = useState({
    full_name: profile?.full_name ?? '',
    phone: profile?.phone ? maskPhone(profile.phone) : '',
    cpf: profile?.cpf ? maskCpf(profile.cpf) : '',
  })
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [pass, setPass] = useState('')
  const [passMsg, setPassMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [code, setCode] = useState('')
  const [codeMsg, setCodeMsg] = useState('')

  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (form.full_name.trim().split(/\s+/).length < 2) return setErr('Escreva nome e sobrenome.')
    if (form.phone && !isValidPhone(form.phone)) return setErr('WhatsApp inválido.')
    if (form.cpf && !isValidCpf(form.cpf)) return setErr('CPF inválido.')
    setBusy(true)
    setErr('')
    try {
      await db.update('profiles', eq('id', user!.id), { full_name: form.full_name.trim(), phone: onlyDigits(form.phone) || null, cpf: onlyDigits(form.cpf) || null })
      await refreshProfile()
      notify({ title: 'Dados salvos' })
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }

  const changePass = async (e: FormEvent) => {
    e.preventDefault()
    if (pass.length < 8) return setPassMsg({ ok: false, text: 'A senha precisa ter pelo menos 8 caracteres.' })
    try {
      await auth.updatePassword(pass)
      setPass('')
      setPassMsg({ ok: true, text: 'Senha alterada.' })
    } catch (e2) {
      setPassMsg({ ok: false, text: errorMessage(e2) })
    }
  }

  const claim = async (e: FormEvent) => {
    e.preventDefault()
    try {
      await rpc('claim_admin', { p_code: code.trim().toUpperCase() })
      await refreshProfile()
      setCodeMsg('Pronto! Sua conta agora é administradora. Abra o painel da loja.')
    } catch (e2) {
      setCodeMsg(errorMessage(e2))
    }
  }

  return (
    <>
      <SectionTitle title="Meus dados" text="Usados para preencher o checkout e emitir a nota fiscal." />
      <form className="panel-form" onSubmit={save} noValidate>
        <div className="form-grid">
          <div className="field span-2">
            <label htmlFor="pf-name">Nome completo</label>
            <input id="pf-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} autoComplete="name" />
          </div>
          <div className="field">
            <label htmlFor="pf-phone">WhatsApp</label>
            <input id="pf-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: maskPhone(e.target.value) })} inputMode="numeric" />
          </div>
          <div className="field">
            <label htmlFor="pf-cpf">CPF</label>
            <input id="pf-cpf" value={form.cpf} onChange={(e) => setForm({ ...form, cpf: maskCpf(e.target.value) })} inputMode="numeric" />
          </div>
          <div className="field span-2">
            <label htmlFor="pf-email">E-mail</label>
            <input id="pf-email" value={user!.email} disabled />
          </div>
        </div>
        {err && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={18} />
            {err}
          </p>
        )}
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Salvando…' : 'Salvar dados'}
        </button>
      </form>

      <form className="panel-form" onSubmit={changePass} noValidate>
        <h2 className="sub-title">Trocar senha</h2>
        <div className="field">
          <label htmlFor="pf-pass">Nova senha</label>
          <input id="pf-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="new-password" />
        </div>
        {passMsg && <p className={passMsg.ok ? 'field-ok' : 'field-error'}>{passMsg.text}</p>}
        <button type="submit" className="btn btn-ghost">
          Alterar senha
        </button>
      </form>

      {profile?.role === 'customer' && (
        <details className="panel-form admin-claim">
          <summary>Sou o dono da loja e tenho um código de ativação</summary>
          <form onSubmit={claim}>
            <p className="muted">Use uma única vez para tornar esta conta a administradora do painel.</p>
            <div className="coupon-form">
              <div>
                <input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Código de ativação" aria-label="Código de ativação" autoCapitalize="characters" />
                <button type="submit" className="btn btn-dark btn-sm">
                  Ativar
                </button>
              </div>
            </div>
            {codeMsg && <p className="field-hint">{codeMsg}</p>}
          </form>
        </details>
      )}
    </>
  )
}

/* ---------- privacidade (LGPD) ---------- */
function PrivacySection() {
  const { user, profile, refreshProfile } = useAuth()
  const { notify } = useToast()
  const [busy, setBusy] = useState(false)

  const toggleMarketing = async (v: boolean) => {
    try {
      await db.update('profiles', eq('id', user!.id), { marketing_opt_in: v })
      await refreshProfile()
      notify({ title: v ? 'Você vai receber ofertas' : 'Você não vai mais receber ofertas' })
    } catch (e) {
      notify({ title: 'Não foi possível salvar', description: errorMessage(e), tone: 'error' })
    }
  }

  const download = async () => {
    setBusy(true)
    try {
      const [orders, addresses, reviews, favorites, requests] = await Promise.all([
        db.select('orders', 'select=*,order_items(*),order_events(status,note,created_at)').then((r) => r.rows),
        db.select('addresses', 'select=*').then((r) => r.rows),
        db.select('reviews', `select=*&${eq('user_id', user!.id)}`).then((r) => r.rows),
        db.select('favorites', 'select=*').then((r) => r.rows),
        db.select('order_requests', 'select=*').then((r) => r.rows),
      ])
      const blob = new Blob([JSON.stringify({ exportado_em: new Date().toISOString(), conta: { email: user!.email, ...profile }, pedidos: orders, enderecos: addresses, avaliacoes: reviews, favoritos: favorites, solicitacoes: requests }, null, 2)], { type: 'application/json' })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = `meus-dados-${STORE.name.toLowerCase()}.json`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e) {
      notify({ title: 'Não foi possível exportar', description: errorMessage(e), tone: 'error' })
    } finally {
      setBusy(false)
    }
  }

  const askDeletion = async () => {
    try {
      await rpc('create_order_request', { p_order: null, p_kind: 'suporte', p_message: 'LGPD: peço a exclusão da minha conta e dos meus dados pessoais, mantidos apenas os registros que a lei obriga guardar (notas fiscais).' })
      notify({ title: 'Pedido de exclusão enviado', description: 'Confirmamos em até 15 dias pelo e-mail da conta.' })
    } catch (e) {
      notify({ title: 'Não foi possível enviar', description: errorMessage(e), tone: 'error' })
    }
  }

  return (
    <>
      <SectionTitle title="Privacidade" text="Seus direitos pela Lei Geral de Proteção de Dados." />
      <div className="privacy-list">
        <div className="privacy-item">
          <div>
            <strong>Ofertas e novidades</strong>
            <p className="muted">Receber promoções por e-mail e WhatsApp. Avisos de pedidos continuam chegando.</p>
          </div>
          <label className="switch">
            <input type="checkbox" checked={!!profile?.marketing_opt_in} onChange={(e) => toggleMarketing(e.target.checked)} />
            <span aria-hidden="true" />
            <span className="sr-only">Receber ofertas</span>
          </label>
        </div>
        <div className="privacy-item">
          <div>
            <strong>Baixar meus dados</strong>
            <p className="muted">Arquivo com cadastro, pedidos, endereços, avaliações e solicitações.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={download} disabled={busy}>
            <Icon name="download" size={16} /> {busy ? 'Gerando…' : 'Baixar'}
          </button>
        </div>
        <div className="privacy-item">
          <div>
            <strong>Excluir minha conta</strong>
            <p className="muted">Apagamos seus dados pessoais. Notas fiscais ficam guardadas pelo prazo que a lei exige.</p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={askDeletion}>
            Pedir exclusão
          </button>
        </div>
      </div>
      <p className="muted small">
        Dúvidas sobre seus dados: <Link to="/politica-de-privacidade">política de privacidade</Link>
        {STORE.email && <> ou {STORE.email}</>}.
      </p>
    </>
  )
}
