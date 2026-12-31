"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Clock,
  Edit3,
  Loader,
  MapPin,
  Package,
  Receipt,
  Truck,
  User,
  Wallet,
} from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { ExpandableText } from "@/components/ui/expandable-text"
import { EventManageSidebar } from "@/components/organizer/event-manage-sidebar"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Shared card surface — shadow-based elevation, matching Overview and Event
// Manage, rather than the older border+backdrop-blur treatment.
const CARD = "rounded-2xl bg-card shadow-sm dark:ring-1 dark:ring-white/10"

type ProductStatus = "draft" | "pending_review" | "published" | "sold_out" | "rejected" | "archived"
type OrderStatus = "Pending" | "Confirmed" | "Cancelled" | "Refunded"
type FulfillmentStatus = "pending" | "preparing" | "shipped" | "delivered" | "picked_up" | "returned"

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

interface Order {
  id: string
  order_reference: string
  status: OrderStatus
  fulfillment_status: FulfillmentStatus
  fulfillment_type: "shipping" | "pickup"
  total_amount: number | string
  currency: string
  buyer_email: string | null
  shipping_address: { name?: string } | null
  created_at: string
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

const ORDER_STATUS_META: Record<OrderStatus, { label: string; variant: "default" | "warning" | "success" | "destructive" | "outline" }> = {
  Pending:   { label: "Awaiting payment", variant: "warning" },
  Confirmed: { label: "Paid",             variant: "success" },
  Cancelled: { label: "Cancelled",        variant: "outline" },
  Refunded:  { label: "Refunded",         variant: "destructive" },
}

const FULFILLMENT_META: Record<FulfillmentStatus, { label: string; variant: "default" | "warning" | "success" | "destructive" | "outline" }> = {
  pending:    { label: "New",             variant: "warning" },
  preparing:  { label: "Preparing",       variant: "warning" },
  shipped:    { label: "Shipped",         variant: "success" },
  delivered:  { label: "Delivered",       variant: "success" },
  picked_up:  { label: "Picked up",       variant: "success" },
  returned:   { label: "Returned",        variant: "destructive" },
}

// "Open"/"Awaiting payment" deliberately not offered — this is a product's
// order-management view, not the operational triage queue (that's
// organizer/shop/orders). Paid-only by default, All and Cancelled one click away.
type Filter = "all" | OrderStatus
const FILTERS: Array<{ value: Filter; label: string }> = [
  { value: "all",       label: "All" },
  { value: "Confirmed", label: "Paid" },
  { value: "Cancelled", label: "Cancelled" },
]

function formatMoney(amount: number | string, currency = "LKR") {
  const n = typeof amount === "number" ? amount : Number(amount)
  if (!Number.isFinite(n)) return `${currency} -`
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function formatDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })
  } catch {
    return iso
  }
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

  const [orders, setOrders] = React.useState<Order[]>([])
  const [ordersLoading, setOrdersLoading] = React.useState(true)
  const [orderFilter, setOrderFilter] = React.useState<Filter>("Confirmed")
  const [orderSearch, setOrderSearch] = React.useState("")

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

  // Order-management section — embedded directly here rather than behind a
  // separate "Orders" button, same data this product's orders drill-down
  // used to show on its own route.
  React.useEffect(() => {
    if (!id || !user) return
    let cancelled = false
    ;(async () => {
      try {
        setOrdersLoading(true)
        const res = await fetch(`${API_URL}/api/organizer/shop/orders?product_id=${id}`, { credentials: "include" })
        const data = await res.json()
        if (cancelled) return
        if (data?.success) setOrders(data.data?.orders ?? [])
      } catch { /* non-fatal, product details above still render */ }
      finally { if (!cancelled) setOrdersLoading(false) }
    })()
    return () => { cancelled = true }
  }, [id, user])

  const filteredOrders = React.useMemo(() => {
    let result = orders
    if (orderFilter !== "all") result = result.filter((o) => o.status === orderFilter)
    if (orderSearch.trim()) {
      const q = orderSearch.trim().toLowerCase()
      result = result.filter((o) =>
        o.order_reference.toLowerCase().includes(q) ||
        o.buyer_email?.toLowerCase().includes(q) ||
        o.shipping_address?.name?.toLowerCase().includes(q),
      )
    }
    return result
  }, [orders, orderFilter, orderSearch])

  const orderCounts = React.useMemo(() => ({
    all: orders.length,
    Pending: orders.filter((o) => o.status === "Pending").length,
    Confirmed: orders.filter((o) => o.status === "Confirmed").length,
    Cancelled: orders.filter((o) => o.status === "Cancelled").length,
    Refunded: orders.filter((o) => o.status === "Refunded").length,
  } satisfies Record<Filter, number>), [orders])

  const confirmedOrders = React.useMemo(() => orders.filter((o) => o.status === "Confirmed"), [orders])
  const revenue = React.useMemo(
    () => confirmedOrders.reduce((sum, o) => sum + (Number(o.total_amount) || 0), 0),
    [confirmedOrders],
  )
  const pendingFulfillment = React.useMemo(
    () => confirmedOrders.filter((o) => ["pending", "preparing"].includes(o.fulfillment_status)).length,
    [confirmedOrders],
  )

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
        <Button asChild size="sm">
          <Link href={editHref} className="inline-flex items-center gap-1">
            <Edit3 className="h-3.5 w-3.5" />
            Edit product
          </Link>
        </Button>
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

      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Wallet className="h-3.5 w-3.5" /> Revenue
          </div>
          <div className="mt-1 text-lg font-semibold text-foreground">{formatMoney(revenue, product.currency)}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Receipt className="h-3.5 w-3.5" /> Orders
          </div>
          <div className="mt-1 text-lg font-semibold text-foreground">{confirmedOrders.length}</div>
        </div>
        <div className="rounded-xl border border-border bg-card p-3">
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Package className="h-3.5 w-3.5" /> Needs fulfillment
          </div>
          <div className="mt-1 text-lg font-semibold text-foreground">{pendingFulfillment}</div>
        </div>
      </div>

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

      {/* Order management — embedded here rather than behind a separate
          "Orders" button/page. Click an order to open its full detail view
          (organizer/shop/orders/[id]) and update fulfillment status there. */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">Orders</h2>

        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-sm">
          <Input
            value={orderSearch}
            onChange={(e) => setOrderSearch(e.target.value)}
            placeholder="Search by order, buyer name or email..."
            className="h-9 max-w-xs"
          />
          <div className="flex flex-wrap items-center gap-4 border-l border-border pl-3">
            {FILTERS.map((f) => (
              <button
                key={f.value}
                type="button"
                onClick={() => setOrderFilter(f.value)}
                className={cn(
                  "text-sm font-medium transition-colors",
                  orderFilter === f.value ? "text-primary" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {f.label} <span className="tabular-nums">({orderCounts[f.value]})</span>
              </button>
            ))}
          </div>
        </div>

        {ordersLoading ? (
          <div className="flex min-h-[20vh] items-center justify-center">
            <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
            <Receipt className="mx-auto h-10 w-10 text-muted-foreground" />
            <h3 className="mt-3 text-sm font-semibold text-foreground">
              {orders.length === 0 ? "No orders yet" : "Nothing matches that filter"}
            </h3>
          </div>
        ) : (
          <div className="space-y-2">
            {filteredOrders.map((o) => (
              <Link
                key={o.id}
                href={`/organizer/shop/orders/${o.id}`}
                className={cn("group flex flex-wrap items-center gap-4 p-4 transition-colors hover:ring-primary/40", CARD)}
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                  {o.fulfillment_type === "shipping" ? <Truck className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-foreground group-hover:text-primary">
                      {o.order_reference}
                    </span>
                    <Badge variant={ORDER_STATUS_META[o.status].variant}>{ORDER_STATUS_META[o.status].label}</Badge>
                    {o.status === "Confirmed" && (
                      <Badge variant={FULFILLMENT_META[o.fulfillment_status].variant}>
                        {FULFILLMENT_META[o.fulfillment_status].label}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    <span>{formatDate(o.created_at)}</span>
                    {o.shipping_address?.name && (
                      <>
                        <span>·</span>
                        <User className="h-3 w-3" />
                        <span>{o.shipping_address.name}</span>
                      </>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-sm font-semibold text-foreground">
                    {formatMoney(o.total_amount, o.currency)}
                  </div>
                  <ArrowRight className="h-4 w-4 text-muted-foreground transition-transform group-hover:translate-x-1" />
                </div>
              </Link>
            ))}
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
