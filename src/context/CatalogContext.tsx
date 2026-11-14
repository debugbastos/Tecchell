import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { CONTENT, loadCatalog } from '../lib/catalog'

interface CatalogValue {
  version: number
  status: 'loading' | 'ready' | 'offline'
  source: 'local' | 'cache' | 'remote'
  reload: () => void
}

const CatalogContext = createContext<CatalogValue>({ version: 0, status: 'loading', source: 'local', reload: () => {} })

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [version, setVersion] = useState(0)
  const [status, setStatus] = useState<CatalogValue['status']>('loading')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    let alive = true
    loadCatalog()
      .then(() => {
        if (!alive) return
        setStatus('ready')
        setVersion((v) => v + 1)
      })
      .catch(() => alive && setStatus('offline'))
    return () => {
      alive = false
    }
  }, [tick])

  return (
    <CatalogContext.Provider value={{ version, status, source: CONTENT.source, reload: () => setTick((t) => t + 1) }}>
      {children}
    </CatalogContext.Provider>
  )
}

export const useCatalog = () => useContext(CatalogContext)
