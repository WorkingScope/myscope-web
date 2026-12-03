"use client"

import * as React from "react"
import { Minus, Plus } from "lucide-react"
import { cn } from "@/lib/utils"

export interface AddonProduct {
  id: string
  title: string
  price: number
  images: string[]
  is_age_restricted: boolean
}

const formatLkr = (n: number) => `LKR ${n.toLocaleString()}`

function AddonRow({
  product, qty, onChange,
}: {
  product: AddonProduct
  qty: number
  onChange: (quantity: number) => void
}) {
  return (
    <li className="flex items-center gap-3 px-5 py-3">
      {product.images[0] ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={product.images[0]} alt={product.title} className="h-12 w-12 shrink-0 rounded-lg object-cover" />
      ) : (
        <div className="h-12 w-12 shrink-0 rounded-lg bg-muted" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <p className="truncate text-sm font-medium text-foreground">{product.title}</p>
          {product.is_age_restricted && (
            <span className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:bg-amber-950 dark:text-amber-300">
              18+
            </span>
          )}
        </div>
        <p className="text-xs text-muted-foreground">{formatLkr(product.price)}</p>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => onChange(Math.max(0, qty - 1))}
          disabled={qty === 0}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-border text-foreground disabled:opacity-40"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <span className={cn("w-4 text-center text-sm font-medium", qty > 0 && "text-primary")}>{qty}</span>
        <button
          type="button"
          onClick={() => onChange(qty + 1)}
          className="flex h-7 w-7 items-center justify-center rounded-full border border-border text-foreground"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
      </div>
    </li>
  )
}

/**
 * Inline "add food/drinks/merch" card — rendered directly on BOTH checkout
 * steps (Choose and Pay) so the buyer can add items without leaving the
 * checkout page or going through a separate popup. Selections are held by
 * the parent (events/[id]/checkout page) and folded into the same
 * POST /api/checkout request as the tickets — one order, one payment. See
 * lib/bookingAddons.js on the backend. Renders nothing if the event has no
 * published event_product add-ons.
 */
export function AddonQuickAddCard({
  items, selected, onChange,
}: {
  items: AddonProduct[]
  selected: Record<string, number>
  onChange: (productId: string, quantity: number) => void
}) {
  if (items.length === 0) return null

  const subtotal = items.reduce((sum, p) => sum + (selected[p.id] || 0) * p.price, 0)

  return (
    <section className="overflow-hidden rounded-2xl border border-border bg-card dark:bg-card/80 dark:backdrop-blur-sm shadow-xs">
      <header className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-foreground">Food & Merch</h2>
        <p className="mt-0.5 text-xs text-muted-foreground">Add to your ticket order — one payment, picked up at the gate.</p>
      </header>
      <ul className="divide-y divide-border">
        {items.map((p) => (
          <AddonRow
            key={p.id}
            product={p}
            qty={selected[p.id] || 0}
            onChange={(q) => onChange(p.id, q)}
          />
        ))}
      </ul>
      {subtotal > 0 && (
        <div className="flex items-center justify-between border-t border-border bg-muted/30 px-5 py-3 text-sm">
          <span className="text-muted-foreground">Add-ons subtotal</span>
          <span className="font-semibold text-foreground">{formatLkr(subtotal)}</span>
        </div>
      )}
    </section>
  )
}
