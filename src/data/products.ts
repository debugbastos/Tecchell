import { GROUP } from './devices'

/**
 * CATÁLOGO
 * ------------------------------------------------------------------
 * Para cadastrar um produto novo, copie um item, troque o id/slug
 * (únicos) e coloque as fotos em /public/images. Preços e estoques
 * abaixo são exemplos: ajuste para os valores reais.
 */

export interface ColorOption {
  name: string
  hex: string
  images?: string[]
}

export interface StorageOption {
  label: string
  priceDelta: number
}

export type Badge = 'novo' | 'mais-vendido' | 'oferta'

/** Combinação vendável (cor × armazenamento × modelo do aparelho) com estoque próprio */
export interface Variant {
  id: string
  color?: string | null
  storage?: string | null
  deviceId?: string | null
  stock: number
}

export interface Product {
  id: string
  variants: Variant[]
  sku?: string
  model?: string
  videoUrl?: string
  featured?: boolean
  compatMode?: 'universal' | 'devices' | 'device'
  slug: string
  name: string
  brand: string
  /** a primeira é a categoria principal */
  categories: string[]
  price: number
  compareAt?: number
  stock: number
  images: string[]
  colors?: ColorOption[]
  storage?: StorageOption[]
  /** ids de aparelhos compatíveis, 'universal' ou 'device' (o próprio produto é um celular) */
  compat: string[] | 'universal' | 'device'
  /** se true, o cliente escolhe o modelo do aparelho na compra (capas e películas) */
  requiresModel?: boolean
  compatNote?: string
  short: string
  description: string[]
  highlights: string[]
  specs: [string, string][]
  warnings?: string[]
  inBox?: string[]
  badges?: Badge[]
  tags: string[]
  createdAt: string
  salesRank: number
  rating?: { average: number; count: number }
}

const img = (name: string) => `/images/${name}.webp`

type SeedProduct = Omit<Product, 'variants'>

const SEED: SeedProduct[] = [
  {
    id: 'p01',
    slug: 'capa-silicone-aveludada',
    name: 'Capa de silicone aveludada',
    brand: 'Techcell',
    categories: ['capinhas'],
    price: 89.9,
    compareAt: 119.9,
    stock: 42,
    images: [img('capa-silicone-laranja-frente')],
    colors: [
      {
        name: 'Laranja',
        hex: '#F26B1D',
        images: [
          img('capa-silicone-laranja-frente'),
          img('capa-silicone-laranja-traseira'),
          img('capa-silicone-laranja-angulo'),
          img('capa-silicone-laranja-cantos'),
          img('capa-silicone-laranja-interior'),
          img('capa-silicone-laranja-prato'),
        ],
      },
      { name: 'Azul-marinho', hex: '#1F2F4D', images: [img('capa-silicone-azul-marinho')] },
      { name: 'Preta', hex: '#1E1F21', images: [img('capa-silicone-preta-interior')] },
    ],
    compat: GROUP.iphonesUntil16Pro,
    requiresModel: true,
    short: 'Silicone com toque aveludado, forro de microfibra e borda que protege tela e câmera.',
    description: [
      'A capa que a gente mais vende no balcão. O silicone tem acabamento aveludado, então o celular não escorrega da mão nem da mesa, e o forro de microfibra por dentro evita aqueles riscos finos na traseira.',
      'A borda fica um pouco acima da tela e do conjunto de câmeras: se o celular cair de frente ou de costas, quem encosta no chão é a capa.',
    ],
    highlights: [
      'Toque aveludado que não escorrega',
      'Forro interno de microfibra',
      'Borda elevada na tela e na câmera',
      'Funciona com carregador sem fio',
    ],
    specs: [
      ['Material', 'Silicone líquido'],
      ['Interior', 'Microfibra'],
      ['Espessura', '1,5 mm'],
      ['Botões', 'Cobertos, com clique firme'],
      ['Carregamento sem fio', 'Compatível'],
    ],
    warnings: ['Escolha o modelo exato do seu iPhone: a posição das câmeras muda entre as versões.'],
    inBox: ['1 capa'],
    badges: ['oferta'],
    featured: true,
    tags: ['capa', 'silicone', 'iphone', 'laranja', 'azul', 'preta'],
    createdAt: '2026-06-02',
    salesRank: 1,
  },
  {
    id: 'p02',
    slug: 'pelicula-vidro-premium-9h',
    name: 'Película de vidro premium 9H',
    brand: 'Crystal Shield',
    categories: ['peliculas'],
    price: 49.9,
    stock: 80,
    images: [img('pelicula-vidro-premium-iphone')],
    compat: ['iphone-14-pro', 'iphone-15', 'iphone-15-pro', 'iphone-16', 'iphone-16-pro'],
    requiresModel: true,
    short: 'Vidro temperado 9H com bordas 2,5D e camada que não deixa marca de dedo.',
    description: [
      'Vidro temperado de 0,33 mm que mantém o toque e o brilho da tela original. A camada oleofóbica faz o dedo deslizar e reduz as marcas de gordura.',
      'Instalamos na loja sem custo, se você comprar para retirar.',
    ],
    highlights: ['Dureza 9H', 'Bordas arredondadas 2,5D', 'Antimarcas de dedo', 'Instalação grátis na retirada'],
    specs: [
      ['Material', 'Vidro temperado'],
      ['Dureza', '9H'],
      ['Espessura', '0,33 mm'],
      ['Bordas', '2,5D'],
      ['Transparência', 'Acima de 99%'],
    ],
    warnings: ['Não cobre a borda curva da tela: use com capa para proteção completa.'],
    inBox: ['1 película', 'Lenço úmido', 'Flanela', 'Adesivo removedor de poeira'],
    featured: true,
    tags: ['pelicula', 'vidro', 'protetor de tela', 'iphone'],
    createdAt: '2026-05-10',
    salesRank: 2,
  },
  {
    id: 'p03',
    slug: 'capa-transparente-magsafe',
    name: 'Capa transparente com MagSafe',
    brand: 'Techcell',
    categories: ['capinhas', 'magsafe'],
    price: 99.9,
    stock: 35,
    images: [img('capa-transparente-magsafe')],
    compat: GROUP.iphones,
    requiresModel: true,
    short: 'Policarbonato transparente com anel magnético para carteiras, grips e carregadores.',
    description: [
      'Mostra a cor original do iPhone e mantém o encaixe magnético: carteira, grip e carregador MagSafe prendem firme através da capa.',
      'As laterais em TPU absorvem o impacto e deixam a pegada mais segura que o policarbonato puro.',
    ],
    highlights: ['Anel magnético embutido', 'Laterais que absorvem impacto', 'Tratamento contra amarelamento'],
    specs: [
      ['Material', 'Policarbonato e TPU'],
      ['Ímã', 'Anel N52 compatível com MagSafe'],
      ['Espessura', '1,2 mm'],
      ['Carregamento sem fio', 'Compatível'],
    ],
    warnings: ['O tratamento antiamarelamento reduz, mas não impede totalmente, o tom amarelado com o uso.'],
    inBox: ['1 capa'],
    tags: ['capa', 'transparente', 'magsafe', 'magnetica', 'iphone'],
    createdAt: '2026-07-14',
    salesRank: 3,
  },
  {
    id: 'p04',
    slug: 'carregador-usb-c-25w',
    name: 'Carregador USB-C 25W',
    brand: 'Voltronic',
    categories: ['carregadores'],
    price: 89.9,
    stock: 50,
    images: [img('carregador-usbc-25w-frente'), img('carregador-usbc-25w-lateral')],
    compat: 'universal',
    compatNote: 'Carrega qualquer celular com cabo USB-C. Carga rápida em aparelhos com Power Delivery (iPhone) ou PPS (Samsung).',
    short: 'Fonte compacta de 25W com carga rápida para iPhone e Samsung.',
    description: [
      'Do tamanho de uma fonte comum, mas com 25W: leva um iPhone de 0 a 50% em cerca de 30 minutos e ativa o Super Fast Charging dos Galaxy.',
      'Tem proteção contra superaquecimento, sobrecarga e curto-circuito.',
    ],
    highlights: ['25W Power Delivery e PPS', 'Protege contra superaquecimento', 'Tomada padrão brasileiro'],
    specs: [
      ['Potência', '25W'],
      ['Saída', '1x USB-C'],
      ['Protocolos', 'PD 3.0 e PPS'],
      ['Entrada', '100–240V (bivolt)'],
      ['Certificação', 'Anatel'],
    ],
    warnings: ['Cabo vendido separadamente.'],
    inBox: ['1 carregador'],
    tags: ['carregador', 'fonte', 'usb-c', 'carga rapida', 'tomada'],
    createdAt: '2026-04-20',
    salesRank: 4,
  },
  {
    id: 'p05',
    slug: 'cabo-usb-c-trancado-2m',
    name: 'Cabo USB-C trançado 2 m',
    brand: 'Techcell',
    categories: ['cabos'],
    price: 59.9,
    stock: 70,
    images: [img('cabo-usbc-trancado-preto'), img('cabo-usbc-trancado-preto-notebook')],
    compat: GROUP.usbC,
    compatNote: 'USB-C nas duas pontas. Serve em iPhone 15 ou mais novo, Androids com USB-C, iPad e notebooks.',
    short: 'Nylon trançado de 2 metros, 60W, com velcro para guardar enrolado.',
    description: [
      'Dois metros para alcançar a tomada atrás da cama ou do sofá. A trança de nylon aguenta dobra e puxão bem mais que o cabo de borracha.',
      'Suporta 60W, então também carrega iPad e notebook com USB-C.',
    ],
    highlights: ['2 metros', 'Até 60W', 'Nylon trançado', 'Velcro organizador'],
    specs: [
      ['Comprimento', '2 m'],
      ['Conectores', 'USB-C para USB-C'],
      ['Potência máxima', '60W'],
      ['Dados', '480 Mbps'],
      ['Revestimento', 'Nylon trançado'],
    ],
    inBox: ['1 cabo'],
    featured: true,
    tags: ['cabo', 'usb-c', 'tipo c', 'trancado', 'nylon', 'fio'],
    createdAt: '2026-03-18',
    salesRank: 5,
  },
  {
    id: 'p06',
    slug: 'fone-bluetooth-tws',
    name: 'Fone Bluetooth sem fio',
    brand: 'Techcell',
    categories: ['audio'],
    price: 199.9,
    compareAt: 249.9,
    stock: 24,
    images: [img('fone-bluetooth-tws-branco')],
    compat: 'universal',
    compatNote: 'Bluetooth 5.3: funciona com iPhone, Android, tablet e notebook.',
    short: 'Fone intra-auricular com 6 h de bateria, estojo com mais 24 h e redução de ruído nas chamadas.',
    description: [
      'Conecta sozinho quando você abre o estojo. São 6 horas de música por carga e mais 24 horas guardadas no estojo.',
      'Os microfones filtram o barulho em volta durante as ligações, e a resistência a suor aguenta o treino.',
    ],
    highlights: ['6 h de bateria + 24 h no estojo', 'Redução de ruído nas chamadas', 'Resistente a suor (IPX4)', 'Bluetooth 5.3'],
    specs: [
      ['Conexão', 'Bluetooth 5.3'],
      ['Bateria', '6 h (fone) + 24 h (estojo)'],
      ['Recarga', 'USB-C'],
      ['Resistência', 'IPX4'],
      ['Controles', 'Toque'],
    ],
    inBox: ['2 fones', 'Estojo carregador', '3 pares de borrachas', 'Cabo USB-C'],
    badges: ['oferta'],
    tags: ['fone', 'bluetooth', 'earbuds', 'tws', 'audio', 'sem fio'],
    createdAt: '2026-08-01',
    salesRank: 6,
  },
  {
    id: 'p07',
    slug: 'capa-translucida-laranja',
    name: 'Capa translúcida laranja',
    brand: 'Fluid',
    categories: ['capinhas'],
    price: 79.9,
    stock: 18,
    images: [
      img('capa-translucida-laranja-frente'),
      img('capa-translucida-laranja-angulo'),
      img('capa-translucida-laranja-lateral'),
      img('capa-translucida-laranja-mao'),
      img('capa-translucida-laranja-caixa'),
    ],
    compat: GROUP.iphonesUntil16Pro,
    requiresModel: true,
    short: 'Traseira fosca translúcida com laterais laranja e botões em alumínio.',
    description: [
      'A traseira fosca deixa ver a cor do iPhone sem pegar marca de dedo. As laterais em laranja dão a pegada e os botões em alumínio têm clique firme.',
    ],
    highlights: ['Traseira fosca antimarcas', 'Botões em alumínio', 'Borda elevada na câmera'],
    specs: [
      ['Material', 'Policarbonato fosco e TPU'],
      ['Espessura', '1,3 mm'],
      ['Carregamento sem fio', 'Compatível'],
    ],
    inBox: ['1 capa'],
    badges: ['novo'],
    tags: ['capa', 'translucida', 'fosca', 'laranja', 'iphone'],
    createdAt: '2026-10-28',
    salesRank: 9,
  },
  {
    id: 'p08',
    slug: 'capa-carteira-com-suporte',
    name: 'Capa carteira com suporte',
    brand: 'Techcell',
    categories: ['capinhas'],
    price: 109.9,
    stock: 9,
    images: [img('capa-carteira-laranja-suporte'), img('capa-carteira-laranja-bolso')],
    colors: [{ name: 'Laranja', hex: '#F26B1D' }],
    compat: ['iphone-14-pro', 'iphone-15-pro', 'iphone-15-pro-max', 'iphone-16-pro'],
    requiresModel: true,
    short: 'Bolso traseiro para até dois cartões que vira apoio para assistir vídeo.',
    description: [
      'Saia só com o celular: o bolso traseiro guarda até dois cartões e a aba dobra para virar apoio na horizontal.',
    ],
    highlights: ['Bolso para 2 cartões', 'Aba vira suporte', 'Interior em microfibra'],
    specs: [
      ['Material', 'Silicone e microfibra'],
      ['Capacidade', 'Até 2 cartões'],
      ['Carregamento sem fio', 'Retire os cartões antes'],
    ],
    warnings: ['Não carregue sem fio com cartões no bolso: o calor e o ímã podem danificar a tarja.'],
    inBox: ['1 capa'],
    tags: ['capa', 'carteira', 'suporte', 'cartao', 'laranja', 'iphone'],
    createdAt: '2026-09-09',
    salesRank: 12,
  },
  {
    id: 'p09',
    slug: 'carregador-gan-65w-3-portas',
    name: 'Carregador GaN 65W com 3 portas',
    brand: 'Voltronic',
    categories: ['carregadores'],
    price: 229.9,
    stock: 8,
    images: [img('carregador-gan-65w'), img('banner-carregadores-carga-rapida')],
    compat: 'universal',
    compatNote: 'Dois USB-C e um USB-A. Carrega celular, tablet e notebook com USB-C ao mesmo tempo.',
    short: 'Uma tomada para celular, fone e notebook. Tecnologia GaN, que esquenta menos.',
    description: [
      'O nitreto de gálio (GaN) permite colocar 65W num carregador do tamanho de uma fonte de celular comum. Com ele você deixa em casa o carregador grande do notebook.',
      'A potência é dividida automaticamente entre as portas conforme o que estiver ligado.',
    ],
    highlights: ['65W no total', '2x USB-C + 1x USB-A', 'Tecnologia GaN', 'Carrega notebook'],
    specs: [
      ['Potência total', '65W'],
      ['Portas', '2x USB-C, 1x USB-A'],
      ['Protocolos', 'PD 3.0, PPS, QC 3.0'],
      ['Entrada', '100–240V (bivolt)'],
    ],
    inBox: ['1 carregador'],
    badges: ['novo'],
    tags: ['carregador', 'gan', '65w', 'notebook', 'fonte', 'turbo'],
    createdAt: '2026-10-15',
    salesRank: 10,
  },
  {
    id: 'p10',
    slug: 'carregador-sem-fio-magnetico-15w',
    name: 'Carregador sem fio magnético 15W',
    brand: 'Techcell',
    categories: ['carregadores', 'magsafe'],
    price: 179.9,
    stock: 13,
    images: [img('carregador-sem-fio-magnetico')],
    compat: GROUP.magsafe,
    compatNote: 'Encaixa por ímã em iPhone 13 ou mais novo. Androids com carregamento Qi funcionam com uma capa magnética.',
    short: 'Prende na traseira por ímã e carrega sem precisar acertar a posição.',
    description: [
      'O ímã alinha o carregador sozinho, então dá para usar o celular enquanto carrega. O corpo em alumínio dissipa o calor e o cabo trançado já vem preso.',
    ],
    highlights: ['Alinhamento por ímã', 'Até 15W', 'Corpo em alumínio', 'Cabo trançado de 1 m'],
    specs: [
      ['Potência', 'Até 15W'],
      ['Padrão', 'Qi2 / magnético'],
      ['Cabo', 'USB-C, 1 m, trançado'],
      ['Material', 'Alumínio'],
    ],
    warnings: ['Para 15W use uma fonte USB-C de 20W ou mais.'],
    inBox: ['1 carregador com cabo'],
    tags: ['carregador', 'sem fio', 'wireless', 'magsafe', 'inducao', 'magnetico'],
    createdAt: '2026-07-30',
    salesRank: 8,
  },
  {
    id: 'p11',
    slug: 'carteira-magnetica-couro',
    name: 'Carteira magnética',
    brand: 'Techcell',
    categories: ['magsafe'],
    price: 99.9,
    stock: 16,
    images: [img('carteira-magnetica-couro')],
    compat: GROUP.magsafe,
    compatNote: 'Prende direto em iPhone 13 ou mais novo, ou em qualquer capa com anel magnético.',
    short: 'Guarda até três cartões e prende por ímã na traseira do iPhone.',
    description: [
      'Couro ecológico com ímã forte o bastante para ir no bolso da calça sem soltar. Cabem três cartões, ou dois e uma nota dobrada.',
    ],
    highlights: ['Até 3 cartões', 'Ímã de alta força', 'Couro ecológico'],
    specs: [
      ['Material', 'Couro ecológico'],
      ['Capacidade', 'Até 3 cartões'],
      ['Fixação', 'Magnética'],
    ],
    warnings: ['Retire antes de carregar sem fio.'],
    inBox: ['1 carteira'],
    tags: ['carteira', 'magsafe', 'cartao', 'magnetica', 'iphone'],
    createdAt: '2026-06-22',
    salesRank: 11,
  },
  {
    id: 'p12',
    slug: 'grip-magnetico-aluminio',
    name: 'Grip magnético de alumínio',
    brand: 'Aurora',
    categories: ['magsafe', 'suportes'],
    price: 79.9,
    stock: 21,
    images: [img('grip-magnetico-celular'), img('grip-magnetico-mesa')],
    compat: GROUP.magsafe,
    compatNote: 'Para iPhone 13 ou mais novo, ou qualquer celular com capa magnética.',
    short: 'Apoio de dedo que vira suporte de mesa. Prende e solta por ímã.',
    description: [
      'Segura o celular com um dedo para foto e vídeo, e girando vira apoio na mesa. Como é magnético, sai na hora de carregar sem fio.',
    ],
    highlights: ['Corpo em alumínio', 'Vira suporte de mesa', 'Sai e volta por ímã'],
    specs: [
      ['Material', 'Alumínio anodizado'],
      ['Fixação', 'Magnética'],
      ['Rotação', '360°'],
    ],
    inBox: ['1 grip'],
    badges: ['novo'],
    tags: ['grip', 'popsocket', 'anel', 'suporte', 'magsafe', 'magnetico'],
    createdAt: '2026-11-02',
    salesRank: 14,
  },
  {
    id: 'p13',
    slug: 'capa-antiimpacto-armor',
    name: 'Capa antiimpacto Armor',
    brand: 'Techcell',
    categories: ['capinhas'],
    price: 119.9,
    stock: 14,
    images: [img('capa-antiimpacto-armor')],
    compat: GROUP.galaxyS,
    requiresModel: true,
    short: 'Cantos com bolsões de ar e moldura rígida para quem trabalha na rua ou em obra.',
    description: [
      'Duas camadas: TPU por dentro para absorver o impacto e policarbonato por fora para não deformar. Os cantos têm bolsões de ar, que é onde o celular costuma bater.',
    ],
    highlights: ['Cantos com bolsões de ar', 'Dupla camada', 'Borda elevada na câmera'],
    specs: [
      ['Material', 'TPU e policarbonato'],
      ['Espessura', '2,8 mm'],
      ['Carregamento sem fio', 'Compatível'],
    ],
    inBox: ['1 capa'],
    tags: ['capa', 'antiimpacto', 'antiqueda', 'reforcada', 'galaxy', 'samsung'],
    createdAt: '2026-05-28',
    salesRank: 7,
  },
  {
    id: 'p14',
    slug: 'kit-protecao-completa',
    name: 'Kit proteção completa',
    brand: 'Techcell',
    categories: ['kits', 'capinhas', 'peliculas'],
    price: 119.9,
    compareAt: 149.9,
    stock: 15,
    images: [img('kit-protecao-completa')],
    compat: ['iphone-14-pro', 'iphone-15', 'iphone-15-pro', 'iphone-16', 'iphone-16-pro'],
    requiresModel: true,
    short: 'Capa preta fosca, película de vidro 9H e kit de instalação, por menos que separado.',
    description: [
      'Tudo que um celular novo precisa no primeiro dia: capa fosca com borda elevada, película de vidro e o kit para instalar sem bolha.',
    ],
    highlights: ['Capa + película + instalação', 'Economia em relação aos itens separados', 'Mesmo modelo garantido nas duas peças'],
    specs: [
      ['Capa', 'TPU fosco preto'],
      ['Película', 'Vidro temperado 9H'],
      ['Instalação', 'Lenço, flanela e adesivos'],
    ],
    inBox: ['1 capa', '1 película', 'Lenço úmido', 'Flanela', 'Adesivos removedores de poeira'],
    badges: ['oferta'],
    tags: ['kit', 'combo', 'capa', 'pelicula', 'iphone'],
    createdAt: '2026-08-19',
    salesRank: 13,
  },
  {
    id: 'p15',
    slug: 'carregador-duplo-usb-c-35w',
    name: 'Carregador duplo USB-C 35W',
    brand: 'Voltronic',
    categories: ['carregadores'],
    price: 149.9,
    compareAt: 179.9,
    stock: 19,
    images: [img('carregador-duplo-usbc-35w-frente'), img('carregador-duplo-usbc-35w-lateral')],
    compat: 'universal',
    compatNote: 'Duas saídas USB-C. Carrega dois celulares ao mesmo tempo, ou celular e fone.',
    short: 'Duas portas USB-C para carregar celular e fone ao mesmo tempo.',
    description: [
      'Com um aparelho ligado, entrega os 35W numa porta só. Com dois, divide a potência sozinho.',
    ],
    highlights: ['2x USB-C', '35W no total', 'Tecnologia GaN'],
    specs: [
      ['Potência total', '35W'],
      ['Portas', '2x USB-C'],
      ['Protocolos', 'PD 3.0 e PPS'],
      ['Entrada', '100–240V (bivolt)'],
    ],
    inBox: ['1 carregador'],
    badges: ['oferta'],
    tags: ['carregador', 'duplo', 'usb-c', 'gan', 'fonte'],
    createdAt: '2026-06-30',
    salesRank: 15,
  },
  {
    id: 'p16',
    slug: 'pelicula-com-moldura-aplicadora',
    name: 'Película com moldura aplicadora',
    brand: 'Aura Shield',
    categories: ['peliculas'],
    price: 69.9,
    stock: 40,
    images: [img('pelicula-aplicador-iphone')],
    compat: ['iphone-15', 'iphone-15-pro', 'iphone-15-pro-max', 'iphone-16', 'iphone-16-pro'],
    requiresModel: true,
    short: 'A moldura encaixa no celular e alinha a película sozinha. Sem bolha e sem torto.',
    description: [
      'Para instalar em casa: encaixe a moldura no celular, solte a película e passe o dedo do centro para fora. Fica alinhada com o recorte da câmera frontal.',
    ],
    highlights: ['Moldura de alinhamento', 'Vidro 9H', 'Instalação em 1 minuto'],
    specs: [
      ['Material', 'Vidro temperado'],
      ['Dureza', '9H'],
      ['Espessura', '0,33 mm'],
    ],
    inBox: ['1 película', 'Moldura aplicadora', 'Kit de limpeza'],
    tags: ['pelicula', 'vidro', 'aplicador', 'iphone'],
    createdAt: '2026-09-25',
    salesRank: 16,
  },
  {
    id: 'p17',
    slug: 'suporte-aluminio-giratorio',
    name: 'Suporte de alumínio giratório',
    brand: 'Techcell',
    categories: ['suportes'],
    price: 129.9,
    stock: 12,
    images: [img('suporte-aluminio-giratorio')],
    compat: 'universal',
    compatNote: 'Para celulares de 4,7" a 7", com ou sem capa.',
    short: 'Base pesada em alumínio que gira 360° e inclina para vídeo chamada.',
    description: [
      'A base pesada não tomba quando você toca na tela. Gira para vertical ou horizontal e a altura deixa a câmera na linha dos olhos.',
    ],
    highlights: ['Base em alumínio', 'Gira 360°', 'Altura ajustável'],
    specs: [
      ['Material', 'Alumínio'],
      ['Compatibilidade', 'Celulares de 4,7" a 7"'],
      ['Rotação', '360°'],
    ],
    inBox: ['1 suporte'],
    badges: ['novo'],
    tags: ['suporte', 'mesa', 'stand', 'aluminio', 'home office'],
    createdAt: '2026-10-05',
    salesRank: 17,
  },
  {
    id: 'p18',
    slug: 'suporte-mesa-articulado',
    name: 'Suporte de mesa articulado',
    brand: 'Techcell',
    categories: ['suportes'],
    price: 69.9,
    stock: 30,
    images: [img('suporte-mesa-articulado-preto')],
    compat: 'universal',
    compatNote: 'Para celulares e tablets pequenos de 4" a 8".',
    short: 'Dobra para caber na mochila e tem duas articulações de ângulo.',
    description: ['Leve, dobrável e com borracha antideslizante na base e no apoio. Bom para receita na cozinha e aula on-line.'],
    highlights: ['Dobrável', 'Duas articulações', 'Base antideslizante'],
    specs: [
      ['Material', 'Liga de alumínio'],
      ['Compatibilidade', 'Aparelhos de 4" a 8"'],
    ],
    inBox: ['1 suporte'],
    tags: ['suporte', 'mesa', 'dobravel', 'stand'],
    createdAt: '2026-02-11',
    salesRank: 18,
  },
  {
    id: 'p19',
    slug: 'cabo-usb-c-trancado-1m',
    name: 'Cabo USB-C trançado 1 m',
    brand: 'Techcell',
    categories: ['cabos'],
    price: 44.9,
    stock: 55,
    images: [img('cabo-usbc-trancado-cinza-enrolado'), img('cabo-usbc-trancado-cinza')],
    compat: GROUP.usbC,
    compatNote: 'USB-C nas duas pontas, para aparelhos com entrada USB-C.',
    short: 'Cabo de 1 metro em nylon cinza para a mesa e o carro.',
    description: ['O tamanho certo para mesa e carro. Trança de nylon e conectores em alumínio.'],
    highlights: ['1 metro', 'Até 60W', 'Conectores em alumínio'],
    specs: [
      ['Comprimento', '1 m'],
      ['Conectores', 'USB-C para USB-C'],
      ['Potência máxima', '60W'],
    ],
    inBox: ['1 cabo'],
    tags: ['cabo', 'usb-c', 'tipo c', 'curto', 'carro', 'fio'],
    createdAt: '2026-04-02',
    salesRank: 19,
  },
  {
    id: 'p20',
    slug: 'capa-fibra-aramida',
    name: 'Capa de fibra aramida',
    brand: 'Techcell',
    categories: ['capinhas', 'magsafe'],
    price: 149.9,
    stock: 6,
    images: [img('capa-fibra-aramida')],
    compat: ['iphone-15-pro', 'iphone-15-pro-max', 'iphone-16-pro', 'iphone-16-pro-max'],
    requiresModel: true,
    short: 'Ultrafina, com a trama da fibra aramida aparente e ímã embutido.',
    description: ['Fibra aramida é o material de colete à prova de bala: com 0,8 mm protege contra risco e mantém o celular fino.'],
    highlights: ['0,8 mm de espessura', 'Ímã embutido', 'Não interfere no sinal'],
    specs: [
      ['Material', 'Fibra aramida'],
      ['Espessura', '0,8 mm'],
      ['Ímã', 'Compatível com MagSafe'],
    ],
    warnings: ['Capa fina: protege contra riscos, mas não é indicada para quedas fortes.'],
    inBox: ['1 capa'],
    badges: ['novo'],
    tags: ['capa', 'fibra', 'carbono', 'aramida', 'fina', 'iphone', 'magsafe'],
    createdAt: '2026-10-20',
    salesRank: 20,
  },
  {
    id: 'p21',
    slug: 'capa-cristal-slim',
    name: 'Capa cristal slim',
    brand: 'Techcell',
    categories: ['capinhas'],
    price: 49.9,
    compareAt: 69.9,
    stock: 60,
    images: [img('capa-cristal-slim')],
    compat: GROUP.iphones,
    requiresModel: true,
    short: 'TPU transparente e flexível, para quem quer proteção sem mudar o visual.',
    description: ['Flexível, leve e transparente. Coloca e tira fácil e não aumenta o tamanho do celular.'],
    highlights: ['Transparente', 'Flexível', 'Leve'],
    specs: [
      ['Material', 'TPU'],
      ['Espessura', '1 mm'],
    ],
    inBox: ['1 capa'],
    badges: ['oferta'],
    tags: ['capa', 'transparente', 'cristal', 'fina', 'iphone'],
    createdAt: '2026-01-15',
    salesRank: 21,
  },
  {
    id: 'p22',
    slug: 'capa-marmore-branco',
    name: 'Capa mármore branco',
    brand: 'Techcell',
    categories: ['capinhas'],
    price: 59.9,
    compareAt: 79.9,
    stock: 22,
    images: [img('capa-marmore-branca')],
    compat: [...GROUP.galaxyS, 'galaxy-a55'],
    requiresModel: true,
    short: 'Estampa de mármore com acabamento brilhante e laterais flexíveis.',
    description: ['Estampa impressa por dentro do acrílico, então não descasca com o uso.'],
    highlights: ['Estampa que não descasca', 'Laterais flexíveis'],
    specs: [
      ['Material', 'Acrílico e TPU'],
      ['Acabamento', 'Brilhante'],
    ],
    inBox: ['1 capa'],
    badges: ['oferta'],
    tags: ['capa', 'marmore', 'branca', 'estampada', 'galaxy', 'samsung'],
    createdAt: '2026-03-03',
    salesRank: 22,
  },
  {
    id: 'p23',
    slug: 'capa-neon-verde-limao',
    name: 'Capa neon verde-limão',
    brand: 'Techcell',
    categories: ['capinhas'],
    price: 69.9,
    stock: 0,
    images: [img('capa-neon-verde-limao')],
    compat: ['iphone-13', 'iphone-14', 'iphone-15', 'iphone-16'],
    requiresModel: true,
    short: 'Bumper neon com traseira transparente. Fácil de achar na bolsa.',
    description: ['Cor neon que não passa despercebida, com traseira transparente para mostrar o celular.'],
    highlights: ['Bumper neon', 'Traseira transparente'],
    specs: [
      ['Material', 'TPU e policarbonato'],
      ['Espessura', '1,2 mm'],
    ],
    inBox: ['1 capa'],
    tags: ['capa', 'neon', 'verde', 'colorida', 'iphone'],
    createdAt: '2026-07-01',
    salesRank: 23,
  },
  {
    id: 'p24',
    slug: 'capa-dual-tone-azul',
    name: 'Capa dual-tone azul',
    brand: 'Techcell',
    categories: ['capinhas'],
    price: 89.9,
    stock: 11,
    images: [img('capa-dual-tone-azul')],
    compat: ['iphone-15-pro', 'iphone-16-pro'],
    requiresModel: true,
    short: 'Traseira em dois tons de azul com moldura de câmera em metal.',
    description: ['Acabamento fosco em dois tons e moldura metálica na câmera, que também segura a borda elevada.'],
    highlights: ['Dois tons foscos', 'Moldura de câmera em metal'],
    specs: [
      ['Material', 'TPU fosco'],
      ['Espessura', '1,4 mm'],
    ],
    inBox: ['1 capa'],
    tags: ['capa', 'azul', 'fosca', 'iphone'],
    createdAt: '2026-09-30',
    salesRank: 24,
  },
  {
    id: 'p25',
    slug: 'pelicula-vidro-galaxy-s24',
    name: 'Película de vidro Galaxy S24',
    brand: 'Shield',
    categories: ['peliculas'],
    price: 59.9,
    stock: 25,
    images: [img('pelicula-vidro-galaxy-s24')],
    compat: ['galaxy-s24'],
    short: 'Vidro 9H com recorte para o leitor de digital na tela do Galaxy S24.',
    description: ['Mantém o leitor de digital funcionando: depois de instalar, cadastre a digital de novo para ele ler pela película.'],
    highlights: ['Leitor de digital funciona', 'Vidro 9H', 'Bordas 2,5D'],
    specs: [
      ['Material', 'Vidro temperado'],
      ['Dureza', '9H'],
      ['Espessura', '0,33 mm'],
    ],
    warnings: ['Recadastre a digital depois de instalar.'],
    inBox: ['1 película', 'Kit de limpeza'],
    tags: ['pelicula', 'vidro', 'galaxy', 's24', 'samsung'],
    createdAt: '2026-05-15',
    salesRank: 25,
  },
  {
    id: 'p26',
    slug: 'pelicula-ultra-wide-galaxy-s23',
    name: 'Película ultra-wide Galaxy S23',
    brand: 'Panzer',
    categories: ['peliculas'],
    price: 79.9,
    compareAt: 99.9,
    stock: 7,
    images: [img('pelicula-ultra-wide-galaxy-s23')],
    compat: ['galaxy-s23'],
    short: 'Cobre a tela até a borda e vem com moldura de instalação.',
    description: ['O ajuste ultra-wide cobre toda a área de tela visível e é compatível com a maioria das capas.'],
    highlights: ['Cobertura até a borda', 'Compatível com capas', 'Moldura de instalação'],
    specs: [
      ['Material', 'Vidro temperado'],
      ['Dureza', '9H'],
      ['Ajuste', 'Ultra-wide'],
    ],
    inBox: ['1 película', 'Moldura de instalação', 'Kit de limpeza'],
    badges: ['oferta'],
    tags: ['pelicula', 'vidro', 'galaxy', 's23', 'samsung'],
    createdAt: '2026-02-26',
    salesRank: 26,
  },
  {
    id: 'p27',
    slug: 'smartphone-5g-6-7',
    name: 'Smartphone 5G 6,7"',
    brand: 'Techcell Seleção',
    categories: ['smartphones'],
    price: 1899,
    stock: 5,
    images: [img('smartphone-5g-preto')],
    colors: [{ name: 'Preto', hex: '#1A1C1F' }],
    storage: [
      { label: '128 GB', priceDelta: 0 },
      { label: '256 GB', priceDelta: 300 },
    ],
    compat: 'device',
    short: 'Tela de 6,7", 5G, câmera de 50 MP e bateria para o dia inteiro.',
    description: [
      'Tela grande para vídeo, 5G para internet rápida onde houver cobertura e bateria de 5.000 mAh que passa do dia.',
      'Vendido com nota fiscal e garantia do fabricante.',
    ],
    highlights: ['Tela 6,7"', '5G', 'Câmera 50 MP', 'Bateria 5.000 mAh'],
    specs: [
      ['Tela', '6,7", 120 Hz'],
      ['Rede', '5G / 4G'],
      ['Câmera principal', '50 MP'],
      ['Bateria', '5.000 mAh'],
      ['Memória RAM', '8 GB'],
      ['Sistema', 'Android'],
    ],
    warnings: ['Bateria não removível.', 'Acompanha cabo USB-C; carregador vendido separadamente.'],
    inBox: ['1 smartphone', 'Cabo USB-C', 'Ferramenta do chip'],
    tags: ['celular', 'smartphone', '5g', 'android', 'aparelho'],
    createdAt: '2026-09-12',
    salesRank: 27,
  },
]

/** Catálogo de reserva: só é usado se o banco não responder (sem internet, prévia em arquivo). */
const seedVariants = (p: SeedProduct): Variant[] => {
  const colors: (string | null)[] = p.colors?.length ? p.colors.map((c) => c.name) : [null]
  const storages: (string | null)[] = p.storage?.length ? p.storage.map((s) => s.label) : [null]
  const devices: (string | null)[] = p.requiresModel && Array.isArray(p.compat) && p.compat.length ? p.compat : [null]
  const out: Variant[] = []
  for (const color of colors)
    for (const storage of storages)
      for (const deviceId of devices)
        out.push({ id: `local:${p.id}:${color ?? ''}:${storage ?? ''}:${deviceId ?? ''}`, color, storage, deviceId, stock: p.stock })
  return out
}

export const PRODUCTS: Product[] = SEED.map((p) => ({ ...p, variants: seedVariants(p) }))

export const getProduct = (slug?: string) => PRODUCTS.find((p) => p.slug === slug)
export const getProductById = (id: string) => PRODUCTS.find((p) => p.id === id)

/** Troca o catálogo inteiro (chamado quando o banco responde) */
export function replaceProducts(next: Product[]) {
  PRODUCTS.splice(0, PRODUCTS.length, ...next)
}
