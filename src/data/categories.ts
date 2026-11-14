export interface Category {
  slug: string
  name: string
  description: string
  image: string
  /** aparece no menu principal */
  inMenu: boolean
}

export const CATEGORIES: Category[] = [
  {
    slug: 'capinhas',
    name: 'Capinhas',
    description: 'Silicone, transparente, antiimpacto e carteira. Cada capa tem o modelo exato do aparelho para as câmeras e botões encaixarem.',
    image: '/images/capa-silicone-laranja-frente.webp',
    inMenu: true,
  },
  {
    slug: 'peliculas',
    name: 'Películas',
    description: 'Vidro temperado 9H com bordas certas para cada tela, algumas com moldura que alinha a película sozinha.',
    image: '/images/pelicula-vidro-premium-iphone.webp',
    inMenu: true,
  },
  {
    slug: 'carregadores',
    name: 'Carregadores',
    description: 'Fontes USB-C de 25W a 65W e carregadores sem fio. Carga rápida para iPhone e Android.',
    image: '/images/carregador-duplo-usbc-35w-frente.webp',
    inMenu: true,
  },
  {
    slug: 'cabos',
    name: 'Cabos',
    description: 'Cabos trançados em nylon que aguentam a mochila, a tomada longe e o uso do dia a dia.',
    image: '/images/cabo-usbc-trancado-preto.webp',
    inMenu: true,
  },
  {
    slug: 'audio',
    name: 'Fones',
    description: 'Fones Bluetooth para chamadas, academia e música, compatíveis com iPhone e Android.',
    image: '/images/fone-bluetooth-tws-branco.webp',
    inMenu: true,
  },
  {
    slug: 'suportes',
    name: 'Suportes',
    description: 'Suportes de mesa, grips e apoios para chamada de vídeo, receita na cozinha e home office.',
    image: '/images/suporte-aluminio-giratorio.webp',
    inMenu: true,
  },
  {
    slug: 'magsafe',
    name: 'Magnéticos',
    description: 'Carteiras, grips e carregadores que prendem por ímã na traseira do celular ou da capa magnética.',
    image: '/images/carteira-magnetica-couro.webp',
    inMenu: false,
  },
  {
    slug: 'smartphones',
    name: 'Smartphones',
    description: 'Aparelhos novos com nota fiscal e garantia, nas versões de armazenamento disponíveis em estoque.',
    image: '/images/smartphone-5g-preto.webp',
    inMenu: true,
  },
  {
    slug: 'kits',
    name: 'Kits',
    description: 'Combinações prontas de capa, película e acessórios por um valor menor do que comprando separado.',
    image: '/images/kit-protecao-completa.webp',
    inMenu: false,
  },
]

export const getCategory = (slug?: string | null) => CATEGORIES.find((c) => c.slug === slug)

export function replaceCategories(next: Category[]) {
  CATEGORIES.splice(0, CATEGORIES.length, ...next)
}
