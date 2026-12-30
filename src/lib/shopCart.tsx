"use client"

import * as React from "react"

// Per-organizer cart, persisted in localStorage. One cart per organizer so
// every order maps cleanly to one organizer's payout. Switching organizers
// keeps both carts separately so a buyer can stage purchases across stores.
//
// Storage shape (localStorage key "myscope:shop-carts:v1"):
//   { [organizerId: string]: CartItem[] }
//
// CartItem snapshots title/image/price at add-time so the cart row renders
// even after the buyer's product page closes. The server re-validates prices
// at checkout, so this snapshot is purely for UI.

const STORAGE_KEY = "myscope:shop-carts:v1"
const STORAGE_VERSION = 1

export interface CartItem {
  product_id: string
  // Set for 'merch' products (size/color variant picked on the product
  // page); null for 'product' kind, which has no variants. Two lines with
  // the same product_id but different variant_id are separate cart rows.
  variant_id: string | null
  // Snapshot of the variant's "S / Red"-style label, for display only.
  variant_label: string | null
  organizer_id: string
  title: string
  image: string | null
  unit_price: number
  currency: string
  quantity: number
  fulfillment: "shipping" | "pickup" | "both"
  // Whether this item can ship — set from product.fulfillment so the cart
  // page can warn before checkout when mixing pickup-only + shipping items.
  // Snapshot of the admin-controlled convenience-fee toggle at add-time —
  // purely for the checkout summary's fee estimate. The server is
  // authoritative: it re-reads the product's live flag at order-create time,
  // so a stale snapshot here (admin flips it after the item was added) never
  // affects what's actually charged, only the pre-payment preview.
  convenience_fee_enabled: boolean
  // Snapshot of the admin-controlled per-product fee PERCENTAGE override at
  // add-time (fraction, e.g. 0.035 = 3.5%; null = platform-wide default).
  // Same staleness caveat as convenience_fee_enabled above.
  convenience_fee_pct?: number | null
  // Snapshot of the admin-controlled Koko (BNPL) toggle at add-time, same
  // caveats as convenience_fee_enabled above — UI-only, server re-reads the
  // live flag (across ALL items) at Koko payment-initialize time.
  koko_enabled: boolean
  added_at: number
}

type Carts = Record<string, CartItem[]>

interface CartStore {
  carts: Carts
  setCarts: (next: Carts) => void
  version: number
}

const CartContext = React.createContext<CartStore | null>(null)

function readFromStorage(): Carts {
  if (typeof window === "undefined") return {}
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== "object") return {}
    if (parsed.version !== STORAGE_VERSION) return {}
    return (parsed.carts as Carts) || {}
  } catch {
    return {}
  }
}

function writeToStorage(carts: Carts) {
  if (typeof window === "undefined") return
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: STORAGE_VERSION, carts }),
    )
  } catch { /* quota or private-mode — silent */ }
}

export function ShopCartProvider({ children }: { children: React.ReactNode }) {
  const [carts, setCartsState] = React.useState<Carts>({})
  const [version, setVersion]  = React.useState(0)

  // Hydrate from localStorage once on mount. Server-rendered initial state
  // is empty so SSR + first client render match.
  React.useEffect(() => {
    setCartsState(readFromStorage())
    setVersion((v) => v + 1)
  }, [])

  // Cross-tab sync — if the user opens a second tab and edits the cart, this
  // tab picks up the change next render.
  React.useEffect(() => {
    function onStorage(e: StorageEvent) {
      if (e.key !== STORAGE_KEY) return
      setCartsState(readFromStorage())
      setVersion((v) => v + 1)
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [])

  const setCarts = React.useCallback((next: Carts) => {
    setCartsState(next)
    setVersion((v) => v + 1)
    writeToStorage(next)
  }, [])

  const value = React.useMemo(() => ({ carts, setCarts, version }), [carts, setCarts, version])
  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

function useStore(): CartStore {
  const ctx = React.useContext(CartContext)
  if (!ctx) {
    throw new Error("useShopCart must be used inside ShopCartProvider")
  }
  return ctx
}

/**
 * Hook returning all carts and primitives to mutate them. Components should
 * usually prefer the more targeted hooks below.
 */
export function useShopCarts() {
  const store = useStore()
  return store.carts
}

/**
 * Hook returning the cart for a single organizer + mutation helpers.
 *
 * Adding an item with the same product_id increments quantity; pass replace=true
 * to overwrite (used on the cart page when the user types a quantity).
 */
export function useShopCart(organizerId: string | null | undefined) {
  const { carts, setCarts } = useStore()
  const cart = organizerId ? (carts[organizerId] || []) : []

  const setCart = React.useCallback((nextItems: CartItem[]) => {
    if (!organizerId) return
    const next = { ...carts }
    if (nextItems.length === 0) {
      delete next[organizerId]
    } else {
      next[organizerId] = nextItems
    }
    setCarts(next)
  }, [carts, organizerId, setCarts])

  // Two lines match (for increment / remove / quantity purposes) only when
  // BOTH product_id and variant_id agree — a 'merch' product with two
  // different variants in the cart is two separate rows, not one.
  const sameLine = (c: CartItem, productId: string, variantId: string | null) =>
    c.product_id === productId && (c.variant_id ?? null) === (variantId ?? null)

  const add = React.useCallback((item: Omit<CartItem, "added_at"> & { quantity?: number }, options?: { replace?: boolean }) => {
    if (!organizerId) return
    const qty = item.quantity && item.quantity > 0 ? item.quantity : 1
    const variantId = item.variant_id ?? null
    const existing = cart.find(c => sameLine(c, item.product_id, variantId))
    let next: CartItem[]
    if (existing) {
      next = cart.map(c => sameLine(c, item.product_id, variantId)
        ? { ...c, quantity: options?.replace ? qty : c.quantity + qty }
        : c,
      )
    } else {
      next = [...cart, { ...item, variant_id: variantId, quantity: qty, added_at: Date.now() }]
    }
    setCart(next)
  }, [cart, organizerId, setCart])

  const remove = React.useCallback((productId: string, variantId: string | null = null) => {
    setCart(cart.filter(c => !sameLine(c, productId, variantId)))
  }, [cart, setCart])

  const setQuantity = React.useCallback((productId: string, quantity: number, variantId: string | null = null) => {
    if (quantity <= 0) {
      setCart(cart.filter(c => !sameLine(c, productId, variantId)))
      return
    }
    setCart(cart.map(c => sameLine(c, productId, variantId) ? { ...c, quantity } : c))
  }, [cart, setCart])

  const clear = React.useCallback(() => setCart([]), [setCart])

  const subtotal = cart.reduce((sum, c) => sum + c.unit_price * c.quantity, 0)
  const itemCount = cart.reduce((sum, c) => sum + c.quantity, 0)

  return { cart, add, remove, setQuantity, clear, subtotal, itemCount }
}

/**
 * Returns the total item count across all organizer carts. Used by the
 * navbar badge.
 */
export function useCartBadgeCount() {
  const { carts } = useStore()
  return Object.values(carts).reduce(
    (sum, items) => sum + items.reduce((s, c) => s + c.quantity, 0),
    0,
  )
}
