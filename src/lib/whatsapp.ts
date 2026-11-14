import { STORE } from '../config/store'
import { money, type PaymentMethod, type Totals } from './commerce'

export const waLink = (text?: string, phone = STORE.whatsappNumber) =>
  `https://wa.me/${phone}${text ? `?text=${encodeURIComponent(text)}` : ''}`

export const openWhatsApp = (text?: string, phone?: string) => {
  const url = waLink(text, phone)
  // sem 'noopener' nos parâmetros: com ele o navegador sempre devolve null
  const win = window.open(url, '_blank')
  if (win) win.opener = null
  else window.location.href = url
}

export interface OrderLine {
  productId: string
  slug: string
  name: string
  image: string
  details: string[]
  qty: number
  unit: number
}

export interface OrderCustomer {
  name: string
  phone: string
  email: string
  cpf: string
}

export interface OrderDelivery {
  method: 'entrega' | 'retirada'
  cep: string
  street: string
  number: string
  complement: string
  district: string
  city: string
  state: string
}

export interface OrderPayment {
  method: PaymentMethod
  installments: number
  changeFor: string
}

/** Pedido guardado no histórico deste navegador (sem CPF) */
export interface LocalOrder {
  number: string
  phone: string
  createdAt: string
  total: number
  lines: OrderLine[]
  registered: boolean
  message: string
}

export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  pix: 'Pix',
  credito: 'Cartão de crédito',
  debito: 'Cartão de débito',
  dinheiro: 'Dinheiro',
}

export const paymentSummary = (p: OrderPayment, total: number) => {
  if (p.method === 'credito') {
    if (p.installments <= 1) return 'Cartão de crédito à vista'
    return p.installments <= STORE.payments.interestFreeInstallments
      ? `Cartão de crédito em ${p.installments}x de ${money(total / p.installments)} sem juros`
      : `Cartão de crédito em ${p.installments}x (com juros da operadora, valor confirmado no atendimento)`
  }
  if (p.method === 'pix') return `Pix (${STORE.payments.pixDiscountPercent}% de desconto já aplicado)`
  if (p.method === 'dinheiro') return p.changeFor ? `Dinheiro, troco para ${p.changeFor}` : 'Dinheiro, sem troco'
  return PAYMENT_LABEL[p.method]
}

export const deliverySummary = (d: OrderDelivery) =>
  d.method === 'retirada'
    ? 'Retirada na loja'
    : `${d.street}, ${d.number}${d.complement ? `, ${d.complement}` : ''} – ${d.district}, ${d.city}/${d.state} – CEP ${d.cep}`

export const shippingText = (t: Totals, pickup: boolean) => {
  if (pickup) return 'Retirada na loja (grátis)'
  if (t.shippingCost === 0) return `Grátis${t.shippingLabel ? ` – ${t.shippingLabel}` : ''}`
  if (t.shippingCost != null) return `${money(t.shippingCost)}${t.shippingLabel ? ` – ${t.shippingLabel}` : ''}`
  return t.shippingLabel || 'A calcular pelo CEP no atendimento'
}

export function buildOrderMessage(o: {
  number: string | null
  lines: OrderLine[]
  totals: Totals
  customer: OrderCustomer
  delivery: OrderDelivery
  payment: OrderPayment
  notes: string
}) {
  const out: string[] = []
  out.push(o.number ? `*Pedido ${o.number}*` : '*Novo pedido*')
  out.push(`Olá, ${STORE.name}! Montei este pedido pelo site:`)
  out.push('')
  out.push('*Itens*')
  o.lines.forEach((l) => {
    out.push(`• ${l.qty}x ${l.name} – ${money(l.unit * l.qty)}`)
    if (l.details.length) out.push(`   ${l.details.join(' | ')}`)
  })
  out.push('')
  out.push(`Subtotal: ${money(o.totals.subtotal)}`)
  if (o.totals.couponDiscount > 0) out.push(`Cupom ${o.totals.couponCode}: -${money(o.totals.couponDiscount)}`)
  if (o.totals.pixDiscount > 0) out.push(`Desconto Pix: -${money(o.totals.pixDiscount)}`)
  out.push(`Frete: ${shippingText(o.totals, o.delivery.method === 'retirada')}`)
  out.push(`*Total: ${money(o.totals.total)}*${o.totals.shippingCost == null && o.delivery.method === 'entrega' ? ' + frete' : ''}`)
  out.push('')
  out.push('*Cliente*')
  out.push(`Nome: ${o.customer.name}`)
  out.push(`WhatsApp: ${o.customer.phone}`)
  if (o.customer.email) out.push(`E-mail: ${o.customer.email}`)
  if (o.customer.cpf) out.push(`CPF (nota fiscal): ${o.customer.cpf}`)
  out.push('')
  out.push(`*${o.delivery.method === 'retirada' ? 'Retirada' : 'Entrega'}*`)
  out.push(deliverySummary(o.delivery))
  out.push('')
  out.push(`*Pagamento:* ${paymentSummary(o.payment, o.totals.total)}`)
  if (o.notes.trim()) {
    out.push('')
    out.push(`*Observações:* ${o.notes.trim()}`)
  }
  out.push('')
  out.push(o.number ? 'Aguardo a confirmação de estoque, frete e prazo. Obrigado!' : 'Pedido enviado sem registro no site (sem conexão). Aguardo a confirmação. Obrigado!')
  return out.join('\n')
}

export const productQuestionMessage = (name: string, url: string) =>
  `Olá, ${STORE.name}! Tenho uma dúvida sobre o produto "${name}": ${url}`

export const buyNowMessage = (name: string, details: string[], qty: number, total: number, url: string) => {
  const out = [`Olá, ${STORE.name}! Quero comprar:`, `• ${qty}x ${name} – ${money(total)}`]
  if (details.length) out.push(`   ${details.join(' | ')}`)
  out.push(url, '', 'Pode confirmar estoque, frete e formas de pagamento?')
  return out.join('\n')
}

export const customerMessage = (name: string, number: string, status: string) =>
  `Olá, ${name.split(' ')[0]}! Aqui é da ${STORE.name}. Sobre o seu pedido ${number}: ${status}.`
