import { createContext, useContext } from 'react'
import type { CartItem, Product } from '../types/market'
type Cart = {
  items: CartItem[]
  add: (product: Product) => void
  change: (id: number, quantity: number) => void
  clear: () => void
  count: number
}
export const Context = createContext<Cart | null>(null)
export function useCart() {
  const c = useContext(Context)
  if (!c) throw new Error('CartProvider ausente')
  return c
}
