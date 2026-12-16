import type { Product, Role } from '../types/market'

type Inventory = { seller_id: number; store_name: string; products: Product[] }
type CatalogApi = {
  products: () => Promise<Product[]>
  product: (id: number) => Promise<Product>
  myProducts: () => Promise<Inventory>
  myProduct: (id: number) => Promise<Product>
}
type CatalogData = { products: Product[]; storeName: string | null }

// The seller path never fetches the public catalog, including on error or empty stock.
export function createCatalogAccess(api: CatalogApi) {
  const general = async (): Promise<CatalogData> => ({
    products: await api.products(),
    storeName: null,
  })
  const privateCatalog = async (): Promise<CatalogData> => {
    const inventory = await api.myProducts()
    if (
      !Number.isSafeInteger(inventory.seller_id) ||
      inventory.seller_id <= 0 ||
      !Array.isArray(inventory.products) ||
      inventory.products.some((p) => p.seller_id !== inventory.seller_id)
    ) {
      throw new Error('Não foi possível validar os produtos da sua loja.')
    }
    return { products: inventory.products, storeName: inventory.store_name }
  }
  return {
    listFor: (role?: Role) => role === 'vendedor' ? privateCatalog : general,
    detail: (role: Role | undefined, id: number) =>
      role === 'vendedor' ? api.myProduct(id) : api.product(id),
  }
}
