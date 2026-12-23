"use client"

import Link from "next/link"
import { ShoppingBag } from "lucide-react"
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Button } from "@/components/ui/button"
import { useCartDrawer } from "@/lib/cartDrawer"
import { useShopCarts } from "@/lib/shopCart"
import { OrganizerCartSection, useOrganizerBrands } from "@/components/shop/organizer-cart-section"

// Global mini-cart — a side panel on desktop, a bottom sheet on mobile (see
// components/ui/sheet.tsx), opened from the product page's "Add to cart" and
// the header's cart icon instead of navigating away to /shop/cart. That full
// page still exists as a direct-link-capable fallback, just isn't the
// primary way to reach the cart anymore.
export function CartDrawer() {
  const { isOpen, close } = useCartDrawer()
  const carts = useShopCarts()
  const organizerIds = Object.keys(carts).filter(id => (carts[id]?.length ?? 0) > 0)
  const orgInfo = useOrganizerBrands(organizerIds)

  return (
    <Sheet open={isOpen} onOpenChange={(open) => { if (!open) close() }}>
      <SheetContent className="overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <ShoppingBag className="h-5 w-5 text-primary" />
            Your cart
          </SheetTitle>
        </SheetHeader>

        {organizerIds.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
            <ShoppingBag className="h-10 w-10 text-muted-foreground" />
            <h2 className="mt-3 text-base font-semibold text-foreground">Your cart is empty</h2>
            <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
              Browse the shop and add a product to get started.
            </p>
            <Button asChild className="mt-4" onClick={close}>
              <Link href="/shop">Go to shop</Link>
            </Button>
          </div>
        ) : (
          <div className="flex-1 space-y-4 overflow-y-auto">
            {organizerIds.map((id) => (
              <OrganizerCartSection
                key={id}
                organizerId={id}
                organizer={orgInfo[id]}
                onCheckoutClick={close}
              />
            ))}
          </div>
        )}
      </SheetContent>
    </Sheet>
  )
}
