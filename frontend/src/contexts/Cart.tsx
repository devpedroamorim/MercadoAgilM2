import { useState } from 'react'
import type { ReactNode } from 'react'
import type { CartItem, Product } from '../types/market'
import { Context } from './CartContext'
export function CartProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  function add(product: Product) {
    if (product.stock < 1) return
    setItems((old) => {
      const found = old.find((x) => x.product.id === product.id)
      return found
        ? old.map((x) =>
            x.product.id === product.id
              ? { product, quantity: Math.min(x.quantity + 1, product.stock) }
              : x,
          )
        : [...old, { product, quantity: 1 }]
    })
  }
  function change(id: number, quantity: number) {
    setItems((old) =>
      old.flatMap((x) =>
        x.product.id !== id
          ? [x]
          : quantity <= 0
            ? []
            : [
                {
                  ...x,
                  quantity: Math.min(
                    x.product.stock,
                    Math.max(1, Math.floor(quantity)),
                  ),
                },
              ],
      ),
    )
  }
  return (
    <Context.Provider
      value={{
        items,
        add,
        change,
        clear: () => setItems([]),
        count: items.reduce((n, x) => n + x.quantity, 0),
      }}
    >
      {children}
    </Context.Provider>
  )
}
