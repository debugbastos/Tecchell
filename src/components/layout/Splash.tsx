import { useEffect, useState } from 'react'
import { LogoMark } from '../ui/Logo'
import { prefersReducedMotion } from '../../lib/hooks'

/**
 * Tela de entrada: o símbolo se monta, uma linha de luz laranja atravessa
 * a tela (a mesma das fotos da marca) e o painel sobe revelando a loja.
 * Aparece uma vez por sessão. Enquanto roda, a foto do hero é carregada.
 */
export function Splash({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const reduced = prefersReducedMotion()
    const minTime = reduced ? 300 : 1900
    const start = performance.now()
    let loaded = false
    let raf = 0
    const img = new Image()
    img.onload = img.onerror = () => (loaded = true)
    img.src = '/images/hero-acessorios-techcell.webp'

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / minTime)
      setProgress(loaded ? t : Math.min(t, 0.9))
      if (t >= 1 && loaded) {
        setLeaving(true)
        window.setTimeout(onDone, reduced ? 50 : 700)
        return
      }
      if (now - start > 6000) loaded = true
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    document.body.style.overflow = 'hidden'
    return () => {
      cancelAnimationFrame(raf)
      document.body.style.overflow = ''
    }
  }, [onDone])

  return (
    <div className={`splash ${leaving ? 'is-leaving' : ''}`} aria-hidden={leaving}>
      <div className="splash-beam" aria-hidden="true" />
      <div className="splash-inner">
        <LogoMark size={92} className="splash-mark" />
        <p className="splash-word" aria-hidden="true">
          techce
          <span className="logo-bars">
            <i />
            <i />
          </span>
        </p>
        <p className="splash-tag">Acessórios que encaixam no seu celular</p>
        <div className="splash-progress" role="progressbar" aria-label="Carregando a loja" aria-valuenow={Math.round(progress * 100)} aria-valuemin={0} aria-valuemax={100}>
          <span style={{ transform: `scaleX(${progress})` }} />
        </div>
      </div>
      <button type="button" className="splash-skip" onClick={() => { setLeaving(true); window.setTimeout(onDone, 300) }}>
        Pular
      </button>
    </div>
  )
}
