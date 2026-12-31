"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { ProductForm, type ProductFormValues } from "@/components/organizer/product-form"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

export default function NewProductPage() {
  const router = useRouter()
  useOrganizerGuard("/organizer/shop/new")
  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState("")

  const handleSubmit = async (values: ProductFormValues) => {
    setSubmitting(true)
    setError("")
    try {
      const needsPickup = values.fulfillment === "pickup" || values.fulfillment === "both"

      const payload: Record<string, unknown> = {
        product_type:        "shop_product",
        kind:                values.kind,
        title:               values.title,
        description:         values.description || null,
        category:            values.category || null,
        fulfillment:         values.fulfillment,
        pickup_location:     needsPickup ? (values.pickup_location || null) : null,
        pickup_location_url: needsPickup ? (values.pickup_location_url || null) : null,
        images:              values.images,
        is_age_restricted:   false,
        ...(values.kind === "product"
          ? { price: Number(values.price), stock_quantity: Number(values.stock_quantity) }
          : {}),
      }

      const res = await fetch(`${API_URL}/api/organizer/shop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!data?.success) {
        setError(data?.message || "Couldn't create the product.")
        return
      }

      const productId = data.data.product.id

      // Merch: the product was created with placeholder price/stock — now
      // add each variant, which recomputes the real rollup server-side.
      if (values.kind === "merch") {
        for (const v of values.variants) {
          const vRes = await fetch(`${API_URL}/api/organizer/shop/${productId}/variants`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            credentials: "include",
            body: JSON.stringify({
              size: v.size || null,
              color: v.color || null,
              price: Number(v.price),
              stock_quantity: Number(v.stock_quantity),
            }),
          })
          const vData = await vRes.json()
          if (!vData?.success) {
            setError(vData?.message || "Product was created, but a variant failed to save. Edit it to fix.");
            router.push(`/organizer/shop/${productId}/edit`)
            return
          }
        }
      }

      router.push(`/organizer/shop/${productId}/edit`)
    } catch {
      setError("Network error.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href="/organizer/shop"
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to shop
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">New product</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Save it as a draft first. Once you&apos;ve added images and stock, submit it for admin review - it goes live after approval.
          Selling for a specific event? Add it from that event&apos;s Shop tab instead.
        </p>
      </div>

      <ProductForm
        lockType
        initial={{ product_type: "shop_product", event_id: null }}
        submitLabel="Save draft"
        onSubmit={handleSubmit}
        submitting={submitting}
        error={error}
      />
    </div>
  )
}
