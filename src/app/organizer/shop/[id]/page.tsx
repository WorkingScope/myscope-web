"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Clock,
  Edit3,
  ExternalLink,
  Loader,
  MapPin,
  Package,
  Receipt,
  Wallet,
} from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ExpandableText } from "@/components/ui/expandable-text"
import { EventManageSidebar } from "@/components/organizer/event-manage-sidebar"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Shared card surface — shadow-based elevation, matching Overview and Event
// Manage, rather than the older border+backdrop-blur treatment.
const CARD = "rounded-2xl bg-card shadow-sm dark:ring-1 dark:ring-white/10"

type ProductStatus = "draft" | "pending_review" | "published" | "sold_out" | "rejected" | "archived"

interface Variant {
  id: string
  size: string | null
  color: string | null
  price: number | string
  stock_quantity: number
}

interface Product {
  id: string
  product_type: "event_product" | "shop_product"
  event_id: string | null
  kind: "product" | "merch"
  title: string
  description: string | null
  category: string | null
  price: number | string
  currency: string
  stock_quantity: number
  fulfillment: "shipping" | "pickup" | "both"
  pickup_location: string | null
  pickup_location_url: string | null
  images: string[]
  status: ProductStatus
  rejection_reason: string | null
}

const STATUS_META: Record<
  ProductStatus,
  { label: string; variant: "default" | "warning" | "success" | "destructive" | "outline" }
> = {
  draft:          { label: "Draft",     variant: "outline" },
  pending_review: { label: "In review", variant: "warning" },
  published:      { label: "Live",      variant: "success" },
  sold_out:       { label: "Sold out",  variant: "warning" },
  rejected:       { label: "Rejected",  variant: "destructive" },
  archived:       { label: "Archived",  variant: "destructive" },
}

function formatMoney(amount: number | string, currency = "LKR") {
  const n = typeof amount === "number" ? amount : Number(amount)
  if (!Number.isFinite(n)) return `${currency} -`
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

// Suspense wrapper — useSearchParams() (for ?fromEvent=) bails Next prerender otherwise.
export default function ProductOverviewPage() {
  return (
    <React.Suspense fallback={null}>
      <ProductOverviewPageInner />
    </React.Suspense>
  )
}

function ProductOverviewPageInner() {
  const params = useParams()
  const searchParams = useSearchParams()
  const router = useRouter()
  // Set when this page was opened from an event's Shop tab (see
  // organizer/events/[id]/page.tsx's MerchTab) — shared between standalone
  // shop products and event-linked ones, same pattern as the Edit page.
  const fromEvent = searchParams.get("fromEvent")
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params!.id[0] : ""
  const { user, loading: authLoading } = useOrganizerGuard(`/organizer/shop/${id}`)

  const [product, setProduct] = React.useState<Product | null>(null)
  const [variants, setVariants] = React.useState<Variant[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [stats, setStats] = React.useState<{ revenue: number; orderCount: number; pendingFulfillment: number } | null>(null)

  React.useEffect(() => {
    if (!id || !user) return
    let cancelled = false
    ;(async () => {
      try {
        setLoading(true)
        setError("")
        const res = await fetch(`${API_URL}/api/organizer/shop/${id}`, { credentials: "include" })
        const data = await res.json()
        if (cancelled) return
        if (data?.success) {
          setProduct(data.data?.product)
          setVariants(data.data?.variants ?? [])
        } else {
          setError(data?.message || "Couldn't load product.")
        }
      } catch {
        if (!cancelled) setError("Network error.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [id, user])

  // Order-management summary — revenue, order count, and how many Confirmed
  // orders still need fulfilling. Confirmed-only, matching the Orders page's
  // default filter.
  React.useEffect(() => {
    if (!id || !user) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${API_URL}/api/organizer/shop/orders?product_id=${id}`, { credentials: "include" })
        const data = await res.json()
        if (cancelled || !data?.success) return
        const orders = (data.data?.orders ?? []) as Array<{ status: string; fulfillment_status: string; total_amount: number | string }>
        const confirmed = orders.filter((o) => o.status === "Confirmed")
        setStats({
          revenue: confirmed.reduce((s, o) => s + (Number(o.total_amount) || 0), 0),
          orderCount: confirmed.length,
          pendingFulfillment: confirmed.filter((o) => ["pending", "preparing"].includes(o.fulfillment_status)).length,
        })
      } catch { /* stats are a nice-to-have, never block the page */ }
    })()
    return () => { cancelled = true }
  }, [id, user])

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const backHref = fromEvent ? `/organizer/events/${fromEvent}?tab=merch` : "/organizer/shop"
  const editHref = `/organizer/shop/${id}/edit${fromEvent ? `?fromEvent=${fromEvent}` : ""}`

  if (!product) {
    return (
      <div className={`${CARD} p-6 text-sm text-muted-foreground`}>
        {error || "Product not found."}
        <div className="mt-3">
          <Button asChild variant="outline" size="sm">
            <Link href={backHref}>Back to shop</Link>
          </Button>
        </div>
      </div>
    )
  }

  const meta = STATUS_META[product.status]
  const isMerch = product.kind === "merch"
  const cover = product.images?.[0]

  const content = (
    <div className="space-y-6">
      <Link
        href={backHref}
        className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to shop
      </Link>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">{product.title}</h1>
            <Badge variant={meta.variant}>{meta.label}</Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">Product overview and order management.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/organizer/shop/${product.id}/orders`} className="inline-flex items-center gap-1">
              <Receipt className="h-3.5 w-3.5" />
              Orders
            </Link>
          </Button>
          {product.status === "published" && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/shop/${product.id}`} target="_blank" className="inline-flex items-center gap-1">
                View public <ExternalLink className="h-3.5 w-3.5" />
              </Link>
            </Button>
          )}
          <Button asChild size="sm">
            <Link href={editHref} className="inline-flex items-center gap-1">
              <Edit3 className="h-3.5 w-3.5" />
              Edit product
            </Link>
          </Button>
        </div>
      </header>

      {/* Review-status banners — same context the Edit page shows, useful
          here too since this is where an organizer lands first. */}
      {product.status === "pending_review" && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>This product is awaiting admin review. It won&apos;t appear in the public shop until it&apos;s approved.</span>
        </div>
      )}
      {product.status === "rejected" && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">An admin rejected this product.</p>
            {product.rejection_reason && <p className="mt-0.5">{product.rejection_reason}</p>}
            <p className="mt-0.5 text-destructive/80">Edit it to fix, then resubmit for review.</p>
          </div>
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Order-management summary */}
      {stats && (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Wallet className="h-3.5 w-3.5" /> Revenue
            </div>
            <div className="mt-1 text-lg font-semibold text-foreground">
              {product.currency} {stats.revenue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <Link href={`/organizer/shop/${product.id}/orders`} className="rounded-xl border border-border bg-card p-3 transition-colors hover:bg-muted/50">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Receipt className="h-3.5 w-3.5" /> Orders
            </div>
            <div className="mt-1 text-lg font-semibold text-foreground">{stats.orderCount}</div>
          </Link>
          <div className="rounded-xl border border-border bg-card p-3">
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Package className="h-3.5 w-3.5" /> Needs fulfillment
            </div>
            <div className="mt-1 text-lg font-semibold text-foreground">{stats.pendingFulfillment}</div>
          </div>
        </div>
      )}

      {/* Read-only product summary — details live on the Edit page now;
          this is just enough context to recognize the listing at a glance. */}
      <div className={`${CARD} p-5`}>
        <div className="flex gap-4">
          <div className="h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
            {cover ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={cover} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <Package className="h-6 w-6" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              {product.category && <Badge variant="outline">{product.category}</Badge>}
              <Badge variant="outline" className="capitalize">{product.fulfillment}</Badge>
              {isMerch && <Badge variant="outline">Merch</Badge>}
            </div>
            <div className="text-lg font-semibold text-foreground">
              {isMerch && "From "}{formatMoney(product.price, product.currency)}
            </div>
            {!isMerch && (
              <div className="text-sm text-muted-foreground">Stock: {product.stock_quantity}</div>
            )}
            {product.pickup_location && (
              <div className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="h-3 w-3" /> {product.pickup_location}
              </div>
            )}
          </div>
        </div>

        {product.description && (
          <ExpandableText text={product.description} className="mt-4" />
        )}

        {/* Merch: read-only per-variant breakdown — mirrors the admin review
            page's variant list treatment. */}
        {isMerch && variants.length > 0 && (
          <div className="mt-4 border-t border-border pt-4">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Variants ({variants.length})
            </h2>
            <div className="mt-2 divide-y divide-border">
              {variants.map((v) => {
                const label = [v.size, v.color].filter(Boolean).join(" / ") || "Default"
                return (
                  <div key={v.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                    <span className="font-medium text-foreground">{label}</span>
                    <span className="flex items-center gap-4 text-muted-foreground">
                      <span>{formatMoney(v.price, product.currency)}</span>
                      <span>Stock: {v.stock_quantity}</span>
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  )

  // Opened from an event's Shop tab — same EventManageSidebar shell as the
  // rest of that event's management pages (see organizer/shop/[id]/edit for
  // the identical pattern and the organizer-shell.tsx check it relies on).
  if (fromEvent) {
    return (
      <div className="flex">
        <EventManageSidebar
          mode="manage"
          eventId={fromEvent}
          activeTab="merch"
          onTabChange={(tab) => router.push(`/organizer/events/${fromEvent}?tab=${tab}`)}
        />
        <div className="min-w-0 flex-1 p-4 sm:p-6">{content}</div>
      </div>
    )
  }

  return content
}
