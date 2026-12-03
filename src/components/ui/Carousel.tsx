import { Icon } from './Icon'

/**
 * Barra que enche durante o tempo do slide. Quando termina, chama `onDone`
 * (é o próprio relógio do carrossel: pausar a animação pausa a passagem).
 */
export function SlideTimer({
  state,
  duration,
  running,
  auto,
  onDone,
}: {
  state: 'past' | 'active' | 'future'
  duration: number
  running: boolean
  auto: boolean
  onDone: () => void
}) {
  if (state !== 'active' || !auto) return <span className={`ctimer ctimer-${state === 'active' ? 'full' : state}`} aria-hidden="true" />
  return (
    <span
      className="ctimer ctimer-run"
      aria-hidden="true"
      style={{ animationDuration: `${duration}ms`, animationPlayState: running ? 'running' : 'paused' }}
      onAnimationEnd={(e) => {
        if (e.target === e.currentTarget) onDone()
      }}
    />
  )
}

/** Botão pausar / retomar a passagem automática (WCAG 2.2.2) */
export function PauseButton({ paused, onToggle, className = '' }: { paused: boolean; onToggle: () => void; className?: string }) {
  return (
    <button
      type="button"
      className={`cbtn cbtn-pause ${className}`}
      onClick={onToggle}
      aria-label={paused ? 'Retomar a passagem automática' : 'Pausar a passagem automática'}
      title={paused ? 'Retomar' : 'Pausar'}
    >
      <Icon name={paused ? 'play' : 'pause'} size={14} />
    </button>
  )
}

export function ArrowButton({ dir, onClick, disabled, label, className = '' }: { dir: 'prev' | 'next'; onClick: () => void; disabled?: boolean; label: string; className?: string }) {
  return (
    <button type="button" className={`cbtn cbtn-${dir} ${className}`} onClick={onClick} disabled={disabled} aria-label={label}>
      <Icon name={dir === 'prev' ? 'chevronLeft' : 'chevronRight'} size={18} />
    </button>
  )
}
