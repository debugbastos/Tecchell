export type DeviceBrand = string

export interface Device {
  id: string
  brand: DeviceBrand
  name: string
  port: 'usb-c' | 'lightning'
  magsafe: boolean
}

export const DEVICES: Device[] = [
  { id: 'iphone-13', brand: 'Apple', name: 'iPhone 13', port: 'lightning', magsafe: true },
  { id: 'iphone-14', brand: 'Apple', name: 'iPhone 14', port: 'lightning', magsafe: true },
  { id: 'iphone-14-pro', brand: 'Apple', name: 'iPhone 14 Pro', port: 'lightning', magsafe: true },
  { id: 'iphone-15', brand: 'Apple', name: 'iPhone 15', port: 'usb-c', magsafe: true },
  { id: 'iphone-15-pro', brand: 'Apple', name: 'iPhone 15 Pro', port: 'usb-c', magsafe: true },
  { id: 'iphone-15-pro-max', brand: 'Apple', name: 'iPhone 15 Pro Max', port: 'usb-c', magsafe: true },
  { id: 'iphone-16', brand: 'Apple', name: 'iPhone 16', port: 'usb-c', magsafe: true },
  { id: 'iphone-16-pro', brand: 'Apple', name: 'iPhone 16 Pro', port: 'usb-c', magsafe: true },
  { id: 'iphone-16-pro-max', brand: 'Apple', name: 'iPhone 16 Pro Max', port: 'usb-c', magsafe: true },
  { id: 'galaxy-s23', brand: 'Samsung', name: 'Galaxy S23', port: 'usb-c', magsafe: false },
  { id: 'galaxy-s24', brand: 'Samsung', name: 'Galaxy S24', port: 'usb-c', magsafe: false },
  { id: 'galaxy-s24-ultra', brand: 'Samsung', name: 'Galaxy S24 Ultra', port: 'usb-c', magsafe: false },
  { id: 'galaxy-a35', brand: 'Samsung', name: 'Galaxy A35', port: 'usb-c', magsafe: false },
  { id: 'galaxy-a55', brand: 'Samsung', name: 'Galaxy A55', port: 'usb-c', magsafe: false },
  { id: 'moto-g84', brand: 'Motorola', name: 'Moto G84', port: 'usb-c', magsafe: false },
  { id: 'moto-edge-50', brand: 'Motorola', name: 'Edge 50', port: 'usb-c', magsafe: false },
  { id: 'redmi-note-13-pro', brand: 'Xiaomi', name: 'Redmi Note 13 Pro', port: 'usb-c', magsafe: false },
]

export const DEVICE_BRANDS: DeviceBrand[] = ['Apple', 'Samsung', 'Motorola', 'Xiaomi']

export const getDevice = (id?: string | null) => DEVICES.find((d) => d.id === id)

export const devicesByBrand = (brand: DeviceBrand) => DEVICES.filter((d) => d.brand === brand)

export const deviceLabel = (id: string) => {
  const d = getDevice(id)
  if (!d) return id
  return d.brand === 'Apple' ? d.name : `${d.brand} ${d.name}`
}

/** Grupos usados no cadastro de produtos */
const ids = (fn: (d: Device) => boolean) => DEVICES.filter(fn).map((d) => d.id)

export const GROUP = {
  iphones: ids((d) => d.brand === 'Apple'),
  iphonesUntil16Pro: ids((d) => d.brand === 'Apple' && d.id !== 'iphone-16-pro-max'),
  magsafe: ids((d) => d.magsafe),
  usbC: ids((d) => d.port === 'usb-c'),
  lightning: ids((d) => d.port === 'lightning'),
  galaxyS: ['galaxy-s23', 'galaxy-s24', 'galaxy-s24-ultra'],
}

export function replaceDevices(next: Device[]) {
  DEVICES.splice(0, DEVICES.length, ...next)
  DEVICE_BRANDS.splice(0, DEVICE_BRANDS.length, ...Array.from(new Set(next.map((d) => d.brand))))
}
