import { useId, useState, type ReactNode } from 'react'
import { Link } from '../../lib/router'
import { useBodyLock, useDialogFocus } from '../../lib/hooks'
import { Icon } from './Icon'

/* ---------------- Painel lateral ---------------- */
interface DrawerProps {
  open: boolean
  onClose: () => void
  side?: 'left' | 'right' | 'bottom'
  title: string
  children: ReactNode
  footer?: ReactNode
  className?: string
}

export function Drawer({ open, onClose, side = 'right', title, children, footer, className = '' }: DrawerProps) {
  useBodyLock(open)
  const ref = useDialogFocus(open, onClose)
  const titleId = useId()
  if (!open) return null
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        ref={ref}
        className={`drawer drawer-${side} ${className}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="drawer-head">
          <h2 id={titleId} className="drawer-title">
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <Icon name="close" />
          </button>
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </div>
    </div>
  )
}

/* ---------------- Modal centralizado ---------------- */
export function Modal({
  open,
  onClose,
  title,
  children,
  className = '',
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  className?: string
}) {
  useBodyLock(open)
  const ref = useDialogFocus(open, onClose)
  const titleId = useId()
  if (!open) return null
  return (
    <div className="overlay overlay-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`modal ${className}`} role="dialog" aria-modal="true" aria-labelledby={titleId}>
        <div className="drawer-head">
          <h2 id={titleId} className="drawer-title">
            {title}
          </h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

/* ---------------- Migalhas de pão ---------------- */
export function Breadcrumbs({ items }: { items: { label: string; to?: string }[] }) {
  return (
    <nav className="breadcrumbs" aria-label="Você está em">
      <ol>
        {items.map((it, i) => (
          <li key={i}>
            {it.to && i < items.length - 1 ? <Link to={it.to}>{it.label}</Link> : <span aria-current="page">{it.label}</span>}
            {i < items.length - 1 && <Icon name="chevronRight" size={14} />}
          </li>
        ))}
      </ol>
    </nav>
  )
}

/* ---------------- Acordeão ---------------- */
export function Accordion({ items, defaultOpen = -1 }: { items: { q: string; a: ReactNode }[]; defaultOpen?: number }) {
  const [open, setOpen] = useState(defaultOpen)
  const base = useId()
  return (
    <div className="accordion">
      {items.map((it, i) => {
        const isOpen = open === i
        return (
          <div className={`acc-item ${isOpen ? 'is-open' : ''}`} key={i}>
            <h3 className="acc-q">
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`${base}-${i}`}
                onClick={() => setOpen(isOpen ? -1 : i)}
              >
                <span>{it.q}</span>
                <Icon name="chevronDown" className="acc-chevron" />
              </button>
            </h3>
            <div id={`${base}-${i}`} className="acc-a" role="region" hidden={!isOpen}>
              {it.a}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/* ---------------- Seletor de quantidade ---------------- */
export function QuantityStepper({
  value,
  max,
  onChange,
  size = 'md',
  label = 'Quantidade',
}: {
  value: number
  max: number
  onChange: (n: number) => void
  size?: 'sm' | 'md'
  label?: string
}) {
  return (
    <div className={`qty qty-${size}`} role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(value - 1)} disabled={value <= 1} aria-label="Diminuir quantidade">
        <Icon name="minus" size={16} />
      </button>
      <output aria-live="polite">{value}</output>
      <button type="button" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Aumentar quantidade">
        <Icon name="plus" size={16} />
      </button>
    </div>
  )
}

/* ---------------- Estado vazio ---------------- */
export function EmptyState({
  icon,
  title,
  text,
  children,
}: {
  icon: Parameters<typeof Icon>[0]['name']
  title: string
  text?: string
  children?: ReactNode
}) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={28} />
      </span>
      <h2>{title}</h2>
      {text && <p>{text}</p>}
      {children && <div className="empty-actions">{children}</div>}
    </div>
  )
}

/* ---------------- Cabeçalho de seção ---------------- */
export function SectionHead({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="section-head">
      <div>
        <h2>{title}</h2>
        {text && <p>{text}</p>}
      </div>
      {action}
    </div>
  )
}
