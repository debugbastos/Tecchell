import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { applyCachedCatalog } from './lib/catalog'
import { auth } from './lib/api'
import { HASH_MODE } from './lib/router'
import './styles/global.css'

if ('scrollRestoration' in history) history.scrollRestoration = 'auto'

// mostra na hora a última cópia do catálogo; o banco atualiza em seguida
applyCachedCatalog()

const goTo = (path: string) => {
  if (HASH_MODE) history.replaceState(null, '', `${location.pathname}#${path}`)
  else history.replaceState(null, '', path)
}

async function start() {
  // links de confirmação de cadastro e de nova senha voltam com o token na URL
  const r = await auth.consumeRedirect()
  if (r.type === 'recovery') goTo('/conta/nova-senha')
  else if (r.type === 'error') goTo(`/conta?erro=${encodeURIComponent(r.error ?? '')}`)
  else if (r.type) goTo('/conta?confirmado=1')

  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

start()
