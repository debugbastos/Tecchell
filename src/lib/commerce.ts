import { STORE } from '../config/store'
import { deviceLabel, getDevice } from '../data/devices'
import { getCategory } from '../data/categories'
import type { Product, Variant } from '../data/products'

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const money = (v: number) => brl.format(v).replace(/ /g, ' ')

export const round2 = (v: number) => Math.round(v * 100) / 100

export const pixPrice = (v: number) => round2(v * (1 - STORE.payments.pixDiscountPercent / 100))

/** Melhor parcelamento sem juros respeitando a parcela mínima */
export const installments = (v: number) => {
  const { interestFreeInstallments, minInstallmentValue } = STORE.payments
  const n = Math.max(1, Math.min(interestFreeInstallments, Math.floor(v / Math.max(1, minInstallmentValue))))
  return { n, value: round2(v / n) }
}

export const discountPercent = (p: Product) =>
  p.compareAt && p.compareAt > p.price ? Math.round((1 - p.price / p.compareAt) * 100) : 0

export const isOnSale = (p: Product) => discountPercent(p) > 0

export const unitPrice = (p: Product, storage?: string) => {
  const s = p.storage?.find((o) => o.label === storage)
  return round2(p.price + (s?.priceDelta ?? 0))
}

export const productImages = (p: Product, color?: string) => {
  const c = p.colors?.find((o) => o.name === color)
  return c?.images?.length ? c.images : p.images
}

export const primaryCategory = (p: Product) => getCategory(p.categories[0])

export const isCompatible = (p: Product, deviceId?: string | null) => {
  if (!deviceId) return true
  if (p.compat === 'universal' || p.compat === 'device') return true
  return p.compat.includes(deviceId)
}

/** Texto curto de compatibilidade para cards e listas */
export const compatSummary = (p: Product) => {
  if (p.compat === 'device') return ''
  if (p.compat === 'universal') return 'Serve em qualquer celular'
  const list = p.compat
  if (!list.length) return ''
  if (list.length === 1) return `Para ${deviceLabel(list[0])}`
  const brands = new Set(list.map((id) => getDevice(id)?.brand))
  if (brands.size === 1) {
    const first = getDevice(list[0])?.name
    const last = getDevice(list[list.length - 1])?.name
    return `${list.length} modelos, do ${first} ao ${last}`
  }
  return `${list.length} modelos compatíveis`
}

/** O produto tem uma variação por modelo de aparelho (capas e películas) */
export const variesByDevice = (p: Product) => p.variants.some((v) => !!v.deviceId)

export const needsModelChoice = (p: Product) => variesByDevice(p) && new Set(p.variants.map((v) => v.deviceId)).size > 1

export const modelOptions = (p: Product) => Array.from(new Set(p.variants.map((v) => v.deviceId).filter(Boolean))) as string[]

export interface Selection {
  color?: string
  storage?: string
  model?: string
}

export function findVariant(p: Product, sel: Selection): Variant | undefined {
  const color = p.colors?.length ? sel.color ?? null : null
  const storage = p.storage?.length ? sel.storage ?? null : null
  const device = variesByDevice(p) ? sel.model ?? null : null
  return p.variants.find((v) => (v.color ?? null) === color && (v.storage ?? null) === storage && (v.deviceId ?? null) === device)
}

/** Estoque da seleção; sem modelo escolhido, soma das variações compatíveis com o resto */
export function stockFor(p: Product, sel: Selection) {
  const v = findVariant(p, sel)
  if (v) return v.stock
  return p.variants
    .filter((x) => (!p.colors?.length || !sel.color || x.color === sel.color) && (!p.storage?.length || !sel.storage || x.storage === sel.storage))
    .reduce((a, x) => a + x.stock, 0)
}

export const stockLabel = (n: number) => {
  if (n <= 0) return { tone: 'out' as const, text: 'Esgotado' }
  if (n <= 3) return { tone: 'low' as const, text: n === 1 ? 'Última unidade' : `Últimas ${n} unidades` }
  return { tone: 'ok' as const, text: 'Em estoque' }
}

/* ---------------- totais estimados no navegador ----------------
   O valor que vale é o calculado pelo banco (quote_cart / place_order).
   Esta estimativa só preenche a tela enquanto a resposta não chega. */

export type PaymentMethod = 'pix' | 'credito' | 'debito' | 'dinheiro'

export interface Totals {
  subtotal: number
  couponCode: string | null
  couponDescription: string | null
  couponDiscount: number
  couponMessage: string | null
  pixDiscount: number
  shippingCost: number | null
  shippingLabel: string | null
  total: number
  /** true quando veio do servidor */
  confirmed: boolean
}

export const estimateTotals = (subtotal: number, payment?: PaymentMethod, pickup?: boolean): Totals => {
  const pix = payment === 'pix' ? round2((subtotal * STORE.payments.pixDiscountPercent) / 100) : 0
  return {
    subtotal: round2(subtotal),
    couponCode: null,
    couponDescription: null,
    couponDiscount: 0,
    couponMessage: null,
    pixDiscount: pix,
    shippingCost: pickup ? 0 : null,
    shippingLabel: pickup ? 'Retirada na loja' : null,
    total: round2(subtotal - pix),
    confirmed: false,
  }
}

export const freeShippingGap = (afterCoupon: number) => {
  const t = STORE.delivery.freeShippingFrom
  if (t == null) return null
  return { threshold: t, missing: Math.max(0, round2(t - afterCoupon)), reached: afterCoupon >= t }
}

export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
