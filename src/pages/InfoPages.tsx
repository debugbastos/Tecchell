import { useState, type ReactNode } from 'react'
import { Link } from '../lib/router'
import { useSeo } from '../lib/hooks'
import { STORE, fullAddress, instagramUrl, mapsUrl } from '../config/store'
import { FAQ } from '../data/faq'
import { Accordion, Breadcrumbs, EmptyState } from '../components/ui/Primitives'
import { Icon } from '../components/ui/Icon'
import { openWhatsApp, waLink } from '../lib/whatsapp'
import { CATEGORIES } from '../data/categories'
import { maskPhone } from '../lib/masks'

const UPDATED = 'novembro de 2026'

/* ---------------- Sobre ---------------- */
export function About() {
  useSeo({ title: 'Sobre a Techcell', description: 'Loja de acessórios para celular com atendimento pelo WhatsApp e produtos separados por modelo.' })
  const values = [
    { icon: 'phone' as const, title: 'Cada produto com o modelo certo', text: 'Cadastramos a compatibilidade de cada capa, película e cabo. Você vê se serve antes de comprar.' },
    { icon: 'whatsapp' as const, title: 'Gente de verdade no atendimento', text: 'O pedido termina numa conversa com a nossa equipe, que confere tudo com você antes do pagamento.' },
    { icon: 'shield' as const, title: 'Nota fiscal e garantia', text: `Todos os produtos saem com nota fiscal e ${STORE.warrantyDays} dias de garantia contra defeito.` },
  ]
  return (
    <div className="page about">
      <section className="about-hero">
        <div className="container about-grid">
          <div>
            <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Sobre' }]} />
            <h1>Acessório bom é o que serve no seu celular.</h1>
            <p>
              A Techcell é uma loja de capinhas, películas, carregadores, cabos, fones e suportes. Organizamos tudo por modelo de aparelho, porque a dúvida mais comum no balcão sempre foi a mesma: “isso serve no meu?”.
            </p>
            <p>
              No site você monta o pedido sozinho, a qualquer hora. Na hora de fechar, o pedido chega no nosso WhatsApp e alguém da equipe confirma estoque, frete e pagamento com você.
            </p>
          </div>
          <img src="/images/loja-interior.webp" alt="Interior da loja com vitrines iluminadas e prateleiras de acessórios" width={670} height={848} />
        </div>
      </section>
      <section className="section">
        <div className="container">
          <ul className="values">
            {values.map((v) => (
              <li key={v.title}>
                <Icon name={v.icon} size={26} />
                <h2>{v.title}</h2>
                <p>{v.text}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>
      <section className="section section-tight-top">
        <div className="container legal-card">
          <h2>Dados da empresa</h2>
          <dl>
            <div><dt>Razão social</dt><dd>{STORE.legalName}</dd></div>
            <div><dt>CNPJ</dt><dd>{STORE.cnpj}</dd></div>
            <div><dt>Endereço</dt><dd>{fullAddress()}</dd></div>
            <div><dt>E-mail</dt><dd><a href={`mailto:${STORE.email}`}>{STORE.email}</a></dd></div>
            <div><dt>WhatsApp</dt><dd><a href={waLink()} target="_blank" rel="noopener noreferrer">{STORE.whatsappDisplay}</a></dd></div>
          </dl>
        </div>
      </section>
    </div>
  )
}

/* ---------------- Contato ---------------- */
const SUBJECTS = ['Dúvida sobre produto', 'Acompanhar pedido', 'Troca ou devolução', 'Garantia', 'Vendas para empresas', 'Outro assunto']

export function Contact() {
  useSeo({ title: 'Contato', description: `Fale com a Techcell pelo WhatsApp ${STORE.whatsappDisplay}, e-mail ou na loja física.` })
  const [form, setForm] = useState({ name: '', phone: '', subject: SUBJECTS[0], order: '', message: '' })
  const [error, setError] = useState('')
  const send = () => {
    if (!form.name.trim() || !form.message.trim()) {
      setError('Preencha seu nome e a mensagem.')
      return
    }
    setError('')
    const lines = [`Olá, Techcell! Assunto: ${form.subject}`, `Nome: ${form.name}`]
    if (form.phone) lines.push(`Telefone: ${form.phone}`)
    if (form.order) lines.push(`Pedido: ${form.order}`)
    lines.push('', form.message)
    openWhatsApp(lines.join('\n'))
  }
  return (
    <div className="page">
      <div className="container">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Contato' }]} />
        <h1 className="page-title">Fale com a Techcell</h1>
        <p className="muted page-lead">O jeito mais rápido é o WhatsApp. Respondemos no horário de atendimento.</p>
        <div className="contact-grid">
          <div className="contact-channels">
            <a className="channel channel-main" href={waLink('Olá, Techcell!')} target="_blank" rel="noopener noreferrer">
              <Icon name="whatsapp" size={26} />
              <span>
                <strong>WhatsApp</strong>
                {STORE.whatsappDisplay}
              </span>
            </a>
            <a className="channel" href={`mailto:${STORE.email}`}>
              <Icon name="mail" size={22} />
              <span>
                <strong>E-mail</strong>
                {STORE.email}
              </span>
            </a>
            <a className="channel" href={instagramUrl()} target="_blank" rel="noopener noreferrer">
              <Icon name="instagram" size={22} />
              <span>
                <strong>Instagram</strong>@{STORE.instagram}
              </span>
            </a>
            <a className="channel" href={mapsUrl()} target="_blank" rel="noopener noreferrer">
              <Icon name="pin" size={22} />
              <span>
                <strong>Loja física</strong>
                {fullAddress()}
              </span>
            </a>
            <div className="channel channel-static">
              <Icon name="clock" size={22} />
              <span>
                <strong>Horário</strong>
                {STORE.hours.map((h) => (
                  <span key={h.days} className="block">
                    {h.days}: {h.time}
                  </span>
                ))}
              </span>
            </div>
          </div>

          <form
            className="contact-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <h2>Mandar mensagem</h2>
            <p className="muted">Preencha e a mensagem abre pronta no WhatsApp.</p>
            <div className="field">
              <label htmlFor="ct-name">Seu nome</label>
              <input id="ct-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" />
            </div>
            <div className="field">
              <label htmlFor="ct-phone">Telefone (opcional)</label>
              <input id="ct-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: maskPhone(e.target.value) })} inputMode="numeric" autoComplete="tel-national" />
            </div>
            <div className="field">
              <label htmlFor="ct-subject">Assunto</label>
              <div className="select-wrap">
                <select id="ct-subject" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })}>
                  {SUBJECTS.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                <Icon name="chevronDown" size={18} />
              </div>
            </div>
            {form.subject === 'Acompanhar pedido' && (
              <div className="field">
                <label htmlFor="ct-order">Número do pedido</label>
                <input id="ct-order" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value.toUpperCase() })} placeholder="TC000000-0000" />
              </div>
            )}
            <div className="field">
              <label htmlFor="ct-msg">Mensagem</label>
              <textarea id="ct-msg" rows={5} value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} />
            </div>
            {error && <p className="field-error" role="alert">{error}</p>}
            <button type="submit" className="btn btn-primary btn-block">
              <Icon name="whatsapp" size={18} />
              Enviar pelo WhatsApp
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

/* ---------------- Dúvidas ---------------- */
export function FaqPage() {
  useSeo({
    title: 'Dúvidas frequentes',
    description: 'Como comprar pelo WhatsApp, formas de pagamento, entrega, retirada, trocas e garantia na Techcell.',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: FAQ.flatMap((g) => g.items).map((i) => ({ '@type': 'Question', name: i.q, acceptedAnswer: { '@type': 'Answer', text: i.a } })),
    },
  })
  return (
    <div className="page">
      <div className="container narrow">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Dúvidas frequentes' }]} />
        <h1 className="page-title">Dúvidas frequentes</h1>
        {FAQ.map((g) => (
          <section key={g.title} className="faq-group">
            <h2>{g.title}</h2>
            <Accordion items={g.items.map((i) => ({ q: i.q, a: <p>{i.a}</p> }))} />
          </section>
        ))}
        <div className="note-box">
          <Icon name="whatsapp" size={20} />
          <p>
            Não achou sua resposta? <a href={waLink('Olá, Techcell! Tenho uma dúvida:')} target="_blank" rel="noopener noreferrer">Pergunte no WhatsApp</a>.
          </p>
        </div>
      </div>
    </div>
  )
}

/* ---------------- Políticas ---------------- */
function Policy({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  useSeo({ title, description })
  return (
    <div className="page">
      <div className="container narrow">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: title }]} />
        <article className="policy">
          <h1 className="page-title">{title}</h1>
          <p className="muted">Última atualização: {UPDATED}</p>
          {children}
          <hr />
          <p className="muted">
            {STORE.legalName}, CNPJ {STORE.cnpj}, {fullAddress()}. Contato: {STORE.email} e WhatsApp {STORE.whatsappDisplay}.
          </p>
        </article>
      </div>
    </div>
  )
}

export function ReturnsPolicy() {
  return (
    <Policy title="Trocas, devoluções e garantia" description="Direito de arrependimento de 7 dias, garantia de 90 dias e como solicitar troca na Techcell.">
      <h2>Desistência da compra (arrependimento)</h2>
      <p>
        Em compras feitas pelo site ou pelo WhatsApp, você pode desistir em até <strong>{STORE.returnDays} dias corridos</strong> a partir do recebimento, sem precisar explicar o motivo, conforme o art. 49 do Código de Defesa do Consumidor.
      </p>
      <ul>
        <li>Avise pelo WhatsApp {STORE.whatsappDisplay} ou pelo e-mail {STORE.email} informando o número do pedido.</li>
        <li>Enviamos as instruções de devolução. O custo do envio de volta é nosso.</li>
        <li>Devolvemos todo o valor pago, incluindo o frete, pelo mesmo meio de pagamento: no Pix, após o recebimento do produto; no cartão, o estorno pode aparecer em até duas faturas, conforme a operadora.</li>
        <li>Pedimos que o produto volte com os acessórios e, se possível, na embalagem original.</li>
      </ul>
      <p>Compras feitas e retiradas presencialmente na loja seguem a política de troca da loja física, além da garantia legal.</p>

      <h2>Produto com defeito (garantia legal)</h2>
      <p>
        Todos os produtos têm <strong>garantia legal de {STORE.warrantyDays} dias</strong> contra defeitos, contados do recebimento (art. 26 do CDC). Alguns produtos têm garantia adicional do fabricante, informada na página do produto.
      </p>
      <ul>
        <li>Fale com a gente descrevendo o problema; se possível, envie foto ou vídeo.</li>
        <li>Avaliamos o produto e resolvemos em até 30 dias. Se não for possível consertar, você escolhe entre a troca por outro igual, o valor de volta ou o abatimento no preço (art. 18 do CDC).</li>
        <li>O frete de envio e retorno de produto com defeito é por nossa conta.</li>
      </ul>

      <h2>O que a garantia não cobre</h2>
      <p>Danos causados por queda, líquidos, uso fora das instruções do fabricante ou desgaste natural de uso, como riscos em capas.</p>
    </Policy>
  )
}

export function ShippingPolicy() {
  const p = STORE.payments
  return (
    <Policy title="Entregas e pagamentos" description="Como funcionam a entrega, a retirada na loja e as formas de pagamento na Techcell.">
      <h2>Como o pedido é feito</h2>
      <p>
        Você monta o carrinho no site e envia o pedido para o nosso WhatsApp. Nossa equipe confirma o estoque, calcula o frete pelo seu CEP e informa o prazo antes de qualquer pagamento. O pedido só é considerado fechado depois dessa confirmação.
      </p>
      <h2>Entrega</h2>
      <ul>
        <li>Entrega local com motoboy e envio para todo o Brasil pelos Correios ou transportadora.</li>
        <li>O valor e o prazo do frete aparecem na conversa antes do pagamento, separados do valor dos produtos.</li>
        {STORE.delivery.freeShippingFrom != null && (
          <li>
            Frete grátis na {STORE.delivery.freeShippingLabel} em pedidos a partir de R$ {STORE.delivery.freeShippingFrom.toFixed(2).replace('.', ',')} em produtos.
          </li>
        )}
        <li>Enviamos o código de rastreio pelo WhatsApp assim que o pedido é despachado.</li>
      </ul>
      {STORE.delivery.localPickup && (
        <>
          <h2>Retirada na loja</h2>
          <p>
            Grátis. Avisamos quando o pedido estiver separado. Endereço: {fullAddress()}.
          </p>
        </>
      )}
      <h2>Formas de pagamento</h2>
      <ul>
        <li>Pix com {p.pixDiscountPercent}% de desconto sobre o valor dos produtos.</li>
        <li>Cartão de crédito em até {p.interestFreeInstallments}x sem juros (parcela mínima de R$ {p.minInstallmentValue},00) ou até {p.maxInstallments}x com juros da operadora, por link de pagamento seguro ou na maquininha.</li>
        <li>Cartão de débito e dinheiro, na retirada ou na entrega local.</li>
      </ul>
      <p>O site não pede nem guarda dados de cartão. O pagamento por cartão é feito por link de uma empresa de pagamentos ou presencialmente.</p>
      <h2>Nota fiscal</h2>
      <p>Toda venda tem nota fiscal eletrônica, enviada por e-mail ou WhatsApp.</p>
    </Policy>
  )
}

export function PrivacyPolicy() {
  return (
    <Policy title="Política de privacidade" description="Como a Techcell trata seus dados pessoais, de acordo com a LGPD.">
      <p>
        Esta política explica quais dados a {STORE.name} trata quando você usa o site, para que servem e quais são os seus direitos, de acordo com a Lei Geral de Proteção de Dados (Lei 13.709/2018).
      </p>
      <h2>Quais dados coletamos</h2>
      <ul>
        <li>
          <strong>No pedido:</strong> nome, WhatsApp, e-mail (opcional), CPF (opcional, para a nota fiscal) e endereço de entrega. Esses dados são colocados na mensagem que você envia para o nosso WhatsApp; o site não os envia para nenhum servidor.
        </li>
        <li>
          <strong>No seu navegador:</strong> carrinho, favoritos, comparação, o modelo de celular escolhido, o histórico de pedidos e, se você permitir, os dados de entrega para a próxima compra. Ficam só no seu aparelho e você pode apagar limpando os dados do navegador. O CPF não entra no histórico salvo e é descartado quando você fecha a página.
        </li>
        <li>
          <strong>Na consulta de CEP:</strong> o CEP digitado é consultado no serviço público ViaCEP para preencher o endereço.
        </li>
      </ul>
      <h2>Para que usamos</h2>
      <ul>
        <li>Confirmar, cobrar e entregar o pedido e emitir a nota fiscal (execução de contrato e obrigação legal).</li>
        <li>Prestar atendimento e cumprir a garantia e o direito de arrependimento.</li>
        <li>Enviar ofertas apenas se você pedir para receber.</li>
      </ul>
      <h2>Cookies</h2>
      <p>O site não usa cookies de publicidade nem de rastreamento. Usamos apenas o armazenamento local do navegador para as funções descritas acima.</p>
      <h2>Com quem compartilhamos</h2>
      <p>Com empresas necessárias para concluir a compra: a empresa de pagamentos, a transportadora ou os Correios e o serviço de emissão de nota fiscal. Não vendemos dados.</p>
      <h2>Seus direitos</h2>
      <p>
        Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados, e saber com quem foram compartilhados, pelo e-mail {STORE.email} ou pelo WhatsApp {STORE.whatsappDisplay}. Respondemos em até 15 dias.
      </p>
      <h2>Segurança</h2>
      <p>O site funciona com conexão segura (HTTPS). Em caso de incidente que afete seus dados, avisaremos você e a Autoridade Nacional de Proteção de Dados (ANPD), como determina a lei.</p>
    </Policy>
  )
}

export function TermsOfUse() {
  return (
    <Policy title="Termos de uso" description="Regras de uso do site e condições das compras feitas na Techcell.">
      <h2>Sobre o site</h2>
      <p>
        Este site é um catálogo com carrinho de compras. O pedido montado aqui é enviado ao WhatsApp da {STORE.name} e funciona como uma solicitação de compra, que se torna um contrato quando confirmamos estoque, frete e prazo e você realiza o pagamento.
      </p>
      <h2>Preços e estoque</h2>
      <ul>
        <li>Os preços estão em reais e valem para compras feitas pelo site e pelo WhatsApp.</li>
        <li>O estoque é atualizado com frequência, mas pode variar. Se um item acabar, avisamos antes do pagamento e você decide se troca por outro ou retira do pedido.</li>
        <li>Em caso de erro evidente de preço, informamos o valor correto antes da confirmação e você pode desistir sem custo.</li>
      </ul>
      <h2>Compatibilidade</h2>
      <p>
        Indicamos em cada produto os modelos de celular compatíveis. Confira o modelo exato do seu aparelho (em Ajustes &gt; Sobre). Se o produto não servir por erro na nossa indicação, a troca é por nossa conta.
      </p>
      <h2>Cancelamento e devolução</h2>
      <p>
        Você pode cancelar o pedido antes do envio sem custo e desistir da compra em até {STORE.returnDays} dias após o recebimento. Veja a <Link to="/trocas-e-devolucoes">política de trocas e devoluções</Link>.
      </p>
      <h2>Uso do conteúdo</h2>
      <p>Fotos, textos e a marca {STORE.name} pertencem à loja ou aos seus fornecedores e não podem ser copiados sem autorização.</p>
      <h2>Foro</h2>
      <p>Estes termos seguem as leis brasileiras. Fica eleito o foro do domicílio do consumidor.</p>
    </Policy>
  )
}

/* ---------------- 404 ---------------- */
export function NotFound() {
  useSeo({ title: 'Página não encontrada', noindex: true })
  return (
    <div className="page">
      <div className="container">
        <EmptyState icon="search" title="Esta página não existe ou mudou de endereço" text="Volte para o início ou escolha uma categoria.">
          <Link to="/" className="btn btn-primary">
            Ir para o início
          </Link>
          <Link to="/loja" className="btn btn-ghost">
            Ver todos os produtos
          </Link>
          <div className="empty-cats">
            {CATEGORIES.map((c) => (
              <Link key={c.slug} to={`/categoria/${c.slug}`}>
                {c.name}
              </Link>
            ))}
          </div>
        </EmptyState>
      </div>
    </div>
  )
}
