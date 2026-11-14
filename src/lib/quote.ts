import { useEffect, useRef, useState } from 'react'
import { rpc, errorMessage, isOnlineError } from './api'
import { estimateTotals, type PaymentMethod, type Totals } from './commerce'
import type { CartLine } from '../context/StoreContext'

export interface QuoteDelivery {
  method: 'entrega' | 'retirada'
  city?: string
  state?: string
}

interface RemoteTotals {
  subtotal: number
  coupon_code: string | null
  coupon_description: string | null
  coupon_discount: number
  coupon_message: string | null
  pix_discount: number
  shipping_cost: number | null
  shipping_label: string | null
  total: number
}

export const mapTotals = (t: RemoteTotals): Totals => ({
  subtotal: Number(t.subtotal),
  couponCode: t.coupon_code,
  couponDescription: t.coupon_description,
  couponDiscount: Number(t.coupon_discount),
  couponMessage: t.coupon_message,
  pixDiscount: Number(t.pix_discount),
  shippingCost: t.shipping_cost == null ? null : Number(t.shipping_cost),
  shippingLabel: t.shipping_label,
  total: Number(t.total),
  confirmed: true,
})

export const orderItems = (lines: CartLine[]) =>
  lines.filter((l) => l.variant && !l.variant.id.startsWith('local:')).map((l) => ({ variant_id: l.variant!.id, qty: l.qty }))

export const canOrderOnline = (lines: CartLine[]) => lines.length > 0 && lines.every((l) => l.variant && !l.variant.id.startsWith('local:'))

export type QuoteStatus = 'idle' | 'loading' | 'ok' | 'error' | 'offline'

/** Totais calculados pelo banco (cupom, Pix, frete), com estimativa local enquanto carrega */
export function useQuote(lines: CartLine[], coupon: string | null, payment?: PaymentMethod, delivery?: QuoteDelivery) {
  const subtotal = lines.reduce((a, l) => a + l.unit * l.qty, 0)
  const pickup = delivery?.method === 'retirada'
  const [state, setState] = useState<{ totals: Totals; status: QuoteStatus; error?: string }>(() => ({
    totals: estimateTotals(subtotal, payment, pickup),
    status: 'idle',
  }))
  const key = JSON.stringify([orderItems(lines), coupon, payment, delivery])
  const seq = useRef(0)

  useEffect(() => {
    const estimate = estimateTotals(subtotal, payment, pickup)
    if (!lines.length) {
      setState({ totals: estimate, status: 'idle' })
      return
    }
    if (!canOrderOnline(lines)) {
      setState({ totals: estimate, status: 'offline' })
      return
    }
    const id = ++seq.current
    setState((s) => ({ totals: s.status === 'ok' ? s.totals : estimate, status: 'loading' }))
    const t = window.setTimeout(() => {
      rpc<{ totals: RemoteTotals }>('quote_cart', {
        p: { items: orderItems(lines), coupon: coupon ?? '', payment: payment ?? '', delivery: delivery ?? {} },
      })
        .then((r) => id === seq.current && setState({ totals: mapTotals(r.totals), status: 'ok' }))
        .catch((e) => id === seq.current && setState({ totals: estimate, status: isOnlineError(e) ? 'offline' : 'error', error: errorMessage(e) }))
    }, 300)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return state
}
