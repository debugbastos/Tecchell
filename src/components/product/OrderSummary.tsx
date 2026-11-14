import { Link } from '../../lib/router'
import { money, installments, type Totals } from '../../lib/commerce'
import { shippingText } from '../../lib/whatsapp'
import { STORE } from '../../config/store'
import type { CartLine } from '../../context/StoreContext'

export function SummaryLines({ lines, editable = false }: { lines: CartLine[]; editable?: boolean }) {
  return (
    <ul className="sum-lines">
      {lines.map((l) => (
        <li key={l.key}>
          <span className="sum-img">
            <img src={l.image} alt="" width={56} height={56} />
            <em>{l.qty}</em>
          </span>
          <span className="sum-name">
            {l.product.name}
            {l.details.length > 0 && <small>{l.details.join(' / ')}</small>}
          </span>
          <strong>{money(l.unit * l.qty)}</strong>
        </li>
      ))}
      {editable && (
        <li className="sum-edit">
          <Link to="/carrinho">Alterar itens</Link>
        </li>
      )}
    </ul>
  )
}

export function SummaryTotals({
  totals,
  pickup = false,
  showPixHint = true,
  loading = false,
}: {
  totals: Totals
  pickup?: boolean
  showPixHint?: boolean
  loading?: boolean
}) {
  const inst = installments(totals.total)
  const plusShipping = !pickup && totals.shippingCost == null
  return (
    <dl className={`sum-totals ${loading ? 'is-loading' : ''}`} aria-busy={loading}>
      <div>
        <dt>Subtotal</dt>
        <dd>{money(totals.subtotal)}</dd>
      </div>
      {totals.couponDiscount > 0 && (
        <div className="is-discount">
          <dt>Cupom {totals.couponCode}</dt>
          <dd>−{money(totals.couponDiscount)}</dd>
        </div>
      )}
      {totals.pixDiscount > 0 && (
        <div className="is-discount">
          <dt>Desconto Pix ({STORE.payments.pixDiscountPercent}%)</dt>
          <dd>−{money(totals.pixDiscount)}</dd>
        </div>
      )}
      <div>
        <dt>Frete</dt>
        <dd>{shippingText(totals, pickup)}</dd>
      </div>
      <div className="sum-total">
        <dt>{plusShipping ? 'Total sem frete' : 'Total'}</dt>
        <dd>{money(totals.total)}</dd>
      </div>
      {showPixHint && totals.pixDiscount === 0 && totals.total > 0 && (
        <p className="sum-hint">
          ou {money(totals.total * (1 - STORE.payments.pixDiscountPercent / 100))} no Pix
          {inst.n > 1 && <> | {inst.n}x de {money(inst.value)} sem juros</>}
        </p>
      )}
      {!totals.confirmed && totals.subtotal > 0 && <p className="sum-hint">Valores conferidos pela loja ao registrar o pedido.</p>}
    </dl>
  )
}
