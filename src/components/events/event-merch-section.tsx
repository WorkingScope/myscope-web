"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowRight, ImageIcon } from "lucide-react"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

interface MerchProduct {
  id: string
  title: string
  price: number | string
  currency: string
  stock_quantity: number
  status: "draft" | "published" | "sold_out" | "archived"
  images: string[]
  category: string | null
}

// Section that renders nothing when the event has no published merch — caller
// doesn't need to gate. Keeps the event page edit to a single import + line.
export function EventMerchSection({ eventId, eventTitle }: { eventId: string; eventTitle?: string }) {
  const [products, setProducts] = React.useState<MerchProduct[]>([])
  const [loading, setLoading]   = React.useState(true)

  React.useEffect(() => {
    if (!eventId) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${API_URL}/api/shop/events/${eventId}/products`)
        const data = await res.json()
        if (cancelled) return
        if (data?.success) {
          setProducts(data.data?.products ?? [])
        }
      } catch { /* silently hide section on error */ }
      finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [eventId])

  if (loading || products.length === 0) return null

  return (
    <section>
      <div className="flex items-center justify-between gap-3">
        <h2 className="min-w-0 truncate text-base font-semibold text-foreground sm:text-lg">
          {eventTitle ? `More from ${eventTitle}` : "More from this event"}
        </h2>
        <Link
          href={`/shop?eventId=${eventId}`}
          className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          See all <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {/* Horizontally scrollable/swipeable merch row — same flat-card
          pattern as the event card (rounded-2xl, thin border, scoped
          background-brighten hover, square cover) but drops the chips and
          CTA since these are teaser cards. The wider card lives on /shop.
          Scroll-snap so a swipe lands on a full card instead of stopping
          mid-card. */}
      <div className="mt-3 flex gap-3 overflow-x-auto pb-1 snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {products.map((p) => {
          const cover = Array.isArray(p.images) && p.images[0]
          const soldOut = p.status === "sold_out" || p.stock_quantity <= 0
          return (
            <Link
              key={p.id}
              href={`/shop/${p.id}`}
              className="flex w-36 shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-border/60 bg-card text-card-foreground transition-colors duration-200 hover:border-primary/40 hover:bg-muted/60 dark:bg-[#0b0a10] dark:hover:bg-[#1a1626] sm:w-44"
            >
              <div className="relative aspect-square overflow-hidden bg-muted">
                {cover ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={cover}
                    alt={p.title}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-muted text-muted-foreground">
                    <ImageIcon className="h-10 w-10" />
                  </div>
                )}
                {soldOut && (
                  <span className="absolute right-2 top-2 inline-flex items-center rounded-full bg-destructive px-2 py-0.5 text-[10px] font-semibold text-destructive-foreground">
                    Sold out
                  </span>
                )}
                {/* Soft bottom shading — same treatment as the event card's
                    poster, so this teaser reads as the same visual family. */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/40 via-black/10 to-transparent" />
              </div>
              <div className="flex flex-1 flex-col gap-1.5 p-2.5">
                <div className="line-clamp-2 text-xs font-bold leading-snug tracking-tight text-foreground">
                  {p.title}
                </div>
                <div className="mt-auto pt-1">
                  <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {p.currency}
                  </div>
                  <div className="font-heading text-sm font-bold leading-tight tracking-tight text-foreground">
                    {Number(p.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                </div>
              </div>
            </Link>
          )
        })}
      </div>
    </section>
  )
}
