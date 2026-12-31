"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useCartDrawer } from "@/lib/cartDrawer"

// There's only one cart UI now — the drawer (components/shop/cart-drawer.tsx).
// This route exists purely so old links/bookmarks to /shop/cart still work:
// land on the shop, pop the same drawer open, done.
export default function CartPage() {
  const router = useRouter()
  const { open } = useCartDrawer()

  React.useEffect(() => {
    open()
    router.replace("/shop")
  }, [open, router])

  return null
}
