"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import {
  AlertCircle,
  ArrowLeft,
  Calendar,
  Check,
  ExternalLink,
  ImageIcon,
  Loader,
  MapPin,
  Minus,
  Package,
  Plus,
  ShoppingCart,
  Store,
  Truck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ExpandableText } from "@/components/ui/expandable-text"
import { useShopCart } from "@/lib/shopCart"
import { useCartDrawer } from "@/lib/cartDrawer"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

interface Organizer {
  id: string
  business_name: string | null
  profile_image_url: string | null
  phone?: string | null
  facebook_url?: string | null
  instagram_url?: string | null
  verified?: boolean
}

interface ProductEvent {
  id: string
  title: string
  banner_url?: string | null
  start_time?: string | null
  venue_name?: string | null
}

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
  // 'product' — single SKU, uses price/stock_quantity below directly.
  // 'merch'   — sold as `variants`; price/stock_quantity here are only a
  //             rollup (MIN price / SUM stock) for display, never what's
  //             actually selected/charged — pick a variant instead.
  kind: "product" | "merch"
  variants: Variant[]
  title: string
  description: string | null
  price: number | string
  currency: string
  stock_quantity: number
  fulfillment: "shipping" | "pickup" | "both"
  pickup_location: string | null
  pickup_location_url: string | null
  images: string[]
  category: string | null
  status: "draft" | "published" | "sold_out" | "archived"
  // Admin-controlled per-product toggle for the 2% convenience fee. Absent
  // on API responses from before the migration landed, so default to true
  // (fee-enabled) to match the DB column's default and the event-ticket
  // behavior — see myscope-api services/platformFees.js.
  convenience_fee_enabled?: boolean
  // Admin-controlled per-product convenience-fee PERCENTAGE override
  // (fraction, e.g. 0.035 = 3.5%). null/absent = use the platform-wide
  // default — see myscope-api services/platformFees.js computeConvenienceFee.
  convenience_fee_pct?: number | null
  // Admin-controlled per-product toggle for the Koko BNPL payment option, on
  // top of the global NEXT_PUBLIC_KOKO_ENABLED flag. Same absent-means-true
  // default as above.
  koko_enabled?: boolean
  // Raw FK — always present (it's how the product itself is linked), unlike
  // `organizer` below which is an enrichment join that can come back null
  // (e.g. a dangling organizer_id with no organizer_profiles row). Purchase
  // must key off this, never off `organizer`, or a missing/incomplete
  // profile silently hides the entire Buy section.
  organizer_id: string
  organizer: Organizer | null
  event: ProductEvent | null
}

function formatMoney(amount: number | string, currency = "LKR") {
  const n = typeof amount === "number" ? amount : Number(amount)
  if (!Number.isFinite(n)) return `${currency} -`
  return `${currency} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export default function ProductDetailPage() {
  const router = useRouter()
  const params = useParams()
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params!.id[0] : ""

  const [product, setProduct] = React.useState<Product | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [error, setError]     = React.useState("")
  const [activeImage, setActiveImage] = React.useState(0)
  // 'product' kind: single flat quantity. 'merch': per-variant quantity,
  // keyed by variant id — mirrors the event ticket picker (Record<ticketTypeId,
  // qty>), so a buyer can pick several sizes/colors and add them all in one
  // click instead of one Add-to-cart round-trip per variant.
  const [qty, setQty] = React.useState(1)
  const [variantQty, setVariantQty] = React.useState<Record<string, number>>({})
  const [justAdded, setJustAdded] = React.useState(false)
  const { add } = useShopCart(product?.organizer_id ?? null)
  const { open: openCartDrawer } = useCartDrawer()

  React.useEffect(() => {
    if (!id) return
    let cancelled = false
    ;(async () => {
      try {
        setLoading(true)
        setError("")
        const res = await fetch(`${API_URL}/api/shop/${id}`)
        const data = await res.json()
        if (cancelled) return
        if (data?.success) {
          setProduct(data.data?.product)
        } else {
          setError(data?.message || "Product not found.")
        }
      } catch {
        if (!cancelled) setError("Network error.")
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [id])

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <Loader className="h-5 w-5 animate-spin text-muted-foreground" />
      </main>
    )
  }

  if (error || !product) {
    return (
      <main className="min-h-screen pt-20 pb-20">
        <div className="mx-auto max-w-2xl px-4">
          <div className="rounded-xl border border-border bg-card p-6 text-center">
            <AlertCircle className="mx-auto h-10 w-10 text-muted-foreground" />
            <h1 className="mt-3 text-lg font-semibold text-foreground">
              {error || "Product not found"}
            </h1>
            <Button asChild className="mt-4">
              <Link href="/shop">Back to shop</Link>
            </Button>
          </div>
        </div>
      </main>
    )
  }

  const images = Array.isArray(product.images) && product.images.length > 0
    ? product.images
    : []
  const cover = images[activeImage] || images[0]
  const isMerch = product.kind === "merch"
  const soldOut = product.status === "sold_out" || product.stock_quantity <= 0

  // Every variant row with qty > 0 — the buyer's selection across however
  // many sizes/colors they picked, flattened into cart lines only at
  // add-to-cart time (same pattern as the ticket checkout's derived cart).
  const variantLines = isMerch
    ? product.variants
        .map((v) => ({ variant: v, qty: variantQty[v.id] || 0 }))
        .filter((l) => l.qty > 0)
    : []
  const variantTotalQty = variantLines.reduce((s, l) => s + l.qty, 0)
  const variantTotalPrice = variantLines.reduce((s, l) => s + Number(l.variant.price) * l.qty, 0)
  const canAddToCart = isMerch ? variantTotalQty > 0 : !soldOut

  return (
    <main className="min-h-screen pt-20 pb-20">
      <div className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8">
        <Link
          href="/shop"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to shop
        </Link>

        <div className="mt-4 grid gap-8 lg:grid-cols-2">
          {/* Gallery */}
          <div className="space-y-3">
            <div className="aspect-square overflow-hidden rounded-2xl border border-border bg-muted">
              {cover ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={cover} alt={product.title} className="h-full w-full object-cover" />
              ) : (
                <ImageIcon className="h-full w-full p-24 text-muted-foreground" />
              )}
            </div>
            {images.length > 1 && (
              <div className="grid grid-cols-5 gap-2">
                {images.map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    type="button"
                    onClick={() => setActiveImage(i)}
                    className={cn(
                      "aspect-square overflow-hidden rounded-lg border transition-colors",
                      i === activeImage
                        ? "border-primary"
                        : "border-border hover:border-primary/40",
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="" className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="space-y-5">
            <div>
              {product.category && (
                <div className="mb-1 text-xs uppercase tracking-wider text-muted-foreground">
                  {product.category}
                </div>
              )}
              <h1 className="text-3xl font-semibold tracking-tight text-foreground">
                {product.title}
              </h1>
              <div className="mt-2 flex items-center gap-3">
                <span className="text-2xl font-semibold text-foreground">
                  {isMerch && "From "}
                  {formatMoney(product.price, product.currency)}
                </span>
                {soldOut && <Badge variant="warning">Sold out</Badge>}
              </div>
            </div>

            {/* Buy CTA — the primary decision, so it sits right under the
                price instead of after three supporting-info cards. Gated on
                organizer_id (always present — it's the real FK), never on
                `organizer` (an enrichment join that can legitimately come
                back null, e.g. a dangling organizer_id with no
                organizer_profiles row) — a missing/incomplete brand profile
                must never hide the ability to actually buy the product. */}
            {product.organizer_id && (
              <section className="rounded-xl border border-border bg-card p-4">
                {/* Merch: one row per variant, each with its own quantity —
                    mirrors the event ticket picker so a buyer can mix sizes/
                    colors (e.g. 2× S/Black + 1× M/Red) in a single Add to
                    cart instead of one round-trip per variant. */}
                {isMerch && !soldOut && (
                  <div className="space-y-2">
                    <div className="text-xs font-medium text-muted-foreground">Choose options</div>
                    <div className="divide-y divide-border rounded-lg border border-border">
                      {product.variants.map((v) => {
                        const label = [v.size, v.color].filter(Boolean).join(" / ") || "Default"
                        const out = v.stock_quantity <= 0
                        const vQty = variantQty[v.id] || 0
                        const setVQty = (next: number) =>
                          setVariantQty((prev) => {
                            const copy = { ...prev }
                            if (next <= 0) delete copy[v.id]
                            else copy[v.id] = next
                            return copy
                          })
                        return (
                          <div key={v.id} className="flex items-center justify-between gap-3 p-3">
                            <div className="min-w-0">
                              <div className={cn("text-sm font-medium", out ? "text-muted-foreground/60 line-through" : "text-foreground")}>
                                {label}
                              </div>
                              <div className="text-xs text-muted-foreground">
                                {out ? "Out of stock" : formatMoney(v.price, product.currency)}
                              </div>
                            </div>
                            <div className="inline-flex shrink-0 items-center overflow-hidden rounded-lg border border-border">
                              <button
                                type="button"
                                onClick={() => setVQty(vQty - 1)}
                                disabled={out || vQty <= 0}
                                className="p-1.5 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                                aria-label={`Decrease ${label} quantity`}
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="min-w-8 px-1 text-center text-sm font-medium text-foreground tabular-nums">
                                {vQty}
                              </span>
                              <button
                                type="button"
                                onClick={() => setVQty(vQty + 1)}
                                disabled={out || vQty >= v.stock_quantity}
                                className="p-1.5 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                                aria-label={`Increase ${label} quantity`}
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <Button
                      disabled={!canAddToCart}
                      onClick={() => {
                        if (!canAddToCart) return
                        for (const line of variantLines) {
                          add({
                            product_id:   product.id,
                            variant_id:   line.variant.id,
                            variant_label: [line.variant.size, line.variant.color].filter(Boolean).join(" / "),
                            organizer_id: product.organizer_id,
                            title:        product.title,
                            image:        product.images?.[0] || null,
                            unit_price:   Number(line.variant.price),
                            currency:     product.currency,
                            quantity:     line.qty,
                            fulfillment:  product.fulfillment,
                            convenience_fee_enabled: product.convenience_fee_enabled !== false,
                            convenience_fee_pct: product.convenience_fee_pct ?? null,
                            koko_enabled: product.koko_enabled !== false,
                          })
                        }
                        setVariantQty({})
                        setJustAdded(true)
                        setTimeout(() => setJustAdded(false), 1500)
                        openCartDrawer()
                      }}
                      className="w-full"
                    >
                      {justAdded ? (
                        <><Check className="mr-1.5 h-4 w-4" /> Added</>
                      ) : variantTotalQty > 0 ? (
                        <><ShoppingCart className="mr-1.5 h-4 w-4" /> Add {variantTotalQty} to cart &middot; {formatMoney(variantTotalPrice, product.currency)}</>
                      ) : (
                        <><ShoppingCart className="mr-1.5 h-4 w-4" /> Add to cart</>
                      )}
                    </Button>
                  </div>
                )}

                {!isMerch && !soldOut && (
                  <div className="flex flex-wrap items-center gap-3">
                    <div className="inline-flex items-center overflow-hidden rounded-lg border border-border">
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        disabled={qty <= 1}
                        className="p-2 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="min-w-[2ch] px-2 text-center text-sm font-medium text-foreground">
                        {qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => setQty((q) => Math.min(product.stock_quantity, q + 1))}
                        disabled={qty >= product.stock_quantity}
                        className="p-2 text-foreground transition-colors hover:bg-muted disabled:opacity-40"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <Button
                      disabled={!canAddToCart}
                      onClick={() => {
                        if (!canAddToCart) return
                        add({
                          product_id:   product.id,
                          variant_id:   null,
                          variant_label: null,
                          organizer_id: product.organizer_id,
                          title:        product.title,
                          image:        product.images?.[0] || null,
                          unit_price:   Number(product.price),
                          currency:     product.currency,
                          quantity:     qty,
                          fulfillment:  product.fulfillment,
                          convenience_fee_enabled: product.convenience_fee_enabled !== false,
                          convenience_fee_pct: product.convenience_fee_pct ?? null,
                          koko_enabled: product.koko_enabled !== false,
                        })
                        setJustAdded(true)
                        setTimeout(() => setJustAdded(false), 1500)
                        openCartDrawer()
                      }}
                      className="flex-1 min-w-40"
                    >
                      {justAdded ? (
                        <><Check className="mr-1.5 h-4 w-4" /> Added</>
                      ) : (
                        <><ShoppingCart className="mr-1.5 h-4 w-4" /> Add to cart</>
                      )}
                    </Button>
                  </div>
                )}
                {soldOut && (
                  <Button disabled className="w-full">
                    Sold out
                  </Button>
                )}
              </section>
            )}

            {/* Fulfillment availability — what the organizer offers. Once
                checkout lands in Phase 2 this is where the buyer picks one.
                For shop products the pickup point is shown inline; for event
                products the pickup is implicitly at the linked event's venue. */}
            <section className="rounded-xl border border-border bg-card p-4">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Available via
              </h2>
              <div className="mt-2 flex flex-wrap gap-2">
                {(product.fulfillment === "shipping" || product.fulfillment === "both") && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground">
                    <Truck className="h-3.5 w-3.5" /> Shipping
                  </span>
                )}
                {(product.fulfillment === "pickup" || product.fulfillment === "both") && (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs text-foreground">
                    <Package className="h-3.5 w-3.5" />
                    {product.product_type === "event_product" ? "Event pickup" : "Pickup"}
                  </span>
                )}
              </div>

              {/* Shop-product pickup details */}
              {product.product_type === "shop_product" &&
               (product.fulfillment === "pickup" || product.fulfillment === "both") &&
               product.pickup_location && (
                <div className="mt-3 rounded-lg border border-border bg-background p-3">
                  <div className="flex items-start gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Pickup at
                      </div>
                      <div className="mt-0.5 text-sm text-foreground">{product.pickup_location}</div>
                      {product.pickup_location_url && (
                        <a
                          href={product.pickup_location_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="mt-1.5 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          Open in maps
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              )}
            </section>

            {product.description && (
              <section className="space-y-2">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  About this item
                </h2>
                <ExpandableText text={product.description} />
              </section>
            )}

            {/* Linked event */}
            {product.event && (
              <Link
                href={`/events/${product.event.id}`}
                className="flex items-center gap-3 rounded-xl border border-border bg-card p-3 hover:bg-muted/50"
              >
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-muted">
                  {product.event.banner_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={product.event.banner_url} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <Calendar className="h-full w-full p-4 text-muted-foreground" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Event merch - from
                  </div>
                  <div className="truncate font-medium text-foreground">{product.event.title}</div>
                  {product.event.venue_name && (
                    <div className="truncate text-xs text-muted-foreground">
                      <MapPin className="mr-1 inline h-3 w-3" />
                      {product.event.venue_name}
                    </div>
                  )}
                </div>
              </Link>
            )}

            {/* Sold by — its own card, same visual weight as "Available via"
                and "About this item" above, rather than a cramped footer
                strip inside the Buy card. Degrades to a generic placeholder
                when the brand profile enrichment is missing (dangling
                organizer_id with no organizer_profiles row) instead of
                hiding — see the Buy section's own comment on organizer_id
                vs organizer for why that distinction matters. */}
            {product.organizer_id && (
              <section className="rounded-xl border border-border bg-card p-4">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  Sold by
                </h2>
                <div className="mt-3 flex items-center gap-3">
                  {product.organizer?.profile_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={product.organizer.profile_image_url}
                      alt=""
                      className="h-14 w-14 shrink-0 rounded-full object-cover ring-1 ring-border"
                    />
                  ) : (
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-muted ring-1 ring-border">
                      <Store className="h-6 w-6 text-muted-foreground" />
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <div className="truncate text-base font-semibold text-foreground">
                        {product.organizer?.business_name || "Organizer"}
                      </div>
                      {product.organizer?.verified && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src="/Images/verified badge.png"
                          alt="Verified"
                          className="h-4 w-4 shrink-0"
                        />
                      )}
                    </div>
                    <Link
                      href={`/shop?organizerId=${product.organizer_id}`}
                      className="text-sm text-primary hover:underline"
                    >
                      View storefront →
                    </Link>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </main>
  )
}
