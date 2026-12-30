"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { ProductForm, type ProductFormValues } from "@/components/organizer/product-form"
import { EventManageSidebar } from "@/components/organizer/event-manage-sidebar"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Event-scoped item creation — same ProductForm as the standalone-shop /new
// page, just locked to product_type: 'event_product' with this event
// preset. Wrapped in the same EventManageSidebar shell as the main event
// dashboard (mode="manage", activeTab="shop") so "Add item" stays visibly
// inside "manage this event" instead of dropping into the generic top-level
// organizer layout — previously this page had no sidebar at all, which read
// as navigating clean out of the event.
export default function NewEventMerchPage() {
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const eventId = params?.id
  useOrganizerGuard(`/organizer/events/${eventId}/merch/new`)

  const [submitting, setSubmitting] = React.useState(false)
  const [error, setError] = React.useState("")

  const handleSubmit = async (values: ProductFormValues) => {
    setSubmitting(true)
    setError("")
    try {
      const payload: Record<string, unknown> = {
        product_type:      "event_product",
        event_id:          eventId,
        kind:              values.kind,
        title:             values.title,
        description:       values.description || null,
        category:          values.category || null,
        fulfillment:       values.fulfillment,
        images:            values.images,
        is_age_restricted: values.is_age_restricted,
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

      // Merch: the product was created with placeholder price/stock — now
      // add each variant, which recomputes the real rollup server-side.
      if (values.kind === "merch") {
        const productId = data.data.product.id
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
            setError(vData?.message || "Product was created, but a variant failed to save — edit it to fix.");
            router.push(`/organizer/events/${eventId}?tab=merch`)
            return
          }
        }
      }

      router.push(`/organizer/events/${eventId}?tab=merch`)
    } catch {
      setError("Network error.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="flex">
      <EventManageSidebar
        mode="manage"
        eventId={eventId!}
        activeTab="merch"
        onTabChange={(tab) => router.push(`/organizer/events/${eventId}?tab=${tab}`)}
      />
      <div className="min-w-0 flex-1 space-y-5 p-4 sm:p-6">
        <div className="mx-auto max-w-3xl space-y-6">
          <Link
            href={`/organizer/events/${eventId}?tab=merch`}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to shop
          </Link>

          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">New item</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Save it as a draft first. Once you&apos;ve added images and stock, submit it for admin review — it goes
              live after approval, alongside this event&apos;s tickets.
            </p>
          </div>

          <ProductForm
            lockType
            initial={{ product_type: "event_product", event_id: eventId }}
            submitLabel="Save draft"
            onSubmit={handleSubmit}
            submitting={submitting}
            error={error}
          />
        </div>
      </div>
    </div>
  )
}
