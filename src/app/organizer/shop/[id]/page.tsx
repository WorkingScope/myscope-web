"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter, useSearchParams } from "next/navigation"
import toast from "react-hot-toast"
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader,
  Loader2,
  Package,
  Receipt,
  Trash2,
  Wallet,
} from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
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
import { ProductForm, type ProductFormValues, type VariantFormValues } from "@/components/organizer/product-form"
import { EventManageSidebar } from "@/components/organizer/event-manage-sidebar"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Shared card surface — shadow-based elevation, matching Overview and Event
// Manage, rather than the older border+backdrop-blur treatment.
const CARD = "rounded-2xl bg-card shadow-sm dark:ring-1 dark:ring-white/10"

type ProductStatus = "draft" | "pending_review" | "published" | "sold_out" | "rejected" | "archived"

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
  is_age_restricted: boolean
  status: ProductStatus
  approved_at: string | null
  rejection_reason: string | null
}

interface Variant {
  id: string
  size: string | null
  color: string | null
  price: number | string
  stock_quantity: number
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

// Suspense wrapper — useSearchParams() (for ?fromEvent=) bails Next prerender otherwise.
export default function EditProductPage() {
  return (
    <React.Suspense fallback={null}>
      <EditProductPageInner />
    </React.Suspense>
  )
}

function EditProductPageInner() {
  const router = useRouter()
  const params = useParams()
  const searchParams = useSearchParams()
  // Set when this page was opened from an event's Shop tab (see
  // organizer/events/[id]/page.tsx's MerchTab) — this edit page is shared
  // between standalone shop products and event-linked ones, so it needs to
  // know which context it's in to show the right sidebar and "back" link.
  const fromEvent = searchParams.get("fromEvent")
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params!.id[0] : ""
  const { user, loading: authLoading } = useOrganizerGuard(`/organizer/shop/${id}`)
  const [product, setProduct]     = React.useState<Product | null>(null)
  const [variants, setVariants]   = React.useState<Variant[]>([])
  const [loading, setLoading]     = React.useState(true)
  const [error, setError]         = React.useState("")
  const [submitting, setSubmitting] = React.useState(false)
  const [acting, setActing]       = React.useState(false)
  const [savedAt, setSavedAt]     = React.useState<number | null>(null)
  const [showDeleteModal, setShowDeleteModal] = React.useState(false)
  const [deleting, setDeleting]   = React.useState(false)
  const [stats, setStats] = React.useState<{ revenue: number; orderCount: number; pendingFulfillment: number } | null>(null)

  // Order-management summary for this one product — same data the
  // dedicated Orders page shows, surfaced here too so the organizer sees
  // "is this selling / does it need fulfilling" without leaving the edit
  // page. Confirmed-only, matching the orders list's default filter.
  const fetchStats = React.useCallback(async () => {
    if (!id) return
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/orders?product_id=${id}`, { credentials: "include" })
      const data = await res.json()
      if (!data?.success) return
      const orders = (data.data?.orders ?? []) as Array<{ status: string; fulfillment_status: string; total_amount: number | string }>
      const confirmed = orders.filter((o) => o.status === "Confirmed")
      setStats({
        revenue: confirmed.reduce((s, o) => s + (Number(o.total_amount) || 0), 0),
        orderCount: confirmed.length,
        pendingFulfillment: confirmed.filter((o) => ["pending", "preparing"].includes(o.fulfillment_status)).length,
      })
    } catch { /* stats are a nice-to-have, never block the edit form */ }
  }, [id])

  React.useEffect(() => { fetchStats() }, [fetchStats])

  const fetchProduct = React.useCallback(async () => {
    if (!id) return
    try {
      setLoading(true)
      setError("")
      const res = await fetch(`${API_URL}/api/organizer/shop/${id}`, { credentials: "include" })
      const data = await res.json()
      if (data?.success) {
        setProduct(data.data?.product)
        setVariants(data.data?.variants ?? [])
      } else {
        setError(data?.message || "Couldn't load product.")
      }
    } catch {
      setError("Network error.")
    } finally {
      setLoading(false)
    }
  }, [id])

  React.useEffect(() => {
    if (user && ["organizer", "superadmin"].includes(user.role || "")) {
      fetchProduct()
    }
  }, [user, fetchProduct])

  // Variants have their own CRUD endpoints (not part of the product PATCH) —
  // diff the form's variant rows against what was originally loaded: rows
  // with no `id` are new (POST), rows whose `id` is missing from the form
  // were removed (DELETE), everything else is a PATCH (cheap to always
  // re-send; variant edits are infrequent, not a hot path).
  const syncVariants = async (formVariants: VariantFormValues[]) => {
    const formIds = new Set(formVariants.filter((v) => v.id).map((v) => v.id))
    for (const existing of variants) {
      if (!formIds.has(existing.id)) {
        await fetch(`${API_URL}/api/organizer/shop/${id}/variants/${existing.id}`, {
          method: "DELETE",
          credentials: "include",
        })
      }
    }
    for (const v of formVariants) {
      const body = JSON.stringify({
        size: v.size || null,
        color: v.color || null,
        price: Number(v.price),
        stock_quantity: Number(v.stock_quantity),
      })
      if (v.id) {
        await fetch(`${API_URL}/api/organizer/shop/${id}/variants/${v.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body,
        })
      } else {
        await fetch(`${API_URL}/api/organizer/shop/${id}/variants`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "include",
          body,
        })
      }
    }
  }

  // Single combined flow: a draft or rejected item isn't live yet, so saving
  // it ALSO submits it for admin review in the same click — no separate
  // "Submit for review" button that (previously) fired without saving
  // pending field edits first. Anything already past its first review
  // (published/sold_out/pending_review) just saves — the server already
  // re-opens review automatically when a core field or variant changes
  // (see routes/organizerShop.js coreFieldsChanged / reReviewPatch).
  const handleSave = async (values: ProductFormValues) => {
    if (!product) return
    setSubmitting(true)
    setError("")
    try {
      const needsPickup =
        values.product_type === "shop_product" &&
        (values.fulfillment === "pickup" || values.fulfillment === "both")

      const payload: Record<string, unknown> = {
        title:               values.title,
        description:         values.description || null,
        category:             values.category || null,
        fulfillment:         values.fulfillment,
        pickup_location:     needsPickup ? (values.pickup_location || null) : null,
        pickup_location_url: needsPickup ? (values.pickup_location_url || null) : null,
        images:              values.images,
        is_age_restricted:   values.product_type === "event_product" ? values.is_age_restricted : false,
        ...(values.kind === "product"
          ? { price: Number(values.price), stock_quantity: Number(values.stock_quantity) }
          : {}),
      }

      if (values.kind === "merch") {
        await syncVariants(values.variants)
      }

      const res = await fetch(`${API_URL}/api/organizer/shop/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!data?.success) {
        setError(data?.message || "Couldn't save.")
        return
      }

      const needsSubmit = ["draft", "rejected"].includes(product.status)
      if (needsSubmit) {
        const submitRes = await fetch(`${API_URL}/api/organizer/shop/${id}/submit`, {
          method: "POST",
          credentials: "include",
        })
        const submitData = await submitRes.json()
        if (submitData?.success) {
          toast.success(submitData?.message || "Submitted for review.")
        } else {
          // Saved fine, but couldn't submit yet (e.g. still missing an
          // image) — surface why instead of silently staying a draft.
          toast.error(submitData?.message || "Saved, but couldn't submit for review.")
        }
      }

      setSavedAt(Date.now())
      await fetchProduct() // refresh product + variants (rollup, new ids, status)
    } catch {
      setError("Network error.")
    } finally {
      setSubmitting(false)
    }
  }

  const runAction = async (action: "submit" | "publish" | "unpublish" | "mark-sold-out" | "restore") => {
    setActing(true)
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/${id}/${action}`, {
        method: "POST",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        setProduct(data.data?.product)
        if (data?.message) toast.success(data.message)
      } else {
        toast.error(data?.message || "Action failed.")
      }
    } catch {
      toast.error("Network error.")
    } finally {
      setActing(false)
    }
  }

  const handleArchive = async () => {
    if (!product) return
    if (!confirm(`Archive "${product.title}"?`)) return
    setActing(true)
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/${id}`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        setProduct(data.data?.product)
      } else {
        toast.error(data?.message || "Couldn't archive.")
      }
    } finally {
      setActing(false)
    }
  }

  const handlePermanentDelete = async () => {
    setDeleting(true)
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/${id}/permanent`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        toast.success("Product permanently deleted.")
        router.push("/organizer/shop")
      } else {
        toast.error(data?.message || "Couldn't delete.")
        setShowDeleteModal(false)
      }
    } catch {
      toast.error("Network error.")
    } finally {
      setDeleting(false)
    }
  }

  if (authLoading || loading) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const backHref = fromEvent ? `/organizer/events/${fromEvent}?tab=merch` : "/organizer/shop"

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

  const initial: Partial<ProductFormValues> = {
    product_type:        product.product_type,
    event_id:            product.event_id,
    kind:                product.kind,
    variants:            variants.map((v) => ({
      id: v.id,
      size: v.size ?? "",
      color: v.color ?? "",
      price: String(v.price ?? ""),
      stock_quantity: String(v.stock_quantity ?? 0),
    })),
    title:               product.title,
    description:         product.description ?? "",
    category:            product.category ?? "",
    price:               String(product.price ?? ""),
    stock_quantity:      String(product.stock_quantity ?? 0),
    fulfillment:         product.fulfillment,
    pickup_location:     product.pickup_location ?? "",
    pickup_location_url: product.pickup_location_url ?? "",
    images:              Array.isArray(product.images) ? product.images : [],
    is_age_restricted:   !!product.is_age_restricted,
  }

  const meta = STATUS_META[product.status]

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
          <p className="mt-1 text-sm text-muted-foreground">Edit product details and manage status.</p>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href={`/organizer/shop/${product.id}/orders`} className="inline-flex items-center gap-1">
              <Receipt className="h-3.5 w-3.5" />
              Orders
            </Link>
          </Button>
        </div>
      </header>

      {/* Order-management summary — same figures the dedicated Orders page
          shows for this product, surfaced here so "is this selling / does
          it need fulfilling" doesn't require leaving the edit page.
          Confirmed-only, matching that page's default filter. */}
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

      {/* Review-status banners */}
      {product.status === "pending_review" && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-400">
          <Clock className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            This product is awaiting admin review. It won&apos;t appear in the public shop until it&apos;s approved.
            Editing it here keeps it in the review queue.
          </span>
        </div>
      )}
      {product.status === "rejected" && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-medium">An admin rejected this product.</p>
            {product.rejection_reason && <p className="mt-0.5">{product.rejection_reason}</p>}
            <p className="mt-0.5 text-destructive/80">Make your changes and resubmit for review.</p>
          </div>
        </div>
      )}

      <ProductForm
        // Remount after every save (not just on status change) so a newly-
        // created variant's real id (assigned server-side) is reflected in
        // the form — otherwise re-editing it in the same session would
        // still look "new" (no id) and re-POST a duplicate instead of
        // PATCHing.
        key={product.id + product.status + (savedAt ?? 0)}
        initial={initial}
        lockType
        lockKind
        submitLabel={
          product.status === "draft" && product.approved_at
            ? "Save changes"
            : ["draft", "rejected"].includes(product.status)
            ? "Save & submit for review"
            : "Save changes"
        }
        onSubmit={handleSave}
        submitting={submitting}
        error={error}
        savedAt={savedAt}
        actions={
          <>
            {/* Draft: relist instantly if already approved (no re-review
                needed — nothing material changed since it last passed).
                Not-yet-approved draft/rejected items submit via the single
                Save button above instead of a separate action. */}
            {product.status === "draft" && product.approved_at && (
              <Button size="sm" type="button" disabled={acting} onClick={() => runAction("publish")}>
                <Eye className="mr-1 h-4 w-4" />
                Relist
              </Button>
            )}
            {product.status === "published" && (
              <>
                <Button size="sm" type="button" variant="outline" disabled={acting} onClick={() => runAction("mark-sold-out")}>
                  <Package className="mr-1 h-4 w-4" />
                  Mark sold out
                </Button>
                <Button size="sm" type="button" variant="outline" disabled={acting} onClick={() => runAction("unpublish")}>
                  <EyeOff className="mr-1 h-4 w-4" />
                  Unpublish
                </Button>
              </>
            )}
            {product.status === "sold_out" && (
              <Button size="sm" type="button" variant="outline" disabled={acting} onClick={() => runAction("unpublish")}>
                <EyeOff className="mr-1 h-4 w-4" />
                Move to draft
              </Button>
            )}
            {product.status === "archived" ? (
              <>
                <Button size="sm" type="button" disabled={acting} onClick={() => runAction("restore")}>
                  <CheckCircle2 className="mr-1 h-4 w-4" />
                  Restore
                </Button>
                <Button
                  size="sm"
                  type="button"
                  variant="ghost"
                  disabled={acting}
                  onClick={() => setShowDeleteModal(true)}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="mr-1 h-4 w-4" />
                  Delete permanently
                </Button>
              </>
            ) : (
              <Button size="sm" type="button" variant="ghost" disabled={acting} onClick={handleArchive}>
                <Archive className="mr-1 h-4 w-4" />
                Archive
              </Button>
            )}
          </>
        }
      />

      <AlertDialog open={showDeleteModal} onOpenChange={(open) => { if (!open && !deleting) setShowDeleteModal(false) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete permanently?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-semibold text-foreground">&ldquo;{product.title}&rdquo;</span> will be
              removed for good - this can&apos;t be undone. Products with past orders can&apos;t be deleted;
              archive them instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting} onClick={() => setShowDeleteModal(false)}>Cancel</AlertDialogCancel>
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

  // Opened from an event's Shop tab — show the same EventManageSidebar shell
  // as the rest of that event's management pages instead of the generic
  // top-level organizer Workspace sidebar (two sidebars would otherwise
  // render side by side; see organizer-shell.tsx's isEventManagePage check).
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
