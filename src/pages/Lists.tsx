import { Link } from '../lib/router'
import { useSeo } from '../lib/hooks'
import { useCompare, useWishlist } from '../context/StoreContext'
import { getProductById, type Product } from '../data/products'
import { Breadcrumbs, EmptyState } from '../components/ui/Primitives'
import { Price, ProductGrid, CompatHint } from '../components/product/ProductParts'
import { Icon } from '../components/ui/Icon'
import { compatSummary, primaryCategory, stockLabel } from '../lib/commerce'

export function Wishlist() {
  const wishlist = useWishlist()
  useSeo({ title: 'Favoritos', noindex: true })
  const products = wishlist.ids.map(getProductById).filter(Boolean) as Product[]
  return (
    <div className="page">
      <div className="container">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Favoritos' }]} />
        <div className="page-head-row">
          <h1 className="page-title">Favoritos</h1>
          {products.length > 0 && (
            <button type="button" className="link-btn" onClick={wishlist.clear}>
              Limpar lista
            </button>
          )}
        </div>
        {products.length === 0 ? (
          <EmptyState icon="heart" title="Nenhum favorito ainda" text="Toque no coração de um produto para guardar e decidir depois.">
            <Link to="/loja" className="btn btn-primary">
              Ver produtos
            </Link>
          </EmptyState>
        ) : (
          <ProductGrid products={products} />
        )}
      </div>
    </div>
  )
}

export function Compare() {
  const compare = useCompare()
  useSeo({ title: 'Comparar produtos', noindex: true })
  const products = compare.ids.map(getProductById).filter(Boolean) as Product[]
  const specKeys = Array.from(new Set(products.flatMap((p) => p.specs.map(([k]) => k))))

  return (
    <div className="page">
      <div className="container">
        <Breadcrumbs items={[{ label: 'Início', to: '/' }, { label: 'Comparar' }]} />
        <div className="page-head-row">
          <h1 className="page-title">Comparar produtos</h1>
          {products.length > 0 && (
            <button type="button" className="link-btn" onClick={compare.clear}>
              Limpar comparação
            </button>
          )}
        </div>
        {products.length === 0 ? (
          <EmptyState icon="compare" title="Nada para comparar" text="Use o botão de comparar nos produtos para ver até 3 lado a lado.">
            <Link to="/loja" className="btn btn-primary">
              Escolher produtos
            </Link>
          </EmptyState>
        ) : (
          <div className="compare-scroll">
            <table className="compare-table">
              <thead>
                <tr>
                  <th scope="col">
                    <span className="sr-only">Característica</span>
                  </th>
                  {products.map((p) => (
                    <th key={p.id} scope="col">
                      <div className="compare-product">
                        <button type="button" className="icon-btn icon-btn-sm" onClick={() => compare.remove(p.id)} aria-label={`Tirar ${p.name}`}>
                          <Icon name="close" size={16} />
                        </button>
                        <Link to={`/produto/${p.slug}`}>
                          <img src={p.images[0]} alt="" width={160} height={160} />
                          <span>{p.name}</span>
                        </Link>
                        <Price value={p.price} compareAt={p.compareAt} size="sm" />
                        <CompatHint product={p} compact />
                        <Link to={`/produto/${p.slug}`} className="btn btn-dark btn-sm">
                          Ver produto
                        </Link>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope="row">Categoria</th>
                  {products.map((p) => (
                    <td key={p.id}>{primaryCategory(p)?.name}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Marca</th>
                  {products.map((p) => (
                    <td key={p.id}>{p.brand}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Compatibilidade</th>
                  {products.map((p) => (
                    <td key={p.id}>{p.compat === 'device' ? 'Smartphone' : compatSummary(p)}</td>
                  ))}
                </tr>
                <tr>
                  <th scope="row">Estoque</th>
                  {products.map((p) => (
                    <td key={p.id}>{stockLabel(p.stock).text}</td>
                  ))}
                </tr>
                {specKeys.map((k) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    {products.map((p) => (
                      <td key={p.id}>{p.specs.find(([s]) => s === k)?.[1] ?? '–'}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">Destaques</th>
                  {products.map((p) => (
                    <td key={p.id}>
                      <ul className="compare-ticks">
                        {p.highlights.map((h) => (
                          <li key={h}>{h}</li>
                        ))}
                      </ul>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
