import { rpc } from './api'
import { applySettings } from '../config/store'
import { replaceProducts, type Product } from '../data/products'
import { replaceCategories, type Category } from '../data/categories'
import { replaceDevices, type Device } from '../data/devices'
import { resetSearchIndex } from './search'
import { readStorage, writeStorage } from './hooks'

/* ---------- conteúdo editável no painel ---------- */
export interface Banner {
  id: string
  placement: 'hero' | 'promo'
  eyebrow?: string | null
  title: string
  subtitle?: string | null
  cta_label?: string | null
  cta_link?: string | null
  secondary_label?: string | null
  secondary_link?: string | null
  image: string
  image_mobile?: string | null
  badge?: string | null
  position: number
}

export interface Inspiration {
  id: string
  title: string
  subtitle?: string | null
  image: string
  link: string
  position: number
}

/** Conteúdo de reserva igual ao cadastrado no banco */
export const CONTENT: { banners: Banner[]; inspirations: Inspiration[]; source: 'local' | 'cache' | 'remote'; updatedAt: string | null } = {
  source: 'local',
  updatedAt: null,
  banners: [
    {
      id: 'b1', placement: 'hero', position: 0,
      eyebrow: 'Escolha pelo modelo',
      title: 'Acessórios que encaixam no seu celular de primeira.',
      subtitle: 'Capinhas, películas, carregadores e cabos separados por modelo. Diga qual é o seu aparelho e mostramos só o que serve nele.',
      cta_label: 'Ver produtos', cta_link: '/loja', secondary_label: 'Escolher meu celular', secondary_link: '#aparelho',
      image: '/images/hero-acessorios-techcell.webp', badge: 'Novidades',
    },
    {
      id: 'b2', placement: 'hero', position: 1,
      eyebrow: 'Carregadores GaN',
      title: 'Uma tomada para o celular, o fone e o notebook.',
      subtitle: 'O carregador de 65W divide a potência entre três portas e esquenta menos que uma fonte comum.',
      cta_label: 'Ver carregadores', cta_link: '/categoria/carregadores', secondary_label: 'Ver o de 65W', secondary_link: '/produto/carregador-gan-65w-3-portas',
      image: '/images/banner-carregadores-carga-rapida.webp',
    },
    {
      id: 'b3', placement: 'hero', position: 2,
      eyebrow: 'Linha magnética',
      title: 'Capa, carteira e carregador que prendem por ímã.',
      subtitle: 'Encaixe firme na traseira do iPhone ou em qualquer capa com anel magnético.',
      cta_label: 'Ver magnéticos', cta_link: '/categoria/magsafe',
      image: '/images/banner-capas-magsafe-coloridas.webp',
    },
    {
      id: 'b4', placement: 'promo', position: 3,
      eyebrow: 'Ofertas', title: 'Preço baixo enquanto durar o estoque.', subtitle: 'Capinhas, fones e carregadores com desconto.',
      cta_label: 'Ver ofertas', cta_link: '/ofertas', image: '/images/banner-pilha-capas.webp',
    },
  ],
  inspirations: [
    { id: 'i1', position: 0, title: 'Mesa organizada', subtitle: 'Suportes, cabos longos e carregadores para home office', image: '/images/banner-suportes-setup.webp', link: '/loja?tag=mesa' },
    { id: 'i2', position: 1, title: 'Para viajar', subtitle: 'Carregadores compactos, cabos e fone na mochila', image: '/images/cabo-usbc-trancado-preto-notebook.webp', link: '/loja?tag=viagem' },
    { id: 'i3', position: 2, title: 'Tudo magnético', subtitle: 'Grips, carteiras e carregadores que prendem por ímã', image: '/images/grip-magnetico-celular.webp', link: '/categoria/magsafe' },
    { id: 'i4', position: 3, title: 'Carga rápida', subtitle: 'De 25W a 65W para iPhone, Android e notebook', image: '/images/carregador-gan-65w.webp', link: '/categoria/carregadores' },
    { id: 'i5', position: 4, title: 'Proteção completa', subtitle: 'Capas reforçadas e películas de vidro', image: '/images/capa-antiimpacto-armor.webp', link: '/loja?tag=protecao' },
  ],
}

/* ---------- formato devolvido por get_catalog ---------- */
interface RemoteProduct {
  id: string
  sku: string | null
  slug: string
  name: string
  brand: string | null
  model: string | null
  price: number
  compare_at: number | null
  short: string | null
  description: string | null
  highlights: string[]
  specs: [string, string][] | { label: string; value: string }[]
  warnings: string[]
  in_box: string[]
  badges: string[]
  tags: string[]
  images: string[]
  video_url: string | null
  compat_mode: 'universal' | 'devices' | 'device'
  compat_note: string | null
  requires_model: boolean
  featured: boolean
  created_at: string
  rank: number
  rating: { average: number; count: number } | null
  categories: string[]
  devices: string[]
  colors: { name: string; hex: string; images: string[] }[]
  storage: { label: string; price_delta: number }[]
  variants: { id: string; color: string | null; storage: string | null; device_id: string | null; stock: number }[]
}

export interface RemoteCatalog {
  generated_at: string
  settings: Record<string, unknown>
  categories: { slug: string; name: string; description: string | null; image: string | null; icon: string | null; position: number; in_menu: boolean }[]
  devices: { id: string; brand: string; name: string; port: 'usb-c' | 'lightning'; magsafe: boolean }[]
  products: RemoteProduct[]
  banners: Banner[]
  inspirations: Inspiration[]
}

const mapSpecs = (s: RemoteProduct['specs']): [string, string][] =>
  (s ?? []).map((x) => (Array.isArray(x) ? [String(x[0]), String(x[1])] : [String(x.label), String(x.value)])) as [string, string][]

export const mapProduct = (r: RemoteProduct): Product => ({
  id: r.id,
  sku: r.sku ?? undefined,
  slug: r.slug,
  name: r.name,
  brand: r.brand ?? 'Techcell',
  model: r.model ?? undefined,
  categories: r.categories ?? [],
  price: Number(r.price),
  compareAt: r.compare_at != null ? Number(r.compare_at) : undefined,
  variants: (r.variants ?? []).map((v) => ({ id: v.id, color: v.color, storage: v.storage, deviceId: v.device_id, stock: v.stock })),
  stock: (r.variants ?? []).reduce((a, v) => a + v.stock, 0),
  images: r.images?.length ? r.images : ['/images/hero-acessorios-techcell.webp'],
  colors: r.colors?.length ? r.colors.map((c) => ({ name: c.name, hex: c.hex, images: c.images?.length ? c.images : undefined })) : undefined,
  storage: r.storage?.length ? r.storage.map((s) => ({ label: s.label, priceDelta: Number(s.price_delta) })) : undefined,
  compat: r.compat_mode === 'universal' ? 'universal' : r.compat_mode === 'device' ? 'device' : r.devices ?? [],
  compatMode: r.compat_mode,
  requiresModel: r.requires_model,
  compatNote: r.compat_note ?? undefined,
  short: r.short ?? '',
  description: (r.description ?? '').split(/\n{2,}/).map((x) => x.trim()).filter(Boolean),
  highlights: r.highlights ?? [],
  specs: mapSpecs(r.specs),
  warnings: r.warnings ?? [],
  inBox: r.in_box ?? [],
  badges: (r.badges ?? []).filter((b): b is 'novo' | 'oferta' => b === 'novo' || b === 'oferta'),
  tags: r.tags ?? [],
  createdAt: r.created_at,
  salesRank: r.rank,
  rating: r.rating ?? undefined,
  featured: r.featured,
  videoUrl: r.video_url ?? undefined,
})

export function applyCatalog(c: RemoteCatalog, source: 'cache' | 'remote') {
  applySettings(c.settings)
  if (c.devices?.length)
    replaceDevices(c.devices.map<Device>((d) => ({ id: d.id, brand: d.brand, name: d.name, port: d.port, magsafe: d.magsafe })))
  if (c.categories?.length)
    replaceCategories(
      c.categories.map<Category>((x) => ({
        slug: x.slug,
        name: x.name,
        description: x.description ?? '',
        image: x.image ?? '/images/hero-acessorios-techcell.webp',
        inMenu: x.in_menu,
      })),
    )
  replaceProducts((c.products ?? []).map(mapProduct))
  CONTENT.banners = c.banners ?? []
  CONTENT.inspirations = c.inspirations ?? []
  CONTENT.source = source
  CONTENT.updatedAt = c.generated_at
  resetSearchIndex()
}

const CACHE_KEY = 'catalog-v1'

/** Aplica a última cópia salva antes do primeiro desenho da página */
export function applyCachedCatalog() {
  const cached = readStorage<RemoteCatalog | null>(CACHE_KEY, null)
  if (cached?.products?.length) {
    applyCatalog(cached, 'cache')
    return true
  }
  return false
}

export async function loadCatalog() {
  const c = await rpc<RemoteCatalog>('get_catalog')
  if (!c || !Array.isArray(c.products)) throw new Error('Catálogo inválido')
  applyCatalog(c, 'remote')
  writeStorage(CACHE_KEY, c)
  return c
}
