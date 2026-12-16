import { request } from './api'
import type { Product, ProductInput, Coupon, CouponInput, Order, OrderDetail, Revenue, CategoryReport, Payout, TopProduct } from '../types/market'
export const market = {
  products: () => request<Product[]>('/produtos'),
  myProducts: () => request<{seller_id: number; store_name: string; products: Product[]}>('/produtos/meus', 'GET', undefined, true),
  myProduct: (id: number) => request<Product>(`/produtos/meus/${id}`, 'GET', undefined, true),
  product: (id: number) => request<Product>(`/produtos/${id}`),
  createProduct: (body: ProductInput) => request<Product>('/produtos', 'POST', body, true),
  updateProduct: (id: number, body: ProductInput & { version: number }) => request<Product>(`/produtos/${id}`, 'PUT', body, true),
  deleteProduct: (id: number) => request<{ message: string }>(`/produtos/${id}`, 'DELETE', undefined, true),
  coupons: () => request<Coupon[]>('/cupons', 'GET', undefined, true),
  createCoupon: (body: CouponInput) => request<Coupon>('/cupons', 'POST', body, true),
  deleteCoupon: (id: number) => request<{ message: string }>(`/cupons/${id}`, 'DELETE', undefined, true),
  orders: () => request<Order[]>('/pedidos', 'GET', undefined, true),
  order: (id: number) => request<OrderDetail>(`/pedidos/${id}`, 'GET', undefined, true),
  createOrder: (items: { product_id: number; quantity: number }[]) => request<OrderDetail>('/pedidos', 'POST', { items }, true),
  applyCoupon: (id: number, code: string) => request<OrderDetail>(`/pedidos/${id}/cupons`, 'POST', { code }, true),
  removeCoupon: (id: number, code: string) => request<OrderDetail>(`/pedidos/${id}/cupons/${encodeURIComponent(code)}`, 'DELETE', undefined, true),
  confirmOrder: (id: number) => request<OrderDetail>(`/pedidos/${id}/confirmar`, 'POST', undefined, true),
  cancelOrder: (id: number) => request<{ id: number; status: 'cancelado' }>(`/pedidos/${id}/cancelar`, 'POST', undefined, true),
  revenue: () => request<Revenue>('/relatorios/faturamento', 'GET', undefined, true),
  categories: () => request<CategoryReport[]>('/relatorios/por-categoria', 'GET', undefined, true),
  payouts: () => request<Payout[]>('/relatorios/repasse', 'GET', undefined, true),
  top: () => request<TopProduct[]>('/relatorios/top-produtos', 'GET', undefined, true),
}
export async function loadDashboard() {
  const [revenue, categories, payouts, top] = await Promise.all([market.revenue(), market.categories(), market.payouts(), market.top()])
  return { revenue, categories, payouts, top }
}
