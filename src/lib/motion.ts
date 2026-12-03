import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type PointerEvent, type MouseEvent } from 'react'

/* =========================================================
   Movimento da loja
   - carrossel com passagem automática (pausa no mouse, no foco
     pelo teclado, com a aba escondida e fora da tela)
   - arrastar com o dedo ou o mouse
   - vitrines que andam sozinhas
   - produto "voando" para o carrinho
   - entrada suave das seções ao rolar
   Tudo respeita "reduzir movimento" do sistema.
   ========================================================= */

const REDUCED = '(prefers-reduced-motion: reduce)'

export const reducedMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.(REDUCED).matches

export function useReducedMotion() {
  const [reduced, setReduced] = useState(reducedMotion)
  useEffect(() => {
    const mq = window.matchMedia?.(REDUCED)
    if (!mq) return
    const on = () => setReduced(mq.matches)
    mq.addEventListener?.('change', on)
    return () => mq.removeEventListener?.('change', on)
  }, [])
  return reduced
}

/** A aba do navegador está visível */
export function usePageVisible() {
  const [visible, setVisible] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden')
  useEffect(() => {
    const on = () => setVisible(document.visibilityState !== 'hidden')
    document.addEventListener('visibilitychange', on)
    return () => document.removeEventListener('visibilitychange', on)
  }, [])
  return visible
}

/** O elemento está na tela (ao menos parte dele) */
export function useInView(ref: { current: Element | null }, threshold = 0.2) {
  const [inView, setInView] = useState(true)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, threshold])
  return inView
}

/* ---------------- Pausa por interação ---------------- */
function useHoldState() {
  const [hover, setHover] = useState(false)
  const [focus, setFocus] = useState(false)
  const bind = {
    onPointerEnter: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHover(true)
    },
    onPointerLeave: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setHover(false)
    },
    onFocus: (e: FocusEvent) => {
      // só o foco do teclado segura a passagem; um clique num botão não
      const t = e.target as HTMLElement
      try {
        if (t.matches(':focus-visible')) setFocus(true)
      } catch {
        setFocus(true)
      }
    },
    onBlur: (e: FocusEvent) => {
      const next = e.relatedTarget as Node | null
      if (!next || !(e.currentTarget as HTMLElement).contains(next)) setFocus(false)
    },
  }
  return { held: hover || focus, bind }
}

/* ---------------- Carrossel ---------------- */
export interface CarouselOptions {
  count: number
  /** tempo de cada slide em ms */
  interval?: number
  autoplay?: boolean
}

export function useCarousel<T extends HTMLElement = HTMLElement>({ count, interval = 6000, autoplay = true }: CarouselOptions) {
  const rootRef = useRef<T | null>(null)
  const [index, setIndex] = useState(0)
  const [userPaused, setUserPaused] = useState(false)
  const [dragging, setDragging] = useState(false)
  const reduced = useReducedMotion()
  const inView = useInView(rootRef, 0.3)
  const pageVisible = usePageVisible()
  const hold = useHoldState()

  const canAuto = autoplay && !reduced && count > 1
  const running = canAuto && !userPaused && !hold.held && !dragging && inView && pageVisible

  useEffect(() => {
    if (index > count - 1) setIndex(Math.max(0, count - 1))
  }, [count, index])

  const go = useCallback((i: number) => setIndex(count ? ((i % count) + count) % count : 0), [count])
  const next = useCallback(() => setIndex((i) => (count ? (i + 1) % count : 0)), [count])
  const prev = useCallback(() => setIndex((i) => (count ? (i - 1 + count) % count : 0)), [count])

  const rootProps = {
    ...hold.bind,
    onKeyDown: (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prev()
      }
    },
  }

  return {
    rootRef,
    index,
    go,
    next,
    prev,
    interval,
    canAuto,
    running,
    userPaused,
    togglePause: () => setUserPaused((p) => !p),
    setDragging,
    rootProps,
  }
}

/* ---------------- Arrastar / deslizar ---------------- */
export function useSwipe(opts: {
  onNext: () => void
  onPrev: () => void
  onDrag?: (dx: number | null) => void
  onStart?: () => void
  onEnd?: () => void
  threshold?: number
}) {
  const st = useRef<{ x: number; y: number; id: number; axis: 'x' | 'y' | null; t: number } | null>(null)
  const moved = useRef(false)
  const o = useRef(opts)
  o.current = opts

  const finish = (dx: number | null) => {
    const s = st.current
    st.current = null
    if (!s || s.axis !== 'x') return
    o.current.onDrag?.(null)
    o.current.onEnd?.()
    if (dx == null) return
    const speed = Math.abs(dx) / Math.max(1, performance.now() - s.t)
    if (Math.abs(dx) > (o.current.threshold ?? 60) || (Math.abs(dx) > 20 && speed > 0.45)) {
      if (dx < 0) o.current.onNext()
      else o.current.onPrev()
    }
  }

  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return
      const t = e.target as HTMLElement
      if (t.closest('input, select, textarea, [data-no-swipe]')) return
      st.current = { x: e.clientX, y: e.clientY, id: e.pointerId, axis: null, t: performance.now() }
      moved.current = false
    },
    onPointerMove: (e: PointerEvent) => {
      const s = st.current
      if (!s || e.pointerId !== s.id) return
      const dx = e.clientX - s.x
      const dy = e.clientY - s.y
      if (!s.axis && (Math.abs(dx) > 8 || Math.abs(dy) > 8)) {
        s.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
        if (s.axis === 'x') {
          moved.current = true
          try {
            ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
          } catch {
            /* ignore */
          }
          o.current.onStart?.()
        }
      }
      if (s.axis === 'x') o.current.onDrag?.(dx)
    },
    onPointerUp: (e: PointerEvent) => {
      const s = st.current
      finish(s ? e.clientX - s.x : null)
    },
    onPointerCancel: () => finish(null),
    onClickCapture: (e: MouseEvent) => {
      // depois de arrastar, o clique não abre o link
      if (moved.current) {
        e.preventDefault()
        e.stopPropagation()
        moved.current = false
      }
    },
    onDragStart: (e: MouseEvent) => e.preventDefault(),
  }
}

/* ---------------- Vitrine com rolagem lateral ---------------- */
/**
 * Lista com rolagem nativa (dedo, trackpad) + setas + barra de posição.
 * Com `interval`, anda sozinha um card por vez; para de vez quando o
 * cliente começa a rolar por conta própria.
 */
export function useRail(ref: { current: HTMLElement | null }, interval = 0) {
  const [state, setState] = useState({ canPrev: false, canNext: false, progress: 0, size: 1 })
  const [taken, setTaken] = useState(false)
  const reduced = useReducedMotion()
  const inView = useInView(ref, 0.4)
  const pageVisible = usePageVisible()
  const hold = useHoldState()
  const auto = useRef(false)

  const measure = useCallback(() => {
    const el = ref.current
    if (!el) return
    const max = el.scrollWidth - el.clientWidth
    setState({
      canPrev: el.scrollLeft > 4,
      canNext: el.scrollLeft < max - 4,
      progress: max > 0 ? Math.min(1, Math.max(0, el.scrollLeft / max)) : 0,
      size: el.scrollWidth ? Math.min(1, el.clientWidth / el.scrollWidth) : 1,
    })
  }, [ref])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    measure()
    let raf = 0
    const onScroll = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(measure)
    }
    const takeOver = () => {
      if (!auto.current) setTaken(true)
    }
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) setTaken(true)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    el.addEventListener('touchstart', takeOver, { passive: true })
    el.addEventListener('wheel', onWheel, { passive: true })
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    ro?.observe(el)
    return () => {
      cancelAnimationFrame(raf)
      el.removeEventListener('scroll', onScroll)
      el.removeEventListener('touchstart', takeOver)
      el.removeEventListener('wheel', onWheel)
      ro?.disconnect()
    }
  }, [ref, measure])

  const stepSize = () => {
    const el = ref.current
    if (!el) return 0
    const item = el.firstElementChild as HTMLElement | null
    const gap = parseFloat(getComputedStyle(el).columnGap || '0') || 0
    return item ? item.getBoundingClientRect().width + gap : el.clientWidth * 0.8
  }

  const scrollStep = useCallback(
    (dir: 1 | -1, pages = false) => {
      const el = ref.current
      if (!el) return
      const s = stepSize()
      const by = pages ? Math.max(s, Math.floor(el.clientWidth / s) * s) : s
      el.scrollBy({ left: dir * by, behavior: reduced ? 'auto' : 'smooth' })
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [ref, reduced],
  )

  const running = interval > 0 && !reduced && !taken && !hold.held && inView && pageVisible && (state.canNext || state.canPrev)

  useEffect(() => {
    if (!running) return
    const t = window.setInterval(() => {
      const el = ref.current
      if (!el) return
      auto.current = true
      window.setTimeout(() => (auto.current = false), 900)
      const max = el.scrollWidth - el.clientWidth
      if (el.scrollLeft >= max - 4) el.scrollTo({ left: 0, behavior: 'smooth' })
      else el.scrollBy({ left: stepSize(), behavior: 'smooth' })
    }, interval)
    return () => window.clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running, interval, ref])

  return {
    ...state,
    running,
    bind: hold.bind,
    prev: () => {
      setTaken(true)
      scrollStep(-1, true)
    },
    next: () => {
      setTaken(true)
      scrollStep(1, true)
    },
    reset: () => {
      const el = ref.current
      if (el) el.scrollTo({ left: 0 })
    },
  }
}

/* ---------------- Produto voando até o carrinho ---------------- */
function visibleCartTarget(): HTMLElement | null {
  const list = Array.from(document.querySelectorAll<HTMLElement>('[data-cart-target]'))
  for (const el of list) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0 && r.bottom > 4 && r.top < window.innerHeight - 4 && r.right > 0 && r.left < window.innerWidth) return el
  }
  return null
}

/** Anima a foto do produto até o ícone do carrinho visível e dá um "toque" nele */
export function flyToCart(source: Element | null | undefined, image?: string) {
  if (!source || reducedMotion() || typeof document === 'undefined') return
  const target = visibleCartTarget()
  if (!target) return
  const img = source instanceof HTMLImageElement ? source : source.querySelector('img')
  const src = img?.currentSrc || img?.src || image
  const s = (img ?? source).getBoundingClientRect()
  const t = target.getBoundingClientRect()
  if (!s.width || !src) return

  const size = Math.min(140, Math.max(64, s.width * 0.6))
  const x0 = s.left + s.width / 2 - size / 2
  const y0 = s.top + s.height / 2 - size / 2
  const x1 = t.left + t.width / 2 - size / 2
  const y1 = t.top + t.height / 2 - size / 2
  const xm = x0 + (x1 - x0) * 0.45
  const ym = Math.min(y0, y1) - Math.min(120, Math.abs(x1 - x0) * 0.25 + 40)

  const ghost = document.createElement('div')
  ghost.className = 'fly-ghost'
  ghost.setAttribute('aria-hidden', 'true')
  ghost.style.width = ghost.style.height = `${size}px`
  ghost.style.backgroundImage = `url("${src.replace(/"/g, '%22')}")`
  document.body.appendChild(ghost)

  const anim = ghost.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 0.95, offset: 0 },
      { transform: `translate(${xm}px, ${ym}px) scale(0.62)`, opacity: 1, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) scale(0.16)`, opacity: 0.5, offset: 1 },
    ],
    { duration: 720, easing: 'cubic-bezier(.45,.05,.55,.95)' },
  )
  const done = () => {
    ghost.remove()
    target.classList.remove('cart-hit')
    void target.offsetWidth
    target.classList.add('cart-hit')
    window.setTimeout(() => target.classList.remove('cart-hit'), 600)
  }
  anim.onfinish = done
  anim.oncancel = () => ghost.remove()
}

/* ---------------- Entrada das seções ao rolar ---------------- */
/**
 * Elementos com [data-reveal] sobem suavemente quando entram na tela.
 * O que já está visível ao carregar não é escondido (sem "piscar").
 * Filhos de [data-reveal="stagger"] entram em sequência.
 */
export function useRevealObserver(rootRef: { current: HTMLElement | null }, key: unknown) {
  useEffect(() => {
    const root = rootRef.current
    if (!root || reducedMotion() || typeof IntersectionObserver === 'undefined') return
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue
          const el = e.target as HTMLElement
          el.classList.add('rv-in')
          el.classList.remove('rv')
          io.unobserve(el)
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.08 },
    )
    const seen = new WeakSet<Element>()
    const scan = () => {
      root.querySelectorAll<HTMLElement>('[data-reveal]').forEach((el) => {
        if (seen.has(el)) return
        seen.add(el)
        const r = el.getBoundingClientRect()
        if (r.top < window.innerHeight * 0.92) return // já está na tela
        if (el.dataset.reveal === 'stagger')
          Array.from(el.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--rv-i', String(Math.min(i, 8))))
        el.classList.add('rv')
        io.observe(el)
      })
    }
    scan()
    const mo = new MutationObserver(() => scan())
    mo.observe(root, { childList: true, subtree: true })
    // garantia: nada fica escondido se o observador falhar
    const safety = window.setTimeout(() => {
      root.querySelectorAll('.rv').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.top < window.innerHeight) {
          el.classList.add('rv-in')
          el.classList.remove('rv')
        }
      })
    }, 2500)
    return () => {
      io.disconnect()
      mo.disconnect()
      window.clearTimeout(safety)
      root.querySelectorAll('.rv').forEach((el) => el.classList.remove('rv'))
    }
  }, [rootRef, key])
}

/* ---------------- Rolagem do cabeçalho ---------------- */
/** 'top' no início da página; 'down' rolando para baixo; 'up' voltando */
export function useScrollDirection(threshold = 140) {
  const [state, setState] = useState<'top' | 'down' | 'up'>('top')
  useEffect(() => {
    let last = window.scrollY
    let raf = 0
    const on = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const y = window.scrollY
        const dy = y - last
        if (y < 24) setState('top')
        else if (dy > 6 && y > threshold) setState('down')
        else if (dy < -10) setState('up')
        if (Math.abs(dy) > 6 || y < 24) last = y
      })
    }
    window.addEventListener('scroll', on, { passive: true })
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', on)
    }
  }, [threshold])
  return state
}
