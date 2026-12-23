"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ArrowLeft } from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { ProductForm, type ProductFormValues } from "@/components/organizer/product-form"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Event-scoped merch creation — same ProductForm as the standalone-shop /new
// page, just locked to product_type: 'event_product' with this event
// preset. Keeps "add merch" firmly inside "manage this event" instead of a
// generic form with an event-picker buried in it (see the Merch tab).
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
        title:             values.title,
        description:       values.description || null,
        category:          values.category || null,
        price:             Number(values.price),
        stock_quantity:    Number(values.stock_quantity),
        fulfillment:       values.fulfillment,
        images:            values.images,
        is_age_restricted: values.is_age_restricted,
      }

      const res = await fetch(`${API_URL}/api/organizer/shop`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data?.success) {
        router.push(`/organizer/events/${eventId}?tab=merch`)
      } else {
        setError(data?.message || "Couldn't create the product.")
      }
    } catch {
      setError("Network error.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-4 sm:p-6">
      <Link
        href={`/organizer/events/${eventId}?tab=merch`}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to merch
      </Link>

      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">New event merch</h1>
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
  )
}
