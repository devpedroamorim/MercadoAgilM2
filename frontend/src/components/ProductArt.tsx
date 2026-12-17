import type { Product } from '../types/market'
import { productArt } from '../utils/catalog'
export function ProductArt({ product, compact = false }: { product: Product; compact?: boolean }) {
  const art = productArt(product)
  return <div className={`product-visual art-${art}${compact ? ' compact-art' : ''}`}><img src={`/produtos-ilustrados/${art}.svg`} alt={`Ilustração de ${product.name}`} loading="lazy"/><span className="art-label">Ilustração</span></div>
}
