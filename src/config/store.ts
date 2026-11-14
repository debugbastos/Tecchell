/**
 * CONFIGURAÇÃO DA LOJA
 * ------------------------------------------------------------------
 * Estes são só os valores iniciais. Os dados reais ficam no banco
 * (tabela settings) e são editados no painel em Configurações:
 * razão social, CNPJ, endereço, horários, pagamentos e entrega.
 * Campos vazios não aparecem no site.
 */

export interface StoreHours {
  days: string
  time: string
}

export interface LocalCity {
  city: string
  state: string
  price: number
  days?: string
}

export const STORE = {
  name: 'Techcell',
  tagline: 'Acessórios para celular',
  siteUrl: '',

  legalName: '',
  cnpj: '',

  whatsappNumber: '5532985137560',
  whatsappDisplay: '(32) 98513-7560',
  email: '',
  instagram: '',

  address: { street: '', district: '', city: '', state: '', cep: '' },
  hours: [] as StoreHours[],

  payments: {
    pixDiscountPercent: 5,
    interestFreeInstallments: 6,
    maxInstallments: 12,
    minInstallmentValue: 20,
    methods: { pix: true, credito: true, debito: true, dinheiro: true } as Record<string, boolean>,
  },

  delivery: {
    localPickup: true,
    freeShippingFrom: 199 as number | null,
    freeShippingLabel: 'entrega local',
    localCities: [] as LocalCity[],
    nationalLabel: 'Correios ou transportadora – valor informado no atendimento',
  },

  social: { instagram: '', facebook: '', tiktok: '', youtube: '' },
  analytics: { gaId: '', gscToken: '' },

  /** Prazos legais (CDC). Não reduza estes valores. */
  returnDays: 7,
  warrantyDays: 90,
  expireHours: 72,
}

type Json = Record<string, unknown>
const str = (v: unknown, d = '') => (typeof v === 'string' ? v : d)
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'string' && v !== '' && !isNaN(+v) ? +v : d)

/** Aplica as configurações vindas do banco (get_catalog.settings) */
export function applySettings(s: Json | null | undefined) {
  if (!s) return
  const store = (s.store ?? {}) as Json
  const pay = (s.payments ?? {}) as Json
  const del = (s.delivery ?? {}) as Json
  const pol = (s.policies ?? {}) as Json
  const site = (s.site ?? {}) as Json
  const orders = (s.orders ?? {}) as Json
  const addr = (store.address ?? {}) as Json

  STORE.name = str(store.name, STORE.name)
  STORE.tagline = str(store.tagline, STORE.tagline)
  STORE.siteUrl = str(store.siteUrl, STORE.siteUrl)
  STORE.legalName = str(store.legalName)
  STORE.cnpj = str(store.cnpj)
  STORE.email = str(store.email)
  STORE.instagram = str(store.instagram).replace(/^@/, '')
  if (str(store.whatsapp)) STORE.whatsappNumber = str(store.whatsapp).replace(/\D/g, '')
  if (str(store.whatsappDisplay)) STORE.whatsappDisplay = str(store.whatsappDisplay)
  STORE.address = {
    street: str(addr.street),
    district: str(addr.district),
    city: str(addr.city),
    state: str(addr.state),
    cep: str(addr.cep),
  }
  STORE.hours = Array.isArray(store.hours) ? (store.hours as StoreHours[]).filter((h) => h && h.days && h.time) : []

  STORE.payments = {
    pixDiscountPercent: num(pay.pixDiscountPercent, 5),
    interestFreeInstallments: num(pay.interestFreeInstallments, 6),
    maxInstallments: num(pay.maxInstallments, 12),
    minInstallmentValue: num(pay.minInstallmentValue, 20),
    methods: { pix: true, credito: true, debito: true, dinheiro: true, ...((pay.methods as Record<string, boolean>) ?? {}) },
  }
  STORE.delivery = {
    localPickup: del.localPickup !== false,
    freeShippingFrom: del.freeShippingFrom === null || del.freeShippingFrom === '' ? null : num(del.freeShippingFrom, 199),
    freeShippingLabel: 'entrega local',
    localCities: Array.isArray(del.localCities) ? (del.localCities as LocalCity[]) : [],
    nationalLabel: str(del.nationalLabel, STORE.delivery.nationalLabel),
  }
  STORE.returnDays = Math.max(7, num(pol.returnDays, 7))
  STORE.warrantyDays = Math.max(90, num(pol.warrantyDays, 90))
  STORE.expireHours = num(orders.expireHours, 72)
  const social = (site.social ?? {}) as Json
  STORE.social = {
    instagram: str(social.instagram) || STORE.instagram,
    facebook: str(social.facebook),
    tiktok: str(social.tiktok),
    youtube: str(social.youtube),
  }
  const an = (site.analytics ?? {}) as Json
  STORE.analytics = {
    gaId: /^G-[A-Z0-9]{4,}$/.test(str(an.gaId)) ? str(an.gaId) : '',
    gscToken: str(an.gscToken).replace(/[^A-Za-z0-9_-]/g, ''),
  }
}

export const fullAddress = () => {
  const a = STORE.address
  if (!a.street) return ''
  return [a.street, a.district, a.city && `${a.city}${a.state ? ` – ${a.state}` : ''}`, a.cep && `CEP ${a.cep}`].filter(Boolean).join(', ')
}

export const mapsUrl = () =>
  fullAddress() ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${STORE.name} ${fullAddress()}`)}` : ''

export const instagramUrl = () => (STORE.social.instagram ? `https://instagram.com/${STORE.social.instagram.replace(/^@/, '')}` : '')

/** Dados que a lei pede visíveis no site (Decreto 7.962/2013) e que ainda faltam */
export const missingLegalData = () => {
  const out: string[] = []
  if (!STORE.legalName) out.push('razão social')
  if (!STORE.cnpj) out.push('CNPJ')
  if (!fullAddress()) out.push('endereço físico')
  if (!STORE.email) out.push('e-mail de atendimento')
  return out
}
