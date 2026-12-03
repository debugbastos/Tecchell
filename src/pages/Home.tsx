import { useMemo } from 'react'
import { useSeo } from '../lib/hooks'
import { STORE, fullAddress } from '../config/store'
import { PRODUCTS } from '../data/products'
import { isCompatible } from '../lib/commerce'
import { deviceLabel } from '../data/devices'
import { useDevice } from '../context/StoreContext'
import {
  Benefits,
  CategoryNav,
  DealsNewsletter,
  DeviceStrip,
  FaqTeaser,
  HeroCarousel,
  HowItWorks,
  Inspirations,
  OfferCarousel,
  PerksMarquee,
  RecentShelf,
  Shelf,
  ShowcaseTabs,
  StoreVisit,
} from '../components/home/HomeSections'

export default function Home() {
  const { deviceId } = useDevice()
  useSeo({
    title: STORE.name,
    description: 'Capinhas, películas, carregadores, cabos, fones e suportes separados por modelo de celular. Monte o carrinho e finalize pelo WhatsApp.',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Store',
      name: STORE.name,
      url: STORE.siteUrl || undefined,
      telephone: `+${STORE.whatsappNumber}`,
      email: STORE.email || undefined,
      address: fullAddress() || undefined,
    },
  })

  const forDevice = useMemo(
    () => (deviceId ? PRODUCTS.filter((p) => p.stock > 0 && p.compat !== 'universal' && p.compat !== 'device' && isCompatible(p, deviceId)).slice(0, 12) : []),
    [deviceId],
  )
  const audio = useMemo(() => PRODUCTS.filter((p) => p.stock > 0 && (p.categories.includes('carregadores') || p.categories.includes('cabos'))).slice(0, 12), [])

  return (
    <div className="home">
      <HeroCarousel />
      <PerksMarquee />
      <CategoryNav />
      <DeviceStrip />
      <ShowcaseTabs />
      <OfferCarousel />
      {deviceId && <Shelf title={`Feitos para o ${deviceLabel(deviceId)}`} products={forDevice} to={`/loja?ap=${deviceId}`} />}
      <Benefits />
      <Shelf title="Carga e cabos" products={audio} to="/categoria/carregadores" autoplay={6000} />
      <Inspirations />
      <DealsNewsletter />
      <RecentShelf />
      <HowItWorks />
      <StoreVisit />
      <FaqTeaser />
    </div>
  )
}
