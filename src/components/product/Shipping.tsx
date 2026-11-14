import { useState } from 'react'
import { Icon } from '../ui/Icon'
import { STORE } from '../../config/store'
import { lookupCep, maskCep, onlyDigits } from '../../lib/masks'
import { money } from '../../lib/commerce'
import { normalize } from '../../lib/search'

interface Result {
  place: string
  lines: { label: string; value: string }[]
}

/** Estimativa de frete pelas regras cadastradas no painel (o valor final sai no pedido) */
export function ShippingEstimator({ subtotal, compact = false }: { subtotal: number; compact?: boolean }) {
  const [cep, setCep] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  const calc = async () => {
    if (onlyDigits(cep).length !== 8) {
      setError('Digite os 8 números do CEP.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const r = await lookupCep(cep)
      if (!r) {
        setError('CEP não encontrado.')
        setResult(null)
        return
      }
      const local = STORE.delivery.localCities.find((c) => normalize(c.city) === normalize(r.city) && c.state.toUpperCase() === r.state.toUpperCase())
      const lines: Result['lines'] = []
      if (local) {
        const free = STORE.delivery.freeShippingFrom != null && subtotal >= STORE.delivery.freeShippingFrom
        lines.push({ label: `Entrega local${local.days ? ` (${local.days})` : ''}`, value: free ? 'Grátis' : money(Number(local.price) || 0) })
        if (!free && STORE.delivery.freeShippingFrom != null)
          lines.push({ label: 'Frete grátis', value: `acima de ${money(STORE.delivery.freeShippingFrom)}` })
      } else {
        lines.push({ label: 'Correios ou transportadora', value: 'valor e prazo no atendimento' })
      }
      if (STORE.delivery.localPickup) lines.push({ label: 'Retirada na loja', value: 'Grátis' })
      setResult({ place: `${r.city}/${r.state}`, lines })
    } catch {
      setError('Não conseguimos consultar o CEP agora. O frete é informado no atendimento.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className={`shipcalc ${compact ? 'shipcalc-compact' : ''}`}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          calc()
        }}
      >
        <label htmlFor={compact ? 'frete-cep-c' : 'frete-cep'}>
          <Icon name="truck" size={18} />
          Calcular frete
        </label>
        <div className="shipcalc-row">
          <input
            id={compact ? 'frete-cep-c' : 'frete-cep'}
            value={cep}
            onChange={(e) => setCep(maskCep(e.target.value))}
            inputMode="numeric"
            autoComplete="postal-code"
            placeholder="00000-000"
          />
          <button type="submit" className="btn btn-ghost btn-sm" disabled={loading}>
            {loading ? 'Calculando…' : 'Calcular'}
          </button>
        </div>
      </form>
      {error && <p className="field-error">{error}</p>}
      {result && (
        <div className="shipcalc-result" aria-live="polite">
          <p>Para {result.place}:</p>
          <ul>
            {result.lines.map((l) => (
              <li key={l.label}>
                <span>{l.label}</span>
                <strong>{l.value}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}
