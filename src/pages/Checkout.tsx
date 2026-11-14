import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '../lib/router'
import { readStorage, removeStorage, useSeo, writeStorage } from '../lib/hooks'
import { useCart } from '../context/StoreContext'
import { useAuth } from '../context/AuthContext'
import { money, round2, type PaymentMethod } from '../lib/commerce'
import { canOrderOnline, mapTotals, orderItems, useQuote } from '../lib/quote'
import { ApiError, db, errorMessage, isOnlineError, rpc } from '../lib/api'
import { isValidCpf, isValidEmail, isValidPhone, lookupCep, maskCep, maskCpf, maskPhone, onlyDigits } from '../lib/masks'
import {
  buildOrderMessage,
  deliverySummary,
  openWhatsApp,
  paymentSummary,
  shippingText,
  type LocalOrder,
  type OrderDelivery,
  type OrderLine,
} from '../lib/whatsapp'
import { STORE, fullAddress } from '../config/store'
import { Breadcrumbs, EmptyState } from '../components/ui/Primitives'
import { Icon } from '../components/ui/Icon'
import { SummaryLines, SummaryTotals } from '../components/product/OrderSummary'
import { saveLocalOrder } from './Orders'

interface Draft {
  name: string
  phone: string
  email: string
  method: 'entrega' | 'retirada'
  cep: string
  street: string
  number: string
  complement: string
  district: string
  city: string
  state: string
  installments: number
  changeFor: string
  notes: string
  remember: boolean
}

const DEFAULT_DRAFT: Draft = {
  name: '',
  phone: '',
  email: '',
  method: 'entrega',
  cep: '',
  street: '',
  number: '',
  complement: '',
  district: '',
  city: '',
  state: '',
  installments: 1,
  changeFor: '',
  notes: '',
  remember: true,
}

interface SavedAddress {
  id: string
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

const STEPS = ['Seus dados', 'Entrega e frete', 'Pagamento', 'Revisão']
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ')

type Errors = Partial<Record<string, string>>

function Field({ id, label, error, hint, children, className = '' }: { id: string; label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <div className={`field ${error ? 'has-error' : ''} ${className}`}>
      <label htmlFor={id}>{label}</label>
      {children}
      {error ? (
        <p className="field-error" id={`${id}-erro`}>
          {error}
        </p>
      ) : (
        hint && <p className="field-hint">{hint}</p>
      )}
    </div>
  )
}

export default function Checkout() {
  const cart = useCart()
  const { user, profile } = useAuth()
  const navigate = useNavigate()
  useSeo({ title: 'Finalizar pedido', noindex: true })

  const [draft, setDraft] = useState<Draft>(() => ({ ...DEFAULT_DRAFT, ...readStorage<Partial<Draft>>('checkout', {}) }))
  const [payment, setPayment] = useState<PaymentMethod>(() => {
    const saved = readStorage<PaymentMethod>('checkout-pay', 'pix')
    return STORE.payments.methods[saved] === false ? 'pix' : saved
  })
  const [cpf, setCpf] = useState('')
  const [step, setStep] = useState(0)
  const [errors, setErrors] = useState<Errors>({})
  const [cepStatus, setCepStatus] = useState<'idle' | 'loading' | 'ok' | 'notfound' | 'error'>('idle')
  const [accepted, setAccepted] = useState(false)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [addresses, setAddresses] = useState<SavedAddress[]>([])
  const headRef = useRef<HTMLHeadingElement>(null)
  const numberRef = useRef<HTMLInputElement>(null)

  /* dados da conta preenchem o que estiver vazio */
  useEffect(() => {
    if (!profile) return
    setDraft((d) => ({
      ...d,
      name: d.name || profile.full_name || '',
      phone: d.phone || (profile.phone ? maskPhone(profile.phone) : ''),
      email: d.email || profile.email || '',
    }))
    if (profile.cpf) setCpf((c) => c || maskCpf(profile.cpf!))
  }, [profile])

  useEffect(() => {
    if (!user) return
    db.select<SavedAddress>('addresses', 'select=*&order=is_default.desc,created_at.desc')
      .then(({ rows }) => {
        setAddresses(rows)
        const def = rows.find((a) => a.is_default) ?? rows[0]
        if (def) setDraft((d) => (d.street ? d : { ...d, ...fromSaved(def) }))
      })
      .catch(() => {})
  }, [user])

  useEffect(() => {
    if (!draft.remember) return
    writeStorage('checkout', draft)
    writeStorage('checkout-pay', payment)
  }, [draft, payment])

  useEffect(() => {
    headRef.current?.focus()
  }, [step])

  const pickup = draft.method === 'retirada'
  const deliveryForQuote = pickup ? { method: 'retirada' as const } : { method: 'entrega' as const, city: draft.city, state: draft.state }
  const { totals, status } = useQuote(cart.lines, cart.coupon, payment, deliveryForQuote)
  const online = canOrderOnline(cart.lines)
  const blocked = cart.lines.some((l) => l.max < l.qty)

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setDraft((d) => ({ ...d, [k]: v }))
    setErrors((e) => ({ ...e, [k]: undefined }))
  }

  const onCep = async (value: string) => {
    const masked = maskCep(value)
    set('cep', masked)
    if (onlyDigits(masked).length !== 8) {
      setCepStatus('idle')
      return
    }
    setCepStatus('loading')
    try {
      const r = await lookupCep(masked)
      if (!r) {
        setCepStatus('notfound')
        return
      }
      setDraft((d) => ({ ...d, street: r.street || d.street, district: r.district || d.district, city: r.city, state: r.state }))
      setErrors((e) => ({ ...e, street: undefined, district: undefined, city: undefined, state: undefined }))
      setCepStatus('ok')
      requestAnimationFrame(() => numberRef.current?.focus())
    } catch {
      setCepStatus('error')
    }
  }

  const validate = (s: number): Errors => {
    const e: Errors = {}
    if (s === 0) {
      if (draft.name.trim().split(/\s+/).length < 2) e.name = 'Escreva nome e sobrenome.'
      if (!isValidPhone(draft.phone)) e.phone = 'Informe o WhatsApp com DDD, por exemplo (32) 98513-7560.'
      if (draft.email && !isValidEmail(draft.email)) e.email = 'Este e-mail parece incompleto.'
      if (cpf && !isValidCpf(cpf)) e.cpf = 'CPF inválido. Confira os números ou deixe em branco.'
    }
    if (s === 1 && !pickup) {
      if (onlyDigits(draft.cep).length !== 8) e.cep = 'Informe os 8 números do CEP.'
      if (!draft.street.trim()) e.street = 'Informe a rua.'
      if (!draft.number.trim()) e.number = 'Informe o número (ou "s/n").'
      if (!draft.district.trim()) e.district = 'Informe o bairro.'
      if (!draft.city.trim()) e.city = 'Informe a cidade.'
      if (!draft.state) e.state = 'Escolha o estado.'
    }
    if (s === 3 && !accepted) e.accept = 'Confirme que leu o resumo e as políticas para enviar o pedido.'
    return e
  }

  const next = () => {
    const e = validate(step)
    setErrors(e)
    const first = Object.keys(e)[0]
    if (first) {
      document.getElementById(`co-${first}`)?.focus()
      return
    }
    setStep((s) => Math.min(3, s + 1))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const submit = async () => {
    for (let s = 0; s <= 3; s++) {
      const e = validate(s)
      if (Object.keys(e).length) {
        setErrors(e)
        setStep(s)
        return
      }
    }
    if (blocked) {
      setSubmitError('Alguns itens mudaram de estoque. Volte ao carrinho e ajuste as quantidades.')
      return
    }
    setSending(true)
    setSubmitError('')

    const customer = { name: draft.name.trim().replace(/\s+/g, ' '), phone: draft.phone, email: draft.email.trim(), cpf }
    const delivery: OrderDelivery = {
      method: draft.method,
      cep: draft.cep,
      street: draft.street.trim(),
      number: draft.number.trim(),
      complement: draft.complement.trim(),
      district: draft.district.trim(),
      city: draft.city.trim(),
      state: draft.state,
    }
    const pay = { method: payment, installments: payment === 'credito' ? draft.installments : 1, changeFor: payment === 'dinheiro' ? draft.changeFor : '' }
    const lines: OrderLine[] = cart.lines.map((l) => ({
      productId: l.productId,
      slug: l.product.slug,
      name: l.product.name,
      image: l.image,
      details: l.details,
      qty: l.qty,
      unit: l.unit,
    }))

    let number: string | null = null
    let finalTotals = totals
    let registered = false

    if (online) {
      try {
        const r = await rpc<{ number: string; totals: Parameters<typeof mapTotals>[0] }>('place_order', {
          p: {
            customer,
            delivery,
            payment: { method: pay.method, installments: pay.installments, change_for: pay.changeFor },
            items: orderItems(cart.lines),
            coupon: cart.coupon ?? '',
            notes: draft.notes,
            ...(totals.confirmed ? { expected_total: totals.total } : {}),
          },
        })
        number = r.number
        finalTotals = mapTotals(r.totals)
        registered = true
      } catch (e) {
        if (!isOnlineError(e)) {
          setSending(false)
          setSubmitError(e instanceof ApiError ? e.message : errorMessage(e))
          return
        }
        // sem conexão com a loja: o pedido segue só pelo WhatsApp
      }
    }

    const message = buildOrderMessage({ number, lines, totals: finalTotals, customer, delivery, payment: pay, notes: draft.notes })
    const local: LocalOrder = {
      number: number ?? `SEM-REGISTRO-${Date.now().toString(36).toUpperCase()}`,
      phone: onlyDigits(customer.phone),
      createdAt: new Date().toISOString(),
      total: finalTotals.total,
      lines,
      registered,
      message: buildOrderMessage({ number, lines, totals: finalTotals, customer: { ...customer, cpf: '' }, delivery, payment: pay, notes: draft.notes }),
    }
    saveLocalOrder(local)
    try {
      sessionStorage.setItem('techcell:last-order', JSON.stringify({ number: local.number, message }))
    } catch {
      /* ignore */
    }
    if (!draft.remember) {
      removeStorage('checkout')
      removeStorage('checkout-pay')
    }
    openWhatsApp(message)
    cart.clear()
    setSending(false)
    navigate(`/pedido/${local.number}`)
  }

  if (cart.lines.length === 0) {
    return (
      <div className="page">
        <div className="container">
          <EmptyState icon="bag" title="Não há itens para finalizar" text="Adicione produtos ao carrinho para montar o pedido.">
            <Link to="/loja" className="btn btn-primary">
              Ver produtos
            </Link>
            <Link to={user ? '/conta/pedidos' : '/acompanhar'} className="btn btn-ghost">
              Meus pedidos
            </Link>
          </EmptyState>
        </div>
      </div>
    )
  }

  const err = (k: string) => errors[k]
  const aria = (k: string) => ({ 'aria-invalid': !!errors[k], 'aria-describedby': errors[k] ? `co-${k}-erro` : undefined })
  const { maxInstallments: maxInst, interestFreeInstallments: freeInst, minInstallmentValue: minInst, methods } = STORE.payments
  const baseTotal = round2(totals.total + totals.pixDiscount)

  return (
    <div className="page checkout-page">
      <div className="container">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Carrinho', to: '/carrinho' }, { label: 'Finalizar pedido' }]} />
        <h1 className="page-title">Finalizar pedido</h1>
        {!user && (
          <p className="muted page-lead">
            Compre sem cadastro. Se preferir, <Link to="/conta?voltar=/checkout">entre na sua conta</Link> para usar endereços salvos e acompanhar pedidos.
          </p>
        )}

        <ol className="steps" aria-label="Etapas do pedido">
          {STEPS.map((s, i) => (
            <li key={s} className={i === step ? 'is-current' : i < step ? 'is-done' : ''} aria-current={i === step ? 'step' : undefined}>
              <button type="button" onClick={() => i < step && setStep(i)} disabled={i >= step}>
                <span className="step-num">{i < step ? <Icon name="check" size={14} /> : i + 1}</span>
                <span className="step-label">{s}</span>
              </button>
            </li>
          ))}
        </ol>

        <button type="button" className="summary-toggle" aria-expanded={summaryOpen} onClick={() => setSummaryOpen((o) => !o)}>
          <Icon name="bag" size={18} />
          <span>
            {summaryOpen ? 'Esconder' : 'Ver'} resumo ({cart.count} {cart.count === 1 ? 'item' : 'itens'})
          </span>
          <strong>{money(totals.total)}</strong>
        </button>

        <div className="checkout-layout">
          <form
            className="co-form"
            noValidate
            onSubmit={(e) => {
              e.preventDefault()
              if (step < 3) next()
              else submit()
            }}
          >
            {step === 0 && (
              <section className="co-step" aria-labelledby="co-h">
                <h2 id="co-h" ref={headRef} tabIndex={-1}>
                  Seus dados
                </h2>
                <p className="muted">Usamos esses dados só para confirmar, entregar e emitir a nota fiscal do pedido.</p>
                <div className="form-grid">
                  <Field id="co-name" label="Nome completo" error={err('name')} className="span-2">
                    <input id="co-name" value={draft.name} onChange={(e) => set('name', e.target.value)} autoComplete="name" {...aria('name')} />
                  </Field>
                  <Field id="co-phone" label="WhatsApp com DDD" error={err('phone')}>
                    <input id="co-phone" value={draft.phone} onChange={(e) => set('phone', maskPhone(e.target.value))} inputMode="numeric" autoComplete="tel-national" placeholder="(00) 00000-0000" {...aria('phone')} />
                  </Field>
                  <Field id="co-email" label="E-mail (opcional)" error={err('email')} hint="Para receber a nota fiscal por e-mail.">
                    <input id="co-email" type="email" value={draft.email} onChange={(e) => set('email', e.target.value)} autoComplete="email" inputMode="email" {...aria('email')} />
                  </Field>
                  <Field id="co-cpf" label="CPF (opcional)" error={err('cpf')} hint="Para a nota fiscal no seu nome. Não fica salvo neste aparelho.">
                    <input
                      id="co-cpf"
                      value={cpf}
                      onChange={(e) => {
                        setCpf(maskCpf(e.target.value))
                        setErrors((x) => ({ ...x, cpf: undefined }))
                      }}
                      inputMode="numeric"
                      placeholder="000.000.000-00"
                      {...aria('cpf')}
                    />
                  </Field>
                </div>
              </section>
            )}

            {step === 1 && (
              <section className="co-step" aria-labelledby="co-h">
                <h2 id="co-h" ref={headRef} tabIndex={-1}>
                  Como você quer receber?
                </h2>
                <div className="choice-grid" role="radiogroup" aria-label="Forma de entrega">
                  <label className={`choice ${!pickup ? 'is-on' : ''}`}>
                    <input type="radio" name="metodo" checked={!pickup} onChange={() => set('method', 'entrega')} />
                    <Icon name="truck" size={22} />
                    <span>
                      <strong>Receber em casa</strong>
                      <small>Entrega local ou envio para todo o Brasil</small>
                    </span>
                  </label>
                  {STORE.delivery.localPickup && (
                    <label className={`choice ${pickup ? 'is-on' : ''}`}>
                      <input type="radio" name="metodo" checked={pickup} onChange={() => set('method', 'retirada')} />
                      <Icon name="store" size={22} />
                      <span>
                        <strong>Retirar na loja</strong>
                        <small>Grátis{fullAddress() ? `. ${fullAddress()}` : '. Endereço enviado na confirmação'}</small>
                      </span>
                    </label>
                  )}
                </div>

                {!pickup && (
                  <>
                    {addresses.length > 0 && (
                      <div className="saved-addr">
                        <p className="field-label">Endereços salvos</p>
                        <div className="chip-row">
                          {addresses.map((a) => (
                            <button key={a.id} type="button" className="chip" onClick={() => setDraft((d) => ({ ...d, ...fromSaved(a) }))}>
                              <Icon name="pin" size={15} />
                              {a.label}: {a.street}, {a.number}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    <div className="form-grid">
                      <Field
                        id="co-cep"
                        label="CEP"
                        error={err('cep')}
                        hint={
                          cepStatus === 'loading'
                            ? 'Buscando endereço…'
                            : cepStatus === 'notfound'
                              ? 'CEP não encontrado. Preencha o endereço abaixo.'
                              : cepStatus === 'error'
                                ? 'Não conseguimos consultar o CEP agora. Preencha o endereço abaixo.'
                                : cepStatus === 'ok'
                                  ? 'Endereço preenchido. Confira e informe o número.'
                                  : 'Preenchemos rua, bairro e cidade para você.'
                        }
                      >
                        <input id="co-cep" value={draft.cep} onChange={(e) => onCep(e.target.value)} inputMode="numeric" autoComplete="postal-code" placeholder="00000-000" {...aria('cep')} />
                      </Field>
                      <a className="cep-help" href="https://buscacepinter.correios.com.br/app/endereco/index.php" target="_blank" rel="noopener noreferrer">
                        Não sei meu CEP
                      </a>
                      <Field id="co-street" label="Rua" error={err('street')} className="span-2">
                        <input id="co-street" value={draft.street} onChange={(e) => set('street', e.target.value)} autoComplete="address-line1" {...aria('street')} />
                      </Field>
                      <Field id="co-number" label="Número" error={err('number')}>
                        <input id="co-number" ref={numberRef} value={draft.number} onChange={(e) => set('number', e.target.value)} {...aria('number')} />
                      </Field>
                      <Field id="co-complement" label="Complemento (opcional)">
                        <input id="co-complement" value={draft.complement} onChange={(e) => set('complement', e.target.value)} autoComplete="address-line2" placeholder="Apto, bloco, referência" />
                      </Field>
                      <Field id="co-district" label="Bairro" error={err('district')}>
                        <input id="co-district" value={draft.district} onChange={(e) => set('district', e.target.value)} {...aria('district')} />
                      </Field>
                      <Field id="co-city" label="Cidade" error={err('city')}>
                        <input id="co-city" value={draft.city} onChange={(e) => set('city', e.target.value)} autoComplete="address-level2" {...aria('city')} />
                      </Field>
                      <Field id="co-state" label="Estado" error={err('state')}>
                        <div className="select-wrap">
                          <select id="co-state" value={draft.state} onChange={(e) => set('state', e.target.value)} autoComplete="address-level1" {...aria('state')}>
                            <option value="">UF</option>
                            {UFS.map((u) => (
                              <option key={u}>{u}</option>
                            ))}
                          </select>
                          <Icon name="chevronDown" size={18} />
                        </div>
                      </Field>
                    </div>
                    {draft.city && draft.state && (
                      <div className="ship-quote" aria-live="polite">
                        <Icon name="truck" size={20} />
                        <div>
                          <strong>Frete para {draft.city}/{draft.state}</strong>
                          <span>{status === 'loading' ? 'Calculando…' : shippingText(totals, false)}</span>
                        </div>
                      </div>
                    )}
                  </>
                )}
                {pickup && (
                  <div className="note-box">
                    <Icon name="clock" size={18} />
                    <p>
                      Avisamos no WhatsApp quando o pedido estiver separado.
                      {STORE.hours.length > 0 && <> Horário da loja: {STORE.hours.map((h) => `${h.days}, ${h.time}`).join('; ')}.</>}
                    </p>
                  </div>
                )}
              </section>
            )}

            {step === 2 && (
              <section className="co-step" aria-labelledby="co-h">
                <h2 id="co-h" ref={headRef} tabIndex={-1}>
                  Como você quer pagar?
                </h2>
                <p className="muted">O pagamento é feito depois que a loja confirmar estoque e frete. O site não pede dados de cartão.</p>
                <div className="choice-list" role="radiogroup" aria-label="Forma de pagamento">
                  {methods.pix !== false && (
                    <label className={`choice ${payment === 'pix' ? 'is-on' : ''}`}>
                      <input type="radio" name="pag" checked={payment === 'pix'} onChange={() => setPayment('pix')} />
                      <Icon name="pix" size={22} />
                      <span>
                        <strong>Pix</strong>
                        <small>
                          {STORE.payments.pixDiscountPercent}% de desconto: {money(round2(baseTotal * (1 - STORE.payments.pixDiscountPercent / 100)))}. Enviamos a chave ou o QR Code na confirmação.
                        </small>
                      </span>
                    </label>
                  )}
                  {methods.credito !== false && (
                    <label className={`choice ${payment === 'credito' ? 'is-on' : ''}`}>
                      <input type="radio" name="pag" checked={payment === 'credito'} onChange={() => setPayment('credito')} />
                      <Icon name="card" size={22} />
                      <span>
                        <strong>Cartão de crédito</strong>
                        <small>Até {freeInst}x sem juros, por link de pagamento seguro ou na maquininha</small>
                      </span>
                    </label>
                  )}
                  {payment === 'credito' && (
                    <div className="choice-extra">
                      <label htmlFor="co-inst">Parcelas</label>
                      <div className="select-wrap">
                        <select id="co-inst" value={draft.installments} onChange={(e) => set('installments', Number(e.target.value))}>
                          {Array.from({ length: maxInst }, (_, i) => i + 1)
                            .filter((n) => n === 1 || n > freeInst || baseTotal / n >= minInst)
                            .map((n) => (
                              <option key={n} value={n}>
                                {n === 1 ? `À vista: ${money(baseTotal)}` : n <= freeInst ? `${n}x de ${money(baseTotal / n)} sem juros` : `${n}x com juros da operadora`}
                              </option>
                            ))}
                        </select>
                        <Icon name="chevronDown" size={18} />
                      </div>
                    </div>
                  )}
                  {methods.debito !== false && (
                    <label className={`choice ${payment === 'debito' ? 'is-on' : ''}`}>
                      <input type="radio" name="pag" checked={payment === 'debito'} onChange={() => setPayment('debito')} />
                      <Icon name="card" size={22} />
                      <span>
                        <strong>Cartão de débito</strong>
                        <small>Na retirada, na entrega local ou por link</small>
                      </span>
                    </label>
                  )}
                  {methods.dinheiro !== false && (
                    <label className={`choice ${payment === 'dinheiro' ? 'is-on' : ''}`}>
                      <input type="radio" name="pag" checked={payment === 'dinheiro'} onChange={() => setPayment('dinheiro')} />
                      <Icon name="cash" size={22} />
                      <span>
                        <strong>Dinheiro</strong>
                        <small>Na retirada ou na entrega local</small>
                      </span>
                    </label>
                  )}
                  {payment === 'dinheiro' && (
                    <div className="choice-extra">
                      <label htmlFor="co-change">Troco para quanto? (opcional)</label>
                      <input id="co-change" value={draft.changeFor} onChange={(e) => set('changeFor', e.target.value)} inputMode="decimal" placeholder="Ex.: R$ 200,00" />
                    </div>
                  )}
                </div>
                <Field id="co-notes" label="Observações (opcional)">
                  <textarea id="co-notes" rows={3} maxLength={1000} value={draft.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Ex.: entregar depois das 18h, é presente, instalar película na retirada" />
                </Field>
              </section>
            )}

            {step === 3 && (
              <section className="co-step" aria-labelledby="co-h">
                <h2 id="co-h" ref={headRef} tabIndex={-1}>
                  Confira antes de enviar
                </h2>
                <div className="review">
                  <div className="review-block">
                    <div className="review-head">
                      <h3>Seus dados</h3>
                      <button type="button" className="link-btn" onClick={() => setStep(0)}>
                        Alterar
                      </button>
                    </div>
                    <p>
                      {draft.name}
                      <br />
                      {draft.phone}
                      {draft.email && (
                        <>
                          <br />
                          {draft.email}
                        </>
                      )}
                      {cpf && (
                        <>
                          <br />
                          CPF {cpf}
                        </>
                      )}
                    </p>
                  </div>
                  <div className="review-block">
                    <div className="review-head">
                      <h3>{pickup ? 'Retirada' : 'Entrega'}</h3>
                      <button type="button" className="link-btn" onClick={() => setStep(1)}>
                        Alterar
                      </button>
                    </div>
                    <p>{pickup ? `Retirar na loja${fullAddress() ? `: ${fullAddress()}` : ''}` : deliverySummary({ ...draft })}</p>
                    <p className="muted">Frete: {shippingText(totals, pickup)}</p>
                  </div>
                  <div className="review-block">
                    <div className="review-head">
                      <h3>Pagamento</h3>
                      <button type="button" className="link-btn" onClick={() => setStep(2)}>
                        Alterar
                      </button>
                    </div>
                    <p>{paymentSummary({ method: payment, installments: draft.installments, changeFor: draft.changeFor }, totals.total)}</p>
                    {draft.notes && <p className="muted">Obs.: {draft.notes}</p>}
                  </div>
                  <div className="review-block review-items">
                    <div className="review-head">
                      <h3>Itens</h3>
                      <Link to="/carrinho" className="link-btn">
                        Alterar
                      </Link>
                    </div>
                    <SummaryLines lines={cart.lines} />
                  </div>
                </div>

                <div className="contract">
                  <h3>Resumo das condições</h3>
                  <ul>
                    <li>O pedido é registrado com um número e reserva os itens no estoque. Ele é confirmado quando a loja responder no WhatsApp com estoque, frete e prazo; só então você paga.</li>
                    <li>Pedidos sem confirmação em {STORE.expireHours} horas são cancelados e os itens voltam ao estoque.</li>
                    <li>O frete, quando houver, é somado ao total dos produtos e informado antes do pagamento.</li>
                    <li>Você pode desistir da compra em até {STORE.returnDays} dias depois de receber, com devolução do valor pago e do frete (art. 49 do CDC).</li>
                    <li>Garantia legal de {STORE.warrantyDays} dias contra defeito, com nota fiscal.</li>
                    {STORE.legalName && (
                      <li>
                        Fornecedor: {STORE.legalName}
                        {STORE.cnpj && `, CNPJ ${STORE.cnpj}`}.
                      </li>
                    )}
                  </ul>
                  <label className={`check check-accept ${errors.accept ? 'has-error' : ''}`}>
                    <input
                      id="co-accept"
                      type="checkbox"
                      checked={accepted}
                      onChange={(e) => {
                        setAccepted(e.target.checked)
                        setErrors((x) => ({ ...x, accept: undefined }))
                      }}
                    />
                    <span>
                      Li o resumo acima, os <Link to="/termos-de-uso">termos de uso</Link>, a <Link to="/trocas-e-devolucoes">política de trocas</Link> e a{' '}
                      <Link to="/politica-de-privacidade">política de privacidade</Link>.
                    </span>
                  </label>
                  {errors.accept && <p className="field-error">{errors.accept}</p>}
                  <label className="check">
                    <input type="checkbox" checked={draft.remember} onChange={(e) => set('remember', e.target.checked)} />
                    <span>Lembrar nome, telefone e endereço neste aparelho para a próxima compra</span>
                  </label>
                </div>
                {!online && (
                  <div className="note-box note-warn">
                    <Icon name="info" size={18} />
                    <p>Sem conexão com o sistema da loja agora. O pedido será enviado só pelo WhatsApp, sem número de registro, e a equipe confere tudo com você.</p>
                  </div>
                )}
                {submitError && (
                  <p className="form-error" role="alert">
                    <Icon name="alert" size={18} />
                    {submitError}
                  </p>
                )}
              </section>
            )}

            <div className="co-nav">
              {step > 0 ? (
                <button type="button" className="btn btn-ghost" onClick={() => setStep((s) => s - 1)}>
                  <Icon name="arrowLeft" size={18} />
                  Voltar
                </button>
              ) : (
                <Link to="/carrinho" className="btn btn-ghost">
                  <Icon name="arrowLeft" size={18} />
                  Carrinho
                </Link>
              )}
              {step < 3 ? (
                <button type="submit" className="btn btn-primary btn-lg">
                  Continuar
                </button>
              ) : (
                <button type="submit" className="btn btn-primary btn-lg co-send" disabled={sending}>
                  <Icon name="whatsapp" size={20} />
                  {sending ? 'Registrando pedido…' : 'Enviar pedido pelo WhatsApp'}
                </button>
              )}
            </div>
          </form>

          <aside className={`summary ${summaryOpen ? 'is-open' : ''}`} aria-label="Resumo do pedido">
            <h2>Resumo do pedido</h2>
            <SummaryLines lines={cart.lines} editable />
            <SummaryTotals totals={totals} pickup={pickup} showPixHint={payment !== 'pix'} loading={status === 'loading'} />
            <p className="summary-note">
              <Icon name="shield" size={16} />
              Conexão segura. Seus dados vão para a loja e para o WhatsApp dela, e não são usados para outra finalidade.
            </p>
          </aside>
        </div>
      </div>
    </div>
  )
}

const fromSaved = (a: SavedAddress): Partial<Draft> => ({
  method: 'entrega',
  cep: maskCep(a.cep),
  street: a.street,
  number: a.number,
  complement: a.complement ?? '',
  district: a.district,
  city: a.city,
  state: a.state,
})
