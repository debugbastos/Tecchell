import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { readStorage, usePersistentState } from '../lib/hooks'
import { getProduct, getProductById, PRODUCTS, type Product, type Variant } from '../data/products'
import { findVariant, productImages, round2, unitPrice } from '../lib/commerce'
import { deviceLabel } from '../data/devices'
import { useAuth } from './AuthContext'
import { useCatalog } from './CatalogContext'
import { db, eq } from '../lib/api'

/* ================= Carrinho ================= */

export interface CartItem {
  key: string
  productId: string
  slug?: string
  color?: string
  model?: string
  storage?: string
  qty: number
}

export interface CartLine extends CartItem {
  product: Product
  variant?: Variant
  unit: number
  image: string
  details: string[]
  max: number
}

export const itemDetails = (i: Pick<CartItem, 'color' | 'model' | 'storage'>) => {
  const d: string[] = []
  if (i.color) d.push(`Cor: ${i.color}`)
  if (i.model) d.push(`Modelo: ${deviceLabel(i.model)}`)
  if (i.storage) d.push(`Armazenamento: ${i.storage}`)
  return d
}

const itemKey = (i: Pick<CartItem, 'slug' | 'productId' | 'color' | 'model' | 'storage'>) =>
  [i.slug || i.productId, i.color ?? '', i.model ?? '', i.storage ?? ''].join('|')

const resolveProduct = (i: Pick<CartItem, 'productId' | 'slug'>) => getProductById(i.productId) ?? (i.slug ? getProduct(i.slug) : undefined)

interface CartValue {
  items: CartItem[]
  lines: CartLine[]
  count: number
  subtotal: number
  coupon: string | null
  setCoupon: (c: string | null) => void
  add: (item: Omit<CartItem, 'key' | 'qty' | 'slug'>, qty?: number) => { ok: boolean; qty: number; reason?: string }
  setQty: (key: string, qty: number) => void
  remove: (key: string) => void
  clear: () => void
}

const CartContext = createContext<CartValue | null>(null)

/* ================= Listas (favoritos e comparação) ================= */

interface ListValue {
  ids: string[]
  has: (id: string) => boolean
  toggle: (id: string) => boolean
  remove: (id: string) => void
  clear: () => void
}
const WishlistContext = createContext<ListValue | null>(null)
const CompareContext = createContext<ListValue | null>(null)
export const COMPARE_LIMIT = 3

/* ================= Aparelho do cliente ================= */

interface DeviceValue {
  deviceId: string | null
  setDeviceId: (id: string | null) => void
}
const DeviceContext = createContext<DeviceValue | null>(null)

/* ================= Avisos (toasts) ================= */

export interface Toast {
  id: number
  title: string
  description?: string
  image?: string
  action?: { label: string; to: string }
  tone?: 'default' | 'error'
  leaving?: boolean
}
interface ToastValue {
  toasts: Toast[]
  notify: (t: Omit<Toast, 'id'>) => void
  dismiss: (id: number) => void
}
const ToastContext = createContext<ToastValue | null>(null)

/* ================= Painéis ================= */

type Panel = 'cart' | 'menu' | 'device' | 'notifications' | 'categories' | null
interface UIValue {
  panel: Panel
  open: (p: Exclude<Panel, null>) => void
  close: () => void
}
const UIContext = createContext<UIValue | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { version } = useCatalog()

  /* ---- avisos ---- */
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)
  const dismiss = useCallback((id: number) => {
    // sai com animação e só depois some da lista
    setToasts((t) => t.map((x) => (x.id === id ? { ...x, leaving: true } : x)))
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 240)
  }, [])
  const notify = useCallback(
    (t: Omit<Toast, 'id'>) => {
      const id = ++seq.current
      setToasts((prev) => [...prev.slice(-2), { ...t, id }])
      window.setTimeout(() => dismiss(id), 4500)
    },
    [dismiss],
  )
  const toast = useMemo(() => ({ toasts, notify, dismiss }), [toasts, notify, dismiss])

  /* ---- carrinho ---- */
  const [items, setItems] = usePersistentState<CartItem[]>('cart', [])
  const [coupon, setCoupon] = usePersistentState<string | null>('coupon', null)

  const lines = useMemo<CartLine[]>(
    () =>
      items.flatMap((i) => {
        const product = resolveProduct(i)
        if (!product) return []
        const variant = findVariant(product, i)
        return [
          {
            ...i,
            product,
            variant,
            unit: unitPrice(product, i.storage),
            image: productImages(product, i.color)[0],
            details: itemDetails(i),
            max: variant?.stock ?? 0,
          },
        ]
      }),
    // a versão do catálogo entra para recalcular preço e estoque quando o banco responde
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items, version],
  )

  const add = useCallback<CartValue['add']>(
    (item, qty = 1) => {
      const product = getProductById(item.productId)
      if (!product) return { ok: false, qty: 0, reason: 'Produto não encontrado.' }
      const variant = findVariant(product, item)
      if (!variant || variant.stock <= 0) return { ok: false, qty: 0, reason: 'Esta opção está esgotada.' }
      const full = { ...item, slug: product.slug }
      const key = itemKey(full)
      const existing = items.find((i) => i.key === key)
      const already = existing?.qty ?? 0
      const nextQty = Math.min(variant.stock, already + qty)
      if (nextQty === already) return { ok: false, qty: already, reason: `Temos ${variant.stock} unidade(s) desta opção.` }
      setItems((prev) =>
        existing ? prev.map((i) => (i.key === key ? { ...i, qty: nextQty } : i)) : [...prev, { ...full, key, qty: nextQty }],
      )
      return { ok: true, qty: nextQty }
    },
    [items, setItems],
  )

  const setQty = useCallback(
    (key: string, qty: number) =>
      setItems((prev) =>
        prev.map((i) => {
          if (i.key !== key) return i
          const p = resolveProduct(i)
          const max = p ? findVariant(p, i)?.stock ?? 1 : 1
          return { ...i, qty: Math.max(1, Math.min(Math.max(1, max), qty)) }
        }),
      ),
    [setItems],
  )

  const remove = useCallback((key: string) => setItems((prev) => prev.filter((i) => i.key !== key)), [setItems])
  const clear = useCallback(() => {
    setItems([])
    setCoupon(null)
  }, [setItems, setCoupon])

  /* carrinho salvo na conta: restaura ao entrar e guarda as mudanças (recuperação de carrinho) */
  const restoredFor = useRef<string | null>(null)
  useEffect(() => {
    if (!user || restoredFor.current === user.id || !PRODUCTS.some((p) => p.variants.some((v) => !v.id.startsWith('local:')))) return
    restoredFor.current = user.id
    if (readStorage<CartItem[]>('cart', []).length) return
    db.select<{ variant_id: string; qty: number }>('cart_items', 'select=variant_id,qty')
      .then(({ rows }) => {
        const restored: CartItem[] = []
        for (const r of rows) {
          const product = PRODUCTS.find((p) => p.variants.some((v) => v.id === r.variant_id))
          const v = product?.variants.find((x) => x.id === r.variant_id)
          if (!product || !v || v.stock <= 0) continue
          const it = { productId: product.id, slug: product.slug, color: v.color ?? undefined, storage: v.storage ?? undefined, model: v.deviceId ?? undefined }
          restored.push({ ...it, key: itemKey(it), qty: Math.min(r.qty, v.stock) })
        }
        if (restored.length) setItems(restored)
      })
      .catch(() => {})
  }, [user, version, setItems])

  useEffect(() => {
    if (!user) return
    const t = window.setTimeout(() => {
      const rows = lines
        .filter((l) => l.variant && !l.variant.id.startsWith('local:'))
        .map((l) => ({ variant_id: l.variant!.id, qty: Math.min(l.qty, 50) }))
      db.remove('cart_items', eq('user_id', user.id))
        .then(() => (rows.length ? db.insert('cart_items', rows) : null))
        .catch(() => {})
    }, 1500)
    return () => window.clearTimeout(t)
  }, [user, lines])

  const cart = useMemo<CartValue>(
    () => ({
      items,
      lines,
      count: lines.reduce((a, l) => a + l.qty, 0),
      subtotal: round2(lines.reduce((a, l) => a + l.unit * l.qty, 0)),
      coupon,
      setCoupon,
      add,
      setQty,
      remove,
      clear,
    }),
    [items, lines, coupon, setCoupon, add, setQty, remove, clear],
  )

  /* ---- favoritos (ligados à conta quando logado) e comparação ---- */
  const [wishIds, setWishIds] = usePersistentState<string[]>('wishlist', [])
  const [compareIds, setCompareIds] = usePersistentState<string[]>('compare', [])

  const syncedFor = useRef<string | null>(null)
  useEffect(() => {
    if (!user || syncedFor.current === user.id) return
    syncedFor.current = user.id
    db.select<{ product_id: string }>('favorites', 'select=product_id')
      .then(({ rows }) => {
        const remote = rows.map((r) => r.product_id)
        const local = readStorage<string[]>('wishlist', []).filter((id) => /^[0-9a-f-]{36}$/.test(id))
        const missing = local.filter((id) => !remote.includes(id))
        if (missing.length) db.insert('favorites', missing.map((product_id) => ({ product_id })), { upsert: true }).catch(() => {})
        setWishIds(Array.from(new Set([...remote, ...local])))
      })
      .catch(() => {})
  }, [user, setWishIds])

  const wishlist = useMemo<ListValue>(
    () => ({
      ids: wishIds,
      has: (id) => wishIds.includes(id),
      toggle: (id) => {
        const on = wishIds.includes(id)
        setWishIds((p) => (on ? p.filter((x) => x !== id) : [...p, id]))
        if (user && /^[0-9a-f-]{36}$/.test(id)) {
          const req = on
            ? db.remove('favorites', `${eq('user_id', user.id)}&${eq('product_id', id)}`)
            : db.insert('favorites', { product_id: id }, { upsert: true })
          req.catch(() => notify({ title: 'Não salvamos na sua conta', description: 'O favorito ficou só neste aparelho.', tone: 'error' }))
        }
        return true
      },
      remove: (id) => {
        setWishIds((p) => p.filter((x) => x !== id))
        if (user) db.remove('favorites', `${eq('user_id', user.id)}&${eq('product_id', id)}`).catch(() => {})
      },
      clear: () => {
        setWishIds([])
        if (user) db.remove('favorites', eq('user_id', user.id)).catch(() => {})
      },
    }),
    [wishIds, setWishIds, user, notify],
  )

  const compare = useMemo<ListValue>(
    () => ({
      ids: compareIds,
      has: (id) => compareIds.includes(id),
      toggle: (id) => {
        if (compareIds.includes(id)) {
          setCompareIds((p) => p.filter((x) => x !== id))
          return true
        }
        if (compareIds.length >= COMPARE_LIMIT) return false
        setCompareIds((p) => [...p, id])
        return true
      },
      remove: (id) => setCompareIds((p) => p.filter((x) => x !== id)),
      clear: () => setCompareIds([]),
    }),
    [compareIds, setCompareIds],
  )

  /* ---- aparelho ---- */
  const [deviceId, setDeviceId] = usePersistentState<string | null>('device', null)
  const device = useMemo(() => ({ deviceId, setDeviceId }), [deviceId, setDeviceId])

  /* ---- painéis ---- */
  const [panel, setPanel] = useState<Panel>(null)
  const ui = useMemo<UIValue>(() => ({ panel, open: (p) => setPanel(p), close: () => setPanel(null) }), [panel])

  return (
    <UIContext.Provider value={ui}>
      <ToastContext.Provider value={toast}>
        <DeviceContext.Provider value={device}>
          <WishlistContext.Provider value={wishlist}>
            <CompareContext.Provider value={compare}>
              <CartContext.Provider value={cart}>{children}</CartContext.Provider>
            </CompareContext.Provider>
          </WishlistContext.Provider>
        </DeviceContext.Provider>
      </ToastContext.Provider>
    </UIContext.Provider>
  )
}

const need = <T,>(v: T | null, name: string): T => {
  if (!v) throw new Error(`${name} fora do StoreProvider`)
  return v
}

export const useCart = () => need(useContext(CartContext), 'useCart')
export const useWishlist = () => need(useContext(WishlistContext), 'useWishlist')
export const useCompare = () => need(useContext(CompareContext), 'useCompare')
export const useDevice = () => need(useContext(DeviceContext), 'useDevice')
export const useToast = () => need(useContext(ToastContext), 'useToast')
export const useUI = () => need(useContext(UIContext), 'useUI')
