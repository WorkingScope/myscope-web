"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import toast from "react-hot-toast"
import {
  AlertCircle,
  ArrowLeft,
  Loader,
  Percent,
  Plus,
  Tag,
  Trash2,
  X,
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
import { EventManageSidebar } from "@/components/organizer/event-manage-sidebar"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Shared card surface — shadow-based elevation, matching Overview and Event
// Manage, rather than the older border+backdrop-blur treatment.
const CARD = "rounded-2xl bg-card shadow-sm dark:ring-1 dark:ring-white/10"

type DiscountType = "percentage" | "fixed"

interface PromoCode {
  id: string
  code: string
  discount_type: DiscountType
  discount_value: number | string
  max_uses: number | null
  used_count: number
  min_total: number | string | null
  valid_from: string | null
  valid_until: string | null
  active: boolean
  product_id: string | null
  created_at: string
}

// Lightweight subset of the product list used by the picker. The endpoint
// returns more fields; we only need id + title to populate <option>s.
interface ProductOption {
  id: string
  title: string
  status: "draft" | "published" | "sold_out" | "archived"
}

interface FormValues {
  code: string
  discount_type: DiscountType
  discount_value: string
  max_uses: string
  min_total: string
  valid_from: string
  valid_until: string
  active: boolean
  // Empty string = storefront-wide; otherwise a specific product_id.
  product_id: string
}

const emptyForm: FormValues = {
  code: "",
  discount_type: "percentage",
  discount_value: "",
  max_uses: "",
  min_total: "",
  valid_from: "",
  valid_until: "",
  active: true,
  product_id: "",
}

function formatNumber(n: number | string | null | undefined) {
  if (n === null || n === undefined) return ""
  const v = typeof n === "number" ? n : Number(n)
  if (!Number.isFinite(v)) return ""
  return v.toLocaleString()
}

function localizeDateTimeInput(value: string | null): string {
  // Backend sends ISO strings; <input type="datetime-local"> wants YYYY-MM-DDTHH:mm.
  if (!value) return ""
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ""
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

// Suspense wrapper — useSearchParams() (for ?fromEvent=) bails Next prerender otherwise.
export default function ShopPromoCodesPage() {
  return (
    <React.Suspense fallback={null}>
      <ShopPromoCodesPageInner />
    </React.Suspense>
  )
}

function ShopPromoCodesPageInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  // Set when opened from an event's Shop tab — scopes the product picker and
  // the code list to just that event's items, and forces every code to name
  // a specific product (shop_promo_codes has no event_id column, so a
  // "storefront-wide" code created here would actually apply organizer-wide,
  // not just to this event — silently wrong. Simplest honest fix: don't
  // offer that option in this context at all).
  const fromEvent = searchParams.get("fromEvent")
  const { user, loading: authLoading } = useOrganizerGuard("/organizer/shop/promo-codes")
  const [codes, setCodes] = React.useState<PromoCode[]>([])
  const [loading, setLoading] = React.useState(true)
  const [error, setError] = React.useState("")
  const [editing, setEditing] = React.useState<PromoCode | null>(null)
  const [showForm, setShowForm] = React.useState(false)
  const [form, setForm] = React.useState<FormValues>(emptyForm)
  const [submitting, setSubmitting] = React.useState(false)
  const [submitError, setSubmitError] = React.useState("")
  // Products available to scope a promo to. Loaded once on first auth so the
  // picker is ready when the organizer opens the form.
  const [products, setProducts] = React.useState<ProductOption[]>([])
  const [deleteTarget, setDeleteTarget] = React.useState<PromoCode | null>(null)
  const [deleting, setDeleting] = React.useState(false)

  const fetchCodes = React.useCallback(async () => {
    try {
      setLoading(true)
      setError("")
      const res = await fetch(`${API_URL}/api/organizer/shop/promo-codes`, { credentials: "include" })
      const data = await res.json()
      if (data?.success) {
        setCodes(data.data?.promo_codes ?? [])
      } else {
        setError(data?.message || "Couldn't load promo codes.")
      }
    } catch {
      setError("Network error.")
    } finally {
      setLoading(false)
    }
  }, [])

  React.useEffect(() => {
    if (user && ["organizer", "superadmin"].includes(user.role || "")) {
      fetchCodes()
    }
  }, [user, fetchCodes])

  // Load the product list for the picker — scoped to just this event's items
  // when opened from an event's Shop tab, otherwise every product the
  // organizer owns. Drafts/sold-out/archived are still selectable — an
  // organizer might create a code in advance for a product that's still a
  // draft, or keep a code attached to a sold-out product they plan to restock.
  React.useEffect(() => {
    if (!user || !["organizer", "superadmin"].includes(user.role || "")) return
    let cancelled = false
    ;(async () => {
      try {
        const url = fromEvent
          ? `${API_URL}/api/organizer/shop?eventId=${fromEvent}`
          : `${API_URL}/api/organizer/shop`
        const res = await fetch(url, { credentials: "include" })
        const data = await res.json()
        if (!cancelled && data?.success) {
          setProducts((data.data?.products ?? []).map((p: ProductOption) => ({
            id: p.id, title: p.title, status: p.status,
          })))
        }
      } catch { /* picker just stays empty; storefront-wide still works */ }
    })()
    return () => { cancelled = true }
  }, [user, fromEvent])

  // Shop promo codes have no event_id column — they're organizer-scoped,
  // optionally product-scoped. In event context, show only codes already
  // tied to one of this event's own products (everything else belongs to a
  // different product/event and would be noise here).
  const visibleCodes = React.useMemo(() => {
    if (!fromEvent) return codes
    const eventProductIds = new Set(products.map((p) => p.id))
    return codes.filter((c) => c.product_id && eventProductIds.has(c.product_id))
  }, [codes, fromEvent, products])

  const openNew = () => {
    setEditing(null)
    // In event context there's no "all products" option (see visibleCodes
    // comment), so default to this event's first product rather than
    // leaving the required field empty.
    setForm({ ...emptyForm, product_id: fromEvent ? (products[0]?.id ?? "") : "" })
    setShowForm(true)
    setSubmitError("")
  }

  const openEdit = (c: PromoCode) => {
    setEditing(c)
    setForm({
      code:           c.code,
      discount_type:  c.discount_type,
      discount_value: String(c.discount_value ?? ""),
      max_uses:       c.max_uses != null ? String(c.max_uses) : "",
      min_total:      c.min_total != null ? String(c.min_total) : "",
      valid_from:     localizeDateTimeInput(c.valid_from),
      valid_until:    localizeDateTimeInput(c.valid_until),
      active:         c.active,
      product_id:     c.product_id ?? "",
    })
    setShowForm(true)
    setSubmitError("")
  }

  const closeForm = () => {
    setShowForm(false)
    setEditing(null)
    setForm(emptyForm)
    setSubmitError("")
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSubmitting(true)
    setSubmitError("")
    try {
      const payload: Record<string, unknown> = {
        code:           form.code.trim().toUpperCase(),
        discount_type:  form.discount_type,
        discount_value: Number(form.discount_value),
        max_uses:       form.max_uses ? Number(form.max_uses) : null,
        min_total:      form.min_total ? Number(form.min_total) : null,
        valid_from:     form.valid_from || null,
        valid_until:    form.valid_until || null,
        active:         form.active,
        product_id:     form.product_id || null,
      }
      const url = editing
        ? `${API_URL}/api/organizer/shop/promo-codes/${editing.id}`
        : `${API_URL}/api/organizer/shop/promo-codes`
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (data?.success) {
        await fetchCodes()
        closeForm()
      } else {
        setSubmitError(data?.message || "Couldn't save.")
      }
    } catch {
      setSubmitError("Network error.")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`${API_URL}/api/organizer/shop/promo-codes/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        setDeleteTarget(null)
        await fetchCodes()
      } else {
        toast.error(data?.message || "Couldn't delete.")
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
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
            {fromEvent ? "Promo codes for this event's shop" : "Shop promo codes"}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {fromEvent
              ? "Codes scoped to this event's items. Buyers redeem them at checkout."
              : "Codes for your shop, storefront-wide or scoped to one product. Buyers redeem them at checkout."}
          </p>
        </div>
        <Button onClick={openNew} className="inline-flex items-center gap-2" disabled={fromEvent ? products.length === 0 : false}>
          <Plus className="h-4 w-4" />
          New code
        </Button>
      </header>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4" />
          <span>{error}</span>
        </div>
      )}

      {visibleCodes.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border bg-card/40 p-10 text-center">
          <Tag className="mx-auto h-10 w-10 text-muted-foreground" />
          <h2 className="mt-3 text-lg font-semibold text-foreground">No promo codes yet</h2>
          <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
            Set up a code so it&apos;s ready for buyers at checkout.
          </p>
          <Button className="mt-4" onClick={openNew} disabled={fromEvent ? products.length === 0 : false}>
            Create your first code
          </Button>
        </div>
      ) : (
        <div className={cn("overflow-hidden", CARD)}>
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-muted/40 text-left text-xs uppercase tracking-wider text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Code</th>
                <th className="px-4 py-3">Discount</th>
                <th className="px-4 py-3">Applies to</th>
                <th className="px-4 py-3">Used</th>
                <th className="px-4 py-3">Min cart</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {visibleCodes.map((c) => {
                const scopedProduct = c.product_id ? products.find((p) => p.id === c.product_id) : null
                return (
                  <tr key={c.id} className="hover:bg-muted/30">
                    <td className="px-4 py-3 font-mono text-foreground">{c.code}</td>
                    <td className="px-4 py-3 text-foreground">
                      {c.discount_type === "percentage"
                        ? `${formatNumber(c.discount_value)}%`
                        : `LKR ${formatNumber(c.discount_value)}`}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {c.product_id ? (
                        <span className="inline-flex max-w-48 items-center gap-1 truncate rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
                          {scopedProduct?.title ?? `Product ${c.product_id.slice(0, 6)}`}
                        </span>
                      ) : (
                        <span className="text-xs">All products</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {c.used_count}{c.max_uses != null ? ` / ${c.max_uses}` : ""}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {c.min_total != null ? `LKR ${formatNumber(c.min_total)}` : "-"}
                    </td>
                    <td className="px-4 py-3">
                      <Badge variant={c.active ? "success" : "outline"}>{c.active ? "Active" : "Off"}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1.5">
                        <Button size="sm" variant="outline" onClick={() => openEdit(c)}>Edit</Button>
                        <Button size="sm" variant="ghost" onClick={() => setDeleteTarget(c)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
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
            <AlertDialogTitle>Delete this code?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && (
                <>
                  <span className="font-mono font-semibold text-foreground">{deleteTarget.code}</span> will be
                  permanently removed - this can&apos;t be undone.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => { e.preventDefault(); handleDelete() }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={closeForm}>
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submit}
            className="w-full max-w-lg space-y-4 rounded-2xl bg-card dark:ring-1 dark:ring-white/10 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground">
                <Percent className="h-5 w-5 text-primary" />
                {editing ? "Edit code" : "New code"}
              </h2>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-md p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Code *</label>
              <Input
                required
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                placeholder="FINALS10"
                maxLength={32}
                disabled={!!editing}
                className="font-mono uppercase"
              />
              {editing && (
                <p className="text-[10px] text-muted-foreground">Codes can&apos;t be renamed after creation.</p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Discount type</label>
                <div className="flex gap-1.5">
                  {(["percentage", "fixed"] as const).map((t) => (
                    <button
                      type="button"
                      key={t}
                      onClick={() => setForm((f) => ({ ...f, discount_type: t }))}
                      className={cn(
                        "flex-1 rounded-lg border px-3 py-2 text-xs font-medium capitalize transition-colors",
                        form.discount_type === t
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-border bg-background text-muted-foreground hover:bg-muted",
                      )}
                    >
                      {t === "percentage" ? "% off" : "LKR off"}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">
                  Discount {form.discount_type === "percentage" ? "(%)" : "(LKR)"} *
                </label>
                <Input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.discount_value}
                  onChange={(e) => setForm((f) => ({ ...f, discount_value: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Max uses (optional)</label>
                <Input
                  type="number"
                  min="1"
                  step="1"
                  value={form.max_uses}
                  onChange={(e) => setForm((f) => ({ ...f, max_uses: e.target.value }))}
                  placeholder="Unlimited"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Min cart (LKR, optional)</label>
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.min_total}
                  onChange={(e) => setForm((f) => ({ ...f, min_total: e.target.value }))}
                  placeholder="No minimum"
                />
              </div>
            </div>

            {/* Optional product scope — except in event context, where it's
                required (see the component-level comment on `fromEvent`):
                shop_promo_codes has no event_id column, so "all products"
                would silently mean "this organizer's entire catalog", not
                "this event's items". Picking a product restricts the code
                to carts containing that product, and the discount applies
                to that product's line total only. */}
            <div className="space-y-1.5">
              <label htmlFor="promo-product" className="text-xs font-medium text-muted-foreground">
                Apply to {fromEvent ? "*" : "(optional)"}
              </label>
              <select
                id="promo-product"
                required={!!fromEvent}
                value={form.product_id}
                onChange={(e) => setForm((f) => ({ ...f, product_id: e.target.value }))}
                className="w-full rounded-lg border border-border bg-card/30 px-3 py-2 text-sm text-foreground backdrop-blur-md transition-colors focus:border-primary/50 focus:bg-card/50 focus:outline-none"
              >
                {!fromEvent && <option value="">All products (storefront-wide)</option>}
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}{p.status !== "published" ? ` (${p.status})` : ""}
                  </option>
                ))}
              </select>
              {form.product_id && (
                <p className="text-[10px] text-muted-foreground">
                  Discount applies only when this product is in the cart, and only to its line total.
                </p>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Valid from</label>
                <Input
                  type="datetime-local"
                  value={form.valid_from}
                  onChange={(e) => setForm((f) => ({ ...f, valid_from: e.target.value }))}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-muted-foreground">Valid until</label>
                <Input
                  type="datetime-local"
                  value={form.valid_until}
                  onChange={(e) => setForm((f) => ({ ...f, valid_until: e.target.value }))}
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-foreground">
              <input
                type="checkbox"
                checked={form.active}
                onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                className="h-4 w-4 rounded border-input"
              />
              Active
            </label>

            {submitError && (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 p-2.5 text-xs text-destructive">
                {submitError}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={closeForm}>Cancel</Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader className="mr-2 h-4 w-4 animate-spin" />}
                {editing ? "Save" : "Create"}
              </Button>
            </div>
          </form>
        </div>
      )}
    </div>
  )

  // Opened from an event's Shop tab — same EventManageSidebar shell as the
  // rest of that event's management pages (see organizer/shop/[id]/page.tsx
  // for the identical pattern and the organizer-shell.tsx check it relies on).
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
