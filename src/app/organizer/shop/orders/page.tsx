"use client"

import * as React from "react"
import Link from "next/link"
import {
  ArrowLeft,
  ArrowRight,
  BarChart2,
  Calendar,
  Loader,
  Package,
  QrCode,
  Receipt,
  Truck,
  User,
} from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Shared card surface — shadow-based elevation, matching Overview and Event
// Manage, rather than the older border+backdrop-blur treatment.
const CARD = "rounded-2xl bg-card shadow-sm dark:ring-1 dark:ring-white/10"

type OrderStatus = "Pending" | "Confirmed" | "Cancelled" | "Refunded"
type FulfillmentStatus = "pending" | "preparing" | "shipped" | "delivered" | "picked_up" | "returned"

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

const FULFILLMENT_META: Record<FulfillmentStatus, { label: string; variant: "default" | "warning" | "success" | "destructive" | "outline" }> = {
  pending:    { label: "New",       variant: "warning" },
  preparing:  { label: "Preparing", variant: "warning" },
  shipped:    { label: "Shipped",   variant: "success" },
  delivered:  { label: "Delivered", variant: "success" },
  picked_up:  { label: "Picked up", variant: "success" },
  returned:   { label: "Returned",  variant: "destructive" },
}

// Fulfillment filter only meaningful for Paid orders — this is the real
// day-to-day triage question ("what needs shipping/handing over today").
type FulfillmentFilter = "all" | FulfillmentStatus

const FULFILLMENT_FILTERS: Array<{ value: FulfillmentFilter; label: string }> = [
  { value: "all",       label: "All" },
  { value: "pending",   label: "New" },
  { value: "preparing", label: "Preparing" },
  { value: "shipped",   label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "picked_up", label: "Picked up" },
  { value: "returned",  label: "Returned" },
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

// The real operational queue — every order across every product, filterable
// by payment status and (for paid orders) fulfillment status, so "what needs
// shipping today" is one click instead of checking each product one by one.
export default function OrganizerOrdersPage() {
  const { user, loading: authLoading } = useOrganizerGuard("/organizer/shop/orders")
  const [orders, setOrders] = React.useState<Order[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [search, setSearch] = React.useState("")
  const [fulfillmentFilter, setFulfillmentFilter] = React.useState<FulfillmentFilter>("all")

  // Only Confirmed (payment done) orders are real orders to manage —
  // unpaid/cancelled/refunded carts never show up here, not even behind a
  // filter toggle.
  const fetchOrders = React.useCallback(async () => {
    try {
      setLoading(true)
      setError("")
      const res = await fetch(`${API_URL}/api/organizer/shop/orders?status=Confirmed`, { credentials: "include" })
      const data = await res.json()
      if (data?.success) {
        setOrders(data.data?.orders ?? [])
      } else {
        setError(data?.message || "Couldn't load orders.")
      }
    } catch {
      setError("Network error.")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (user && ["organizer", "superadmin"].includes(user.role || "")) {
      fetchOrders()
    }
  }, [user, fetchOrders])

  const filtered = React.useMemo(() => {
    let result = orders
    if (fulfillmentFilter !== "all") result = result.filter((o) => o.fulfillment_status === fulfillmentFilter)
    if (search.trim()) {
      const q = search.trim().toLowerCase()
      result = result.filter((o) =>
        o.order_reference.toLowerCase().includes(q) ||
        o.buyer_email?.toLowerCase().includes(q) ||
        o.shipping_address?.name?.toLowerCase().includes(q),
      )
    }
    return result
  }, [orders, fulfillmentFilter, search])

  const fulfillmentCounts = React.useMemo(() => {
    const c: Record<FulfillmentFilter, number> = {
      all: orders.length, pending: 0, preparing: 0, shipped: 0, delivered: 0, picked_up: 0, returned: 0,
    }
    for (const o of orders) c[o.fulfillment_status] += 1
    return c
  }, [orders])

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    )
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

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Orders</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Every order across your shop. Filter by fulfillment status to see what needs action.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/organizer/shop/orders/by-product" className="inline-flex items-center gap-2">
              <BarChart2 className="h-4 w-4" />
              By product
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/organizer/shop/orders/scan" className="inline-flex items-center gap-2">
              <QrCode className="h-4 w-4" />
              Scan pickup
            </Link>
          </Button>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* One clean bar: search, then fulfillment tabs — same pattern as
          the Shop and Events toolbars. Plain text tabs, not colored pills.
          Payment status isn't filterable here — this list is Confirmed
          (payment done) orders only. */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-sm">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by order, buyer name or email..."
          className="h-9 max-w-xs"
        />
        <div className="flex flex-wrap items-center gap-4 border-l border-border pl-3">
          {FULFILLMENT_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setFulfillmentFilter(f.value)}
              className={cn(
                "text-sm font-medium transition-colors",
                fulfillmentFilter === f.value ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="tabular-nums">({fulfillmentCounts[f.value]})</span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
          <Receipt className="mx-auto h-10 w-10 text-muted-foreground" />
          <h2 className="mt-3 text-lg font-semibold text-foreground">
            {orders.length === 0 ? "No orders yet" : "Nothing matches that filter"}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            {orders.length === 0
              ? "Confirmed orders will show up here once buyers complete payment."
              : "Try a different status or clear the search."}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filtered.map((o) => (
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
                  <Badge variant={FULFILLMENT_META[o.fulfillment_status].variant}>
                    {FULFILLMENT_META[o.fulfillment_status].label}
                  </Badge>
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
  )
}
