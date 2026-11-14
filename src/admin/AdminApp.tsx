import { useEffect, useState, type FormEvent } from 'react'
import { Link, NavLink, useLocation, useNavigate } from '../lib/router'
import { useAuth, ROLE_LABEL } from '../context/AuthContext'
import { useCatalog } from '../context/CatalogContext'
import { auth, errorMessage } from '../lib/api'
import { Icon, type IconName } from '../components/ui/Icon'
import { Logo } from '../components/ui/Logo'
import { Dashboard } from './Dashboard'
import { OrdersAdmin } from './OrdersAdmin'
import { ProductsAdmin } from './ProductsAdmin'
import { StockAdmin } from './StockAdmin'
import { CustomersAdmin } from './CustomersAdmin'
import { CouponsAdmin, ContentAdmin, ReviewsAdmin, RequestsAdmin, WaitingAdmin } from './MarketingAdmin'
import { ReportsAdmin, SettingsAdmin, TeamAdmin } from './SettingsAdmin'

type Level = 'staff' | 'manager' | 'admin'
const NAV: { id: string; label: string; icon: IconName; level: Level }[] = [
  { id: '', label: 'Visão geral', icon: 'chart', level: 'staff' },
  { id: 'pedidos', label: 'Pedidos', icon: 'receipt', level: 'staff' },
  { id: 'produtos', label: 'Produtos', icon: 'box', level: 'manager' },
  { id: 'estoque', label: 'Estoque', icon: 'package', level: 'manager' },
  { id: 'clientes', label: 'Clientes', icon: 'users', level: 'staff' },
  { id: 'solicitacoes', label: 'Trocas e suporte', icon: 'returns', level: 'staff' },
  { id: 'avaliacoes', label: 'Avaliações', icon: 'star', level: 'staff' },
  { id: 'espera', label: 'Avisos e carrinhos', icon: 'bell', level: 'staff' },
  { id: 'cupons', label: 'Cupons', icon: 'ticket', level: 'manager' },
  { id: 'conteudo', label: 'Página inicial', icon: 'image', level: 'manager' },
  { id: 'relatorios', label: 'Relatórios', icon: 'download', level: 'manager' },
  { id: 'configuracoes', label: 'Configurações', icon: 'settings', level: 'admin' },
  { id: 'equipe', label: 'Equipe e registro', icon: 'lock', level: 'admin' },
]

function AdminLogin() {
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await auth.signIn(email, pass)
    } catch (e2) {
      setErr(errorMessage(e2))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="ad-gate">
      <form className="auth-card" onSubmit={submit} noValidate>
        <Logo />
        <h1>Painel da loja</h1>
        <p className="muted">Entre com a conta da equipe.</p>
        <div className="field">
          <label htmlFor="ad-email">E-mail</label>
          <input id="ad-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" />
        </div>
        <div className="field">
          <label htmlFor="ad-pass">Senha</label>
          <input id="ad-pass" type="password" value={pass} onChange={(e) => setPass(e.target.value)} autoComplete="current-password" />
        </div>
        {err && (
          <p className="form-error" role="alert">
            <Icon name="alert" size={18} />
            {err}
          </p>
        )}
        <button type="submit" className="btn btn-primary btn-block" disabled={busy}>
          {busy ? 'Entrando…' : 'Entrar'}
        </button>
        <Link to="/conta?modo=recuperar" className="link-btn">
          Esqueci a senha
        </Link>
        <Link to="/" className="link-btn">
          Voltar para a loja
        </Link>
      </form>
    </div>
  )
}

export default function AdminApp() {
  const { user, profile, loading, isStaff, isManager, isAdmin, signOut } = useAuth()
  const { reload } = useCatalog()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [menu, setMenu] = useState(false)
  const parts = pathname.replace(/^\/admin\/?/, '').split('/').filter(Boolean)
  const section = parts[0] ?? ''
  const id = parts[1] ? decodeURIComponent(parts[1]) : undefined

  useEffect(() => {
    document.title = 'Painel | Techcell'
    let m = document.head.querySelector<HTMLMetaElement>('meta[name="robots"]')
    if (!m) {
      m = document.createElement('meta')
      m.name = 'robots'
      document.head.appendChild(m)
    }
    m.content = 'noindex, nofollow'
  }, [pathname])

  useEffect(() => setMenu(false), [pathname])

  if (!user) return <AdminLogin />
  if (loading && !profile)
    return (
      <div className="ad-gate">
        <p className="muted">Carregando o painel…</p>
      </div>
    )
  if (!isStaff)
    return (
      <div className="ad-gate">
        <div className="auth-card">
          <Logo />
          <h1>Sem acesso ao painel</h1>
          <p className="muted">
            A conta {user.email} é de cliente. Peça a um administrador para liberar o acesso. Se você é o dono da loja e tem o código de ativação, use-o em{' '}
            <Link to="/conta/dados">Meus dados</Link>.
          </p>
          <div className="row-actions">
            <Link to="/" className="btn btn-dark">
              Ir para a loja
            </Link>
            <button type="button" className="btn btn-ghost" onClick={() => signOut()}>
              Sair
            </button>
          </div>
        </div>
      </div>
    )

  const can = (l: Level) => l === 'staff' || (l === 'manager' && isManager) || (l === 'admin' && isAdmin)
  const items = NAV.filter((n) => can(n.level))
  const current = items.find((n) => n.id === section)

  let body
  if (!current) body = <p className="ad-empty">Esta seção não existe ou seu perfil não tem acesso a ela.</p>
  else if (section === '') body = <Dashboard />
  else if (section === 'pedidos') body = <OrdersAdmin id={id} />
  else if (section === 'produtos') body = <ProductsAdmin id={id} onSaved={reload} />
  else if (section === 'estoque') body = <StockAdmin />
  else if (section === 'clientes') body = <CustomersAdmin />
  else if (section === 'solicitacoes') body = <RequestsAdmin />
  else if (section === 'avaliacoes') body = <ReviewsAdmin />
  else if (section === 'espera') body = <WaitingAdmin />
  else if (section === 'cupons') body = <CouponsAdmin />
  else if (section === 'conteudo') body = <ContentAdmin onSaved={reload} />
  else if (section === 'relatorios') body = <ReportsAdmin />
  else if (section === 'configuracoes') body = <SettingsAdmin onSaved={reload} />
  else body = <TeamAdmin />

  return (
    <div className={`ad ${menu ? 'ad-menu-open' : ''}`}>
      <aside className="ad-side" aria-label="Menu do painel">
        <div className="ad-brand">
          <Link to="/admin" aria-label="Painel">
            <Logo size={30} />
          </Link>
          <span>Painel</span>
        </div>
        <nav className="ad-nav">
          {items.map((n) => (
            <NavLink key={n.id} to={n.id ? `/admin/${n.id}` : '/admin'} end={!n.id}>
              <Icon name={n.icon} size={18} />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="ad-side-foot">
          <div className="ad-me">
            <strong>{profile?.full_name || user.email}</strong>
            <small>{ROLE_LABEL[profile!.role]}</small>
          </div>
          <a href="/" target="_blank" rel="noopener" className="btn btn-ghost-dark btn-sm btn-block">
            <Icon name="external" size={16} /> Ver a loja
          </a>
          <button type="button" className="btn btn-ghost-dark btn-sm btn-block" onClick={() => signOut().then(() => navigate('/'))}>
            <Icon name="logout" size={16} /> Sair
          </button>
        </div>
      </aside>
      <div className="ad-scrim" onClick={() => setMenu(false)} aria-hidden="true" />
      <div className="ad-main">
        <header className="ad-top">
          <button type="button" className="icon-btn ad-burger" aria-label="Abrir menu do painel" onClick={() => setMenu(true)}>
            <Icon name="menu" size={22} />
          </button>
          <strong>{current?.label ?? 'Painel'}</strong>
        </header>
        <main className="ad-content" id="conteudo" tabIndex={-1}>
          {body}
        </main>
      </div>
    </div>
  )
}
