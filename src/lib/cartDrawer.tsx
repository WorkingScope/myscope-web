"use client"

import * as React from "react"

// Tiny UI-state-only context: whether the mini-cart drawer is open. Separate
// from ShopCartProvider (the actual cart data) so any component — the
// product page's "Add to cart", the header's cart icon — can open the
// drawer without needing to know anything about cart contents.
interface CartDrawerStore {
  isOpen: boolean
  open: () => void
  close: () => void
}

const CartDrawerContext = React.createContext<CartDrawerStore | null>(null)

export function CartDrawerProvider({ children }: { children: React.ReactNode }) {
  const [isOpen, setIsOpen] = React.useState(false)
  const open = React.useCallback(() => setIsOpen(true), [])
  const close = React.useCallback(() => setIsOpen(false), [])
  const value = React.useMemo(() => ({ isOpen, open, close }), [isOpen, open, close])
  return <CartDrawerContext.Provider value={value}>{children}</CartDrawerContext.Provider>
}

export function useCartDrawer(): CartDrawerStore {
  const ctx = React.useContext(CartDrawerContext)
  if (!ctx) {
    throw new Error("useCartDrawer must be used inside CartDrawerProvider")
  }
  return ctx
}
