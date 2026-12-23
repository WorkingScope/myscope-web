"use client"

import Link from "next/link"
import { Calendar, ImageIcon, Package, Truck } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"

export type ShopProductStatus = "draft" | "published" | "sold_out" | "archived"

export interface ShopProductOrganizer {
  id: string
  business_name: string | null
  profile_image_url: string | null
  verified?: boolean
}

export interface ShopProductEvent {
  id: string
  title: string
  banner_url?: string | null
  start_time?: string | null
  venue_name?: string | null
}

export interface ShopProductData {
  id: string
  product_type: "event_product" | "shop_product"
  title: string
  description: string | null
  price: number | string
  currency: string
  stock_quantity: number
  fulfillment: "shipping" | "pickup" | "both"
  images: string[]
  category: string | null
  status: ShopProductStatus
  organizer: ShopProductOrganizer | null
  event: ShopProductEvent | null
}

// Extracted from src/app/shop/page.tsx so the homepage's "Upcoming events"
// section can reuse the exact same card when its Shop pill is active —
// mirrors src/components/events/event-card.tsx exactly, which /events and
// the homepage already both share for events, so the shop grid reads as
// part of the same site, not a different surface:
//   * rounded-2xl + thin border, brighten-on-hover (border + bg), not ring/shadow
//   * Square banner (same as the event poster), no hover zoom — the card's
//     own border/background shift IS the hover feedback, same as EventCard
//   * Soft bottom gradient under the image, floating badges top-right
//   * Price + CTA stacked at the bottom with a rounded-md button
export function ProductCard({ product: p }: { product: ShopProductData }) {
  const cover = Array.isArray(p.images) && p.images[0]
  const soldOut = p.status === "sold_out" || p.stock_quantity <= 0

  return (
    <article className="group relative flex flex-col overflow-hidden rounded-2xl border border-border/60 bg-card text-card-foreground transition-colors duration-200 hover:border-primary/40 hover:bg-muted/60 dark:bg-[#0b0a10] dark:hover:bg-[#1a1626]">
      <Link
        href={`/shop/${p.id}`}
        className="relative block aspect-square overflow-hidden bg-muted"
        aria-label={p.title}
      >
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt={p.title}
            className="h-full w-full object-cover"
            onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-muted text-muted-foreground">
            <ImageIcon className="h-12 w-12" />
          </div>
        )}

        {soldOut && (
          <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
            <Badge variant="destructive">Sold out</Badge>
          </div>
        )}

        {/* Soft bottom shading — lifts the product photo against any
            background, same treatment as the event card's poster. */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/40 via-black/10 to-transparent" />
      </Link>

      <div className="flex flex-1 flex-col gap-1.5 p-2.5 sm:gap-2 sm:p-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {p.category && (
            <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-primary sm:px-2.5 sm:text-[10px]">
              {p.category}
            </span>
          )}
          {(p.fulfillment === "shipping" || p.fulfillment === "both") && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[9px] font-medium text-muted-foreground sm:text-[10px]">
              <Truck className="h-2.5 w-2.5" /> Shipping
            </span>
          )}
          {(p.fulfillment === "pickup" || p.fulfillment === "both") && (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[9px] font-medium text-muted-foreground sm:text-[10px]">
              <Package className="h-2.5 w-2.5" /> Pickup
            </span>
          )}
        </div>

        <Link href={`/shop/${p.id}`} className="-mt-1">
          <h3 className="line-clamp-2 text-base font-bold leading-snug tracking-tight text-foreground sm:text-lg">
            {p.title}
          </h3>
        </Link>

        {p.organizer && (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            {p.organizer.profile_image_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={p.organizer.profile_image_url}
                alt=""
                className="h-4 w-4 shrink-0 rounded-full object-cover ring-1 ring-border"
              />
            ) : (
              <div className="h-4 w-4 shrink-0 rounded-full bg-muted ring-1 ring-border" />
            )}
            <span className="line-clamp-1 font-medium">
              {p.organizer.business_name || "Organizer"}
            </span>
            {p.organizer.verified && (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src="/Images/verified badge.png"
                alt="Verified"
                className="h-3.5 w-3.5 shrink-0"
              />
            )}
          </div>
        )}

        {p.event && (
          <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground sm:text-xs">
            <Calendar className="h-3 w-3 shrink-0" />
            <span className="line-clamp-1">{p.event.title}</span>
          </div>
        )}

        <div className="mt-auto space-y-1.5 border-t border-border pt-2 sm:space-y-2 sm:pt-2.5">
          <div>
            <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground sm:text-[10px]">
              {p.currency}
            </div>
            <div className="truncate font-heading text-base font-bold leading-tight tracking-tight text-foreground sm:text-xl">
              {Number(p.price).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
          <Button
            asChild
            size="sm"
            variant={soldOut ? "outline" : "default"}
            className="w-full rounded-md text-xs sm:text-sm"
            disabled={soldOut}
          >
            <Link href={`/shop/${p.id}`}>
              {soldOut ? "Sold out" : "View product"}
            </Link>
          </Button>
        </div>
      </div>
    </article>
  )
}
