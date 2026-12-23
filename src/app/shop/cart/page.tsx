"use client"

import Link from "next/link"
import { ShoppingBag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useShopCarts } from "@/lib/shopCart"
import { OrganizerCartSection, useOrganizerBrands } from "@/components/shop/organizer-cart-section"

export default function CartPage() {
  const carts = useShopCarts()
  const organizerIds = Object.keys(carts).filter(id => (carts[id]?.length ?? 0) > 0)
  const orgInfo = useOrganizerBrands(organizerIds)

  return (
    <main className="min-h-screen pt-24 pb-20">
      <div className="mx-auto w-full max-w-4xl px-4 sm:px-6 lg:px-8">
        <header className="mb-6">
          <h1 className="flex items-center gap-2 text-3xl font-semibold tracking-tight text-foreground">
            <ShoppingBag className="h-7 w-7 text-primary" />
            Your cart
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Carts are kept separate per organizer so each checkout flows directly to that storefront.
          </p>
        </header>

        {organizerIds.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
            <ShoppingBag className="mx-auto h-10 w-10 text-muted-foreground" />
            <h2 className="mt-3 text-lg font-semibold text-foreground">Your cart is empty</h2>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Browse the shop and add a product to get started.
            </p>
            <Button asChild className="mt-4">
              <Link href="/shop">Go to shop</Link>
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {organizerIds.map((id) => (
              <OrganizerCartSection key={id} organizerId={id} organizer={orgInfo[id]} />
            ))}
          </div>
        )}
      </div>
    </main>
  )
}
