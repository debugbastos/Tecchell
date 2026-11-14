import { PRODUCTS, type Product } from '../data/products'
import { CATEGORIES, type Category } from '../data/categories'
import { DEVICES, deviceLabel, type Device } from '../data/devices'

export const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Palavras que o cliente usa → termo que existe no catálogo */
const SYNONYMS: Record<string, string> = {
  capinha: 'capa',
  capinhas: 'capa',
  capas: 'capa',
  case: 'capa',
  cover: 'capa',
  peliculas: 'pelicula',
  vidro: 'pelicula',
  protetor: 'pelicula',
  screen: 'pelicula',
  carregadores: 'carregador',
  fonte: 'carregador',
  fontes: 'carregador',
  tomada: 'carregador',
  charger: 'carregador',
  turbo: 'carregador',
  cabos: 'cabo',
  fio: 'cabo',
  cable: 'cabo',
  fones: 'fone',
  earbuds: 'fone',
  earbud: 'fone',
  airpods: 'fone',
  headphone: 'fone',
  ouvido: 'fone',
  audio: 'fone',
  suportes: 'suporte',
  stand: 'suporte',
  holder: 'suporte',
  apoio: 'suporte',
  popsocket: 'grip',
  magnetica: 'magsafe',
  magnetico: 'magsafe',
  ima: 'magsafe',
  celulares: 'celular',
  smartphones: 'celular',
  telefone: 'celular',
  aparelho: 'celular',
  typec: 'usb c',
  tipoc: 'usb c',
  iphones: 'iphone',
  ipone: 'iphone',
  aifone: 'iphone',
  samsumg: 'samsung',
  sansung: 'samsung',
}

const STOP = new Set(['de', 'da', 'do', 'para', 'pra', 'com', 'e', 'o', 'a', 'os', 'as', 'um', 'uma', 'no', 'na', 'meu', 'minha'])

const expandTokens = (q: string) =>
  normalize(q)
    .split(' ')
    .filter((t) => t && !STOP.has(t))
    .flatMap((t) => (SYNONYMS[t] ?? t).split(' '))

const lev = (a: string, b: string) => {
  if (Math.abs(a.length - b.length) > 2) return 3
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)])
  for (let j = 1; j <= b.length; j++) dp[0][j] = j
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
  return dp[a.length][b.length]
}

const index = new Map<string, { text: string; words: string[] }>()
export const resetSearchIndex = () => index.clear()
const productText = (p: Product) => {
  const hit = index.get(p.id)
  if (hit) return hit
  const cats = p.categories.map((c) => CATEGORIES.find((x) => x.slug === c)?.name ?? c)
  const devices = Array.isArray(p.compat) ? p.compat.map(deviceLabel) : []
  const colors = p.colors?.map((c) => c.name) ?? []
  const text = normalize([p.name, p.brand, ...cats, ...p.tags, ...devices, ...colors, p.short].join(' '))
  const entry = { text, words: Array.from(new Set(text.split(' '))) }
  index.set(p.id, entry)
  return entry
}

const tokenScore = (token: string, entry: { text: string; words: string[] }): number => {
  if (entry.words.includes(token)) return 3
  if (entry.words.some((w) => w.startsWith(token) && token.length >= 2)) return 2
  if (entry.text.includes(token)) return 1.5
  if (token.length >= 4) {
    const max = token.length >= 7 ? 2 : 1
    if (entry.words.some((w) => w.length >= 3 && lev(token, w) <= max)) return 1
  }
  return 0
}

export function searchProducts(query: string, list: Product[] = PRODUCTS): Product[] {
  const tokens = expandTokens(query)
  if (!tokens.length) return list
  const scored = list.map((p) => {
    const entry = productText(p)
    const scores = tokens.map((t) => tokenScore(t, entry))
    const all = scores.every((s) => s > 0)
    const total = scores.reduce((a, b) => a + b, 0) + (normalize(p.name).includes(normalize(query)) ? 4 : 0)
    return { p, all, total }
  })
  const strict = scored.filter((s) => s.all)
  const pool = strict.length ? strict : scored.filter((s) => s.total >= 3)
  return pool.sort((a, b) => b.total - a.total || a.p.salesRank - b.p.salesRank).map((s) => s.p)
}

export interface Suggestions {
  products: Product[]
  categories: Category[]
  devices: Device[]
}

export function suggest(query: string): Suggestions {
  const q = normalize(query)
  if (q.length < 2) return { products: [], categories: [], devices: [] }
  const tokens = expandTokens(query)
  const categories = CATEGORIES.filter((c) => {
    const n = normalize(c.name + ' ' + c.slug)
    return tokens.some((t) => n.includes(t) || (t.length >= 4 && n.split(' ').some((w) => lev(t, w) <= 1)))
  }).slice(0, 3)
  const tokenSet = new Set(tokens)
  const devices = DEVICES.filter((d) => {
    const n = normalize(`${d.brand} ${d.name}`)
    const own = normalize(d.name).split(' ')
    return own.every((t) => tokenSet.has(t)) || tokens.every((t) => n.includes(t)) || n.includes(q)
  })
    .sort((a, b) => b.name.length - a.name.length)
    .slice(0, 3)
  return { products: searchProducts(query).slice(0, 5), categories, devices }
}

export const POPULAR_SEARCHES = ['capinha iPhone 15', 'película', 'carregador rápido', 'cabo USB-C', 'fone bluetooth', 'suporte de mesa']
