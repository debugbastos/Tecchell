import { Link } from '../../lib/router'
import { Icon, type IconName } from '../ui/Icon'
import { Logo } from '../ui/Logo'
import { CATEGORIES } from '../../data/categories'
import { STORE, fullAddress, instagramUrl } from '../../config/store'
import { waLink } from '../../lib/whatsapp'

const PAYMENTS = ['Pix', 'Visa', 'Mastercard', 'Elo', 'American Express', 'Hipercard', 'Débito', 'Dinheiro na retirada']

export function TrustBar() {
  const items: { icon: IconName; title: string; text: string }[] = [
    { icon: 'receipt', title: 'Nota fiscal em toda venda', text: 'Garantia válida com a nota' },
    { icon: 'shield', title: `Garantia de ${STORE.warrantyDays} dias`, text: 'Contra defeito de fabricação' },
    { icon: 'whatsapp', title: 'Atendimento de gente', text: 'O pedido fecha com a nossa equipe' },
    { icon: 'store', title: 'Retirada grátis', text: STORE.address.city ? `Na loja em ${STORE.address.city}` : 'Na loja física' },
  ]
  const socials = [
    { key: 'instagram', url: instagramUrl(), icon: 'instagram' as const, label: 'Instagram' },
    { key: 'facebook', url: STORE.social.facebook, icon: 'facebook' as const, label: 'Facebook' },
    { key: 'tiktok', url: STORE.social.tiktok, icon: 'tiktok' as const, label: 'TikTok' },
    { key: 'youtube', url: STORE.social.youtube, icon: 'youtube' as const, label: 'YouTube' },
  ].filter((s) => s.url)
  return (
    <section className="trustbar" aria-label="Por que comprar na Techcell">
      <div className="container trustbar-inner">
        <ul className="trustbar-list">
          {items.map((it) => (
            <li key={it.title}>
              <Icon name={it.icon} size={22} />
              <span>
                <strong>{it.title}</strong>
                {it.text}
              </span>
            </li>
          ))}
        </ul>
        <div className="trustbar-social">
          <span>Siga a {STORE.name}</span>
          <div>
            <a href={waLink()} target="_blank" rel="noopener noreferrer" aria-label="WhatsApp">
              <Icon name="whatsapp" size={18} />
            </a>
            {socials.map((s) => (
              <a key={s.key} href={s.url} target="_blank" rel="noopener noreferrer" aria-label={s.label}>
                <Icon name={s.icon} size={18} />
              </a>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

export function Footer() {
  const year = new Date().getFullYear()
  const address = fullAddress()
  const legal = [STORE.legalName, STORE.cnpj && `CNPJ ${STORE.cnpj}`, address, STORE.email].filter(Boolean).join(' – ')
  return (
    <footer className="footer">
      <TrustBar />
      <div className="container footer-grid">
        <div className="footer-brand">
          <Link to="/" aria-label={`${STORE.name}, página inicial`}>
            <Logo size={38} />
          </Link>
          <p>Acessórios separados por modelo de celular. Você monta o pedido no site e fecha com a nossa equipe no WhatsApp.</p>
          <a className="footer-wa" href={waLink()} target="_blank" rel="noopener noreferrer">
            <Icon name="whatsapp" size={20} />
            <span>
              <small>Pedidos e atendimento</small>
              {STORE.whatsappDisplay}
            </span>
          </a>
        </div>

        <nav aria-label="Categorias">
          <h2 className="footer-title">Comprar</h2>
          <ul>
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link to={`/categoria/${c.slug}`}>{c.name}</Link>
              </li>
            ))}
            <li>
              <Link to="/ofertas">Ofertas</Link>
            </li>
          </ul>
        </nav>

        <nav aria-label="Ajuda">
          <h2 className="footer-title">Ajuda</h2>
          <ul>
            <li><Link to="/duvidas">Como comprar</Link></li>
            <li><Link to="/acompanhar">Acompanhar pedido</Link></li>
            <li><Link to="/entregas-e-pagamentos">Entregas e pagamentos</Link></li>
            <li><Link to="/trocas-e-devolucoes">Trocas, devoluções e garantia</Link></li>
            <li><Link to="/conta">Minha conta</Link></li>
            <li><Link to="/contato">Contato</Link></li>
          </ul>
          <h2 className="footer-title">Institucional</h2>
          <ul>
            <li><Link to="/sobre">Sobre a {STORE.name}</Link></li>
            <li><Link to="/politica-de-privacidade">Política de privacidade</Link></li>
            <li><Link to="/termos-de-uso">Termos de uso</Link></li>
          </ul>
        </nav>

        <div>
          <h2 className="footer-title">Atendimento</h2>
          <ul className="footer-contact">
            <li>
              <Icon name="whatsapp" size={17} />
              <a href={waLink()} target="_blank" rel="noopener noreferrer">{STORE.whatsappDisplay}</a>
            </li>
            {STORE.email && (
              <li>
                <Icon name="mail" size={17} />
                <a href={`mailto:${STORE.email}`}>{STORE.email}</a>
              </li>
            )}
            {address && (
              <li>
                <Icon name="pin" size={17} />
                <span>{address}</span>
              </li>
            )}
            {STORE.hours.map((h) => (
              <li key={h.days}>
                <Icon name="clock" size={17} />
                <span>{h.days}: {h.time}</span>
              </li>
            ))}
          </ul>
          <h2 className="footer-title">Formas de pagamento</h2>
          <ul className="footer-pay">
            {PAYMENTS.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="footer-legal">
        <div className="container">
          {legal && <p>{legal}</p>}
          <p>
            Pedidos confirmados pela equipe no WhatsApp. Direito de arrependimento de {STORE.returnDays} dias e garantia legal de {STORE.warrantyDays} dias, conforme o Código de Defesa do Consumidor. © {year} {STORE.name}.
          </p>
        </div>
      </div>
    </footer>
  )
}
