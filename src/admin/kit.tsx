import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { errorMessage } from '../lib/api'
import { Icon, type IconName } from '../components/ui/Icon'
import { useBodyLock, useDialogFocus } from '../lib/hooks'

/* ---------- carregamento ---------- */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const seq = useRef(0)
  const run = useCallback(() => {
    const id = ++seq.current
    setState((s) => ({ ...s, loading: true, error: null }))
    fn()
      .then((data) => id === seq.current && setState({ data, error: null, loading: false }))
      .catch((e) => id === seq.current && setState({ data: null, error: errorMessage(e), loading: false }))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
  useEffect(run, [run])
  return { ...state, reload: run }
}

export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms)
    return () => window.clearTimeout(t)
  }, [value, ms])
  return v
}

/* ---------- formatação ---------- */
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
export const brlf = (v: number | string | null | undefined) => brl.format(Number(v ?? 0)).replace(/ /g, ' ')
const dt = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const d = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' })
export const dateTime = (v: string | null | undefined) => (v ? dt.format(new Date(v)) : '–')
export const dateOnly = (v: string | null | undefined) => (v ? d.format(new Date(v)) : '–')
export const isoDay = (date: Date) => {
  const z = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return z.toISOString().slice(0, 10)
}
export const phoneFmt = (p: string | null | undefined) => {
  const x = (p ?? '').replace(/\D/g, '')
  if (x.length === 11) return `(${x.slice(0, 2)}) ${x.slice(2, 7)}-${x.slice(7)}`
  if (x.length === 10) return `(${x.slice(0, 2)}) ${x.slice(2, 6)}-${x.slice(6)}`
  return p ?? ''
}

/* ---------- exportação CSV (abre no Excel) ---------- */
export function downloadCsv(name: string, rows: Record<string, unknown>[]) {
  if (!rows.length) return
  const cols = Array.from(rows.reduce((s, r) => (Object.keys(r).forEach((k) => s.add(k)), s), new Set<string>()))
  const esc = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v)
    return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const csv = '﻿' + [cols.join(';'), ...rows.map((r) => cols.map((c) => esc(r[c])).join(';'))].join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  a.download = `${name}-${isoDay(new Date())}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/* ---------- peças de interface ---------- */
export function PageHead({ title, text, actions }: { title: string; text?: string; actions?: ReactNode }) {
  return (
    <header className="ad-head">
      <div>
        <h1>{title}</h1>
        {text && <p>{text}</p>}
      </div>
      {actions && <div className="ad-head-actions">{actions}</div>}
    </header>
  )
}

export function Stat({ label, value, hint, icon, tone }: { label: string; value: ReactNode; hint?: string; icon?: IconName; tone?: 'ok' | 'warn' | 'bad' }) {
  return (
    <div className={`ad-stat ${tone ? `ad-stat-${tone}` : ''}`}>
      {icon && <Icon name={icon} size={20} />}
      <span className="ad-stat-label">{label}</span>
      <strong className="ad-stat-value">{value}</strong>
      {hint && <span className="ad-stat-hint">{hint}</span>}
    </div>
  )
}

export function Loading({ state }: { state: { loading: boolean; error: string | null; reload: () => void } }) {
  if (state.error)
    return (
      <div className="form-error" role="alert">
        <Icon name="alert" size={18} />
        {state.error}{' '}
        <button type="button" className="link-btn" onClick={state.reload}>
          Tentar de novo
        </button>
      </div>
    )
  if (state.loading)
    return (
      <div className="skeleton-list" aria-busy="true" aria-label="Carregando">
        <span />
        <span />
        <span />
      </div>
    )
  return null
}

export function Empty({ text }: { text: string }) {
  return <p className="ad-empty">{text}</p>
}

export function AdModal({ open, title, onClose, children, wide = false }: { open: boolean; title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useBodyLock(open)
  const ref = useDialogFocus(open, onClose)
  if (!open) return null
  return (
    <div className="overlay overlay-center" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div ref={ref} className={`modal ad-modal ${wide ? 'ad-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="drawer-head">
          <h2 className="drawer-title">{title}</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar">
            <Icon name="close" />
          </button>
        </div>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  )
}

/** Confirmação dentro da página (sem window.confirm) */
export function useConfirm() {
  const [ask, setAsk] = useState<{ text: string; action: () => void; danger?: boolean } | null>(null)
  const node = (
    <AdModal open={!!ask} title="Confirmar" onClose={() => setAsk(null)}>
      <p>{ask?.text}</p>
      <div className="row-actions">
        <button
          type="button"
          className={`btn ${ask?.danger ? 'btn-danger' : 'btn-primary'}`}
          data-autofocus
          onClick={() => {
            const a = ask?.action
            setAsk(null)
            a?.()
          }}
        >
          Confirmar
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => setAsk(null)}>
          Voltar
        </button>
      </div>
    </AdModal>
  )
  return { confirm: (text: string, action: () => void, danger = false) => setAsk({ text, action, danger }), node }
}

export function Pager({ page, total, size, onPage }: { page: number; total: number; size: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / size))
  if (pages <= 1) return null
  return (
    <nav className="ad-pager" aria-label="Páginas">
      <button type="button" className="btn btn-ghost btn-sm" disabled={page <= 0} onClick={() => onPage(page - 1)}>
        <Icon name="chevronLeft" size={16} /> Anterior
      </button>
      <span>
        Página {page + 1} de {pages} ({total})
      </span>
      <button type="button" className="btn btn-ghost btn-sm" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
        Próxima <Icon name="chevronRight" size={16} />
      </button>
    </nav>
  )
}

/** Barras simples em SVG (vendas por dia) */
export function BarChart({ data, format }: { data: { label: string; value: number; sub?: number }[]; format: (v: number) => string }) {
  const max = Math.max(1, ...data.map((x) => x.value))
  const w = 100 / Math.max(1, data.length)
  const [hover, setHover] = useState<number | null>(null)
  const ticks = data.length > 16 ? Math.ceil(data.length / 8) : 1
  return (
    <div className="ad-chart">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Vendas por dia">
        {[0.25, 0.5, 0.75].map((y) => (
          <line key={y} x1="0" x2="100" y1={40 - y * 38} y2={40 - y * 38} className="ad-chart-grid" />
        ))}
        {data.map((x, i) => {
          const h = (x.value / max) * 38
          return (
            <rect
              key={i}
              x={i * w + w * 0.15}
              y={40 - h}
              width={w * 0.7}
              height={Math.max(h, x.value > 0 ? 0.6 : 0)}
              rx="0.4"
              className={hover === i ? 'is-on' : ''}
              onMouseEnter={() => setHover(i)}
              onMouseLeave={() => setHover(null)}
            />
          )
        })}
      </svg>
      <div className="ad-chart-x">
        {data.map((x, i) => (
          <span key={i} style={{ width: `${w}%` }}>
            {i % ticks === 0 ? x.label : ''}
          </span>
        ))}
      </div>
      <p className="ad-chart-tip" aria-live="polite">
        {hover != null ? `${data[hover].label}: ${format(data[hover].value)}${data[hover].sub != null ? ` em ${data[hover].sub} pedido(s)` : ''}` : 'Passe o mouse sobre as barras para ver o valor do dia.'}
      </p>
    </div>
  )
}

/* ---------- campos ---------- */
export function F({ label, children, hint, span }: { label: string; children: ReactNode; hint?: string; span?: boolean }) {
  return (
    <label className={`field ${span ? 'span-2' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  )
}

/** Lista de textos, uma linha por item */
export function LinesInput({ value, onChange, rows = 3, placeholder }: { value: string[]; onChange: (v: string[]) => void; rows?: number; placeholder?: string }) {
  const [text, setText] = useState(value.join('\n'))
  useEffect(() => setText(value.join('\n')), [value.join('\n')]) // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <textarea
      rows={rows}
      value={text}
      placeholder={placeholder}
      onChange={(e) => {
        setText(e.target.value)
        onChange(e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))
      }}
    />
  )
}

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
