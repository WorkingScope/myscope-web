"use client"

import * as React from "react"
import Link from "next/link"
import toast from "react-hot-toast"
import {
  AlertCircle,
  Archive,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  ImageIcon,
  Loader,
  Loader2,
  Package,
  Plus,
  Receipt,
  Send,
  ShoppingBag,
  Tag,
  Trash2,
} from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Shared card surface — shadow-based elevation, matching Overview and Event
// Manage, rather than the older border+backdrop-blur treatment.
const CARD = "rounded-2xl bg-card shadow-sm dark:ring-1 dark:ring-white/10"

type ProductStatus = "draft" | "pending_review" | "published" | "sold_out" | "rejected" | "archived"
type ProductType   = "event_product" | "shop_product"

interface ProductRow {
  id: string
  organizer_id: string
  product_type: ProductType
  // 'product' — single SKU. 'merch' — sold as variants; price/stock_quantity
  // here are a rollup (MIN/SUM), not the real per-variant figures.
  kind: "product" | "merch"
  event_id: string | null
  title: string
  description: string | null
  price: number | string
  currency: string
  stock_quantity: number
  fulfillment: "shipping" | "pickup" | "both"
  images: string[]
  category: string | null
  status: ProductStatus
  approved_at: string | null
  rejection_reason: string | null
  created_at: string
  updated_at: string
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

const STATUS_FILTERS: Array<{ value: "all" | ProductStatus; label: string }> = [
  { value: "all",            label: "All" },
  { value: "draft",          label: "Drafts" },
  { value: "pending_review", label: "In review" },
  { value: "published",      label: "Live" },
  { value: "sold_out",       label: "Sold out" },
  { value: "rejected",       label: "Rejected" },
  { value: "archived",       label: "Archived" },
]

function formatMoney(amount: number | string, currency = "LKR") {
  const n = typeof amount === "number" ? amount : Number(amount)
  if (!Number.isFinite(n)) return `${currency} -`
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function OrganizerShopPage() {
  const { user, loading: authLoading } = useOrganizerGuard("/organizer/shop")
  const [products, setProducts] = React.useState<ProductRow[]>([])
  const [loading, setLoading]   = React.useState(true)
  const [error, setError]       = React.useState("")
  const [search, setSearch]     = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<"all" | ProductStatus>("all")
  const [actingId, setActingId] = React.useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<ProductRow | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  const fetchProducts = React.useCallback(async () => {
    try {
      setLoading(true)
      setError("")
      // Standalone-shop list only — event-linked merch now lives exclusively
      // under its event's own Merch tab (/organizer/events/[id]?tab=merch).
      const res = await fetch(`${API_URL}/api/organizer/shop?productType=shop_product`, { credentials: "include" })
      const data = await res.json()
      if (data?.success) {
        setProducts(data.data?.products ?? [])
      } else {
        setError(data?.message || "Failed to load products.")
      }
    } catch {
      setError("Network error loading products.")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (user && ["organizer", "superadmin"].includes(user.role || "")) {
      fetchProducts()
    }
  }, [user, fetchProducts])

  const runAction = async (
    id: string,
    action: "submit" | "publish" | "unpublish" | "mark-sold-out" | "restore",
  ) => {
    setActingId(id)
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/${id}/${action}`, {
        method: "POST",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        if (data?.message) toast.success(data.message)
        await fetchProducts()
      } else {
        toast.error(data?.message || "Action failed.")
      }
    } catch {
      toast.error("Network error.")
    } finally {
      setActingId(null)
    }
  }

  const handleArchive = async (p: ProductRow) => {
    if (!confirm(`Archive "${p.title}"? It will be hidden from the public shop. You can restore it later.`)) return
    setActingId(p.id)
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/${p.id}`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        await fetchProducts()
      } else {
        toast.error(data?.message || "Couldn't archive.")
      }
    } finally {
      setActingId(null)
    }
  }

  const handlePermanentDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/${deleteTarget.id}/permanent`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        toast.success("Product permanently deleted.")
        setDeleteTarget(null)
        await fetchProducts()
      } else {
        toast.error(data?.message || "Couldn't delete.")
      }
    } catch {
      toast.error("Network error.")
    } finally {
      setDeleting(false)
    }
  }

  const filtered = React.useMemo(() => {
    return products.filter((p) => {
      if (statusFilter !== "all" && p.status !== statusFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        return (
          p.title?.toLowerCase().includes(q) ||
          p.category?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [products, statusFilter, search])

  const counts = React.useMemo(() => {
    return products.reduce(
      (acc, p) => {
        acc.all += 1
        acc[p.status] += 1
        return acc
      },
      { all: 0, draft: 0, pending_review: 0, published: 0, sold_out: 0, rejected: 0, archived: 0 } as Record<"all" | ProductStatus, number>,
    )
  }, [products])

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Shop</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your organizer-wide storefront. New listings are reviewed by an admin before they go live. Selling
            for a specific event? Manage it from that event&apos;s Shop tab instead.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant="outline">
            <Link href="/organizer/shop/orders" className="inline-flex items-center gap-2">
              <Receipt className="h-4 w-4" />
              Orders
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/organizer/shop/promo-codes" className="inline-flex items-center gap-2">
              <Tag className="h-4 w-4" />
              Promo codes
            </Link>
          </Button>
          <Button asChild>
            <Link href="/organizer/shop/new" className="inline-flex items-center gap-2">
              <Plus className="h-4 w-4" />
              New product
            </Link>
          </Button>
        </div>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      {/* One clean bar: search, then status tabs after a divider (wraps on
          mobile instead of stacking into separate rows) — same pattern as
          the organizer Events toolbar. Plain text tabs, not colored pills. */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-card p-3 shadow-sm">
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search products or category..."
          className="h-9 max-w-xs"
        />
        <div className="flex flex-wrap items-center gap-4 border-l border-border pl-3">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              onClick={() => setStatusFilter(f.value)}
              className={cn(
                "text-sm font-medium transition-colors",
                statusFilter === f.value ? "text-primary" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f.label} <span className="tabular-nums">({counts[f.value]})</span>
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState hasAny={products.length > 0} />
      ) : (
        <div className={cn("overflow-hidden", CARD)}>
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Price</th>
                <th className="px-4 py-3">Stock</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((p) => {
                const cover = Array.isArray(p.images) && p.images[0]
                const meta = STATUS_META[p.status]
                const acting = actingId === p.id
                return (
                  <tr key={p.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <Link
                        href={`/organizer/shop/${p.id}`}
                        className="flex items-center gap-3 group"
                      >
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
                          {cover ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={cover} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <ImageIcon className="h-full w-full p-3 text-muted-foreground" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <div className="truncate font-medium text-foreground group-hover:text-primary">
                              {p.title}
                            </div>
                            {p.kind === "merch" && (
                              <Badge variant="outline" className="shrink-0">Merch</Badge>
                            )}
                          </div>
                          {p.category && (
                            <div className="text-xs text-muted-foreground">{p.category}</div>
                          )}
                        </div>
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-foreground">
                      {p.kind === "merch" && "From "}
                      {formatMoney(p.price, p.currency)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {p.stock_quantity}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={meta.variant}>{meta.label}</Badge>
                      {p.status === "rejected" && p.rejection_reason && (
                        <p className="mt-1 max-w-[220px] text-xs text-destructive" title={p.rejection_reason}>
                          {p.rejection_reason}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        {/* Draft: an already-approved product relists instantly;
                            a never-approved one must go through admin review. */}
                        {p.status === "draft" && (
                          p.approved_at ? (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={acting}
                              onClick={() => runAction(p.id, "publish")}
                            >
                              <Eye className="mr-1 h-3.5 w-3.5" />
                              Relist
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              disabled={acting}
                              onClick={() => runAction(p.id, "submit")}
                            >
                              <Send className="mr-1 h-3.5 w-3.5" />
                              Submit for review
                            </Button>
                          )
                        )}
                        {p.status === "pending_review" && (
                          <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                            <Clock className="h-3.5 w-3.5" />
                            Awaiting admin review
                          </span>
                        )}
                        {p.status === "rejected" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={acting}
                            onClick={() => runAction(p.id, "submit")}
                          >
                            <Send className="mr-1 h-3.5 w-3.5" />
                            Resubmit
                          </Button>
                        )}
                        {p.status === "published" && (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={acting}
                              onClick={() => runAction(p.id, "mark-sold-out")}
                            >
                              <Package className="mr-1 h-3.5 w-3.5" />
                              Sold out
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={acting}
                              onClick={() => runAction(p.id, "unpublish")}
                            >
                              <EyeOff className="mr-1 h-3.5 w-3.5" />
                              Unpublish
                            </Button>
                          </>
                        )}
                        {p.status === "sold_out" && (
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={acting}
                            onClick={() => runAction(p.id, "unpublish")}
                          >
                            <EyeOff className="mr-1 h-3.5 w-3.5" />
                            Move to draft
                          </Button>
                        )}
                        {p.status === "archived" ? (
                          <>
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={acting}
                              onClick={() => runAction(p.id, "restore")}
                            >
                              <CheckCircle2 className="mr-1 h-3.5 w-3.5" />
                              Restore
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={acting}
                              onClick={() => setDeleteTarget(p)}
                              title="Delete permanently"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={acting}
                            onClick={() => handleArchive(p)}
                          >
                            <Archive className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && (
                <>
                  <span className="font-semibold text-foreground">&ldquo;{deleteTarget.title}&rdquo;</span> will be
                  removed for good - this can&apos;t be undone. Products with past orders can&apos;t be deleted;
                  archive them instead.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => { e.preventDefault(); handlePermanentDelete() }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Delete permanently
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function EmptyState({ hasAny }: { hasAny: boolean }) {
  return (
    <div className="rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
      <ShoppingBag className="mx-auto h-10 w-10 text-muted-foreground" />
      <h2 className="mt-3 text-lg font-semibold text-foreground">
        {hasAny ? "Nothing matches that filter" : "No products yet"}
      </h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        {hasAny
          ? "Try a different status or clear the search."
          : "Create your first listing. Items for a specific event attach there instead; shop products live in your storefront."}
      </p>
      {!hasAny && (
        <Button asChild className="mt-4">
          <Link href="/organizer/shop/new" className="inline-flex items-center gap-2">
            <Plus className="h-4 w-4" />
            Add your first product
          </Link>
        </Button>
      )}
    </div>
  )
}
