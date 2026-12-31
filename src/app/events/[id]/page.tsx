"use client"

import * as React from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import toast from "react-hot-toast"
import {
 AlertCircle,
 ArrowLeft,
 Bell,
 Calendar,
 CalendarPlus,
 CheckCircle2,
 ChevronLeft,
 ChevronRight,
 Clock,
 ExternalLink,
 Facebook,
 ImageIcon,
 Instagram,
 Loader,
 MapPin,
 ShieldCheck,
 Ticket,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ExpandableText } from "@/components/ui/expandable-text"
import { useAuth } from "@/context/AuthContext"
import { cn } from "@/lib/utils"
import { getYouTubeEmbedUrl } from "@/lib/youtube"
import { EventMerchSection } from "@/components/events/event-merch-section"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

interface TicketType {
 id: string
 name: string
 description?: string | null
 price: number | string
 quantity_total: number
 quantity_sold: number
 per_order_limit?: number
 sale_start?: string | null
 sale_end?: string | null
}

type SeatingMode = "none" | "free" | "zoned" | "reserved"

interface Event {
 id?: string
 _id: string
 title: string
 description: string
 date: string
 start_time?: string
 end_time?: string | null
 location: string
 venue_name?: string
 venue_address?: string | null
 venue_location_url?: string | null
 banner_url?: string | null
 // Ordered list of banner URLs; index 0 is the main banner. Falls back to the
 // single banner_url for events created before multi-banner support.
 banner_images?: string[] | null
 // Optional YouTube trailer (watch / youtu.be / embed / shorts). Rendered as
 // an embedded iframe in a dedicated section below the About block.
 trailer_url?: string | null
 price: number
 tickets_available: number
 tickets_sold: number
 category: string
 organizer: {
  // Brand fields from organizer_profiles — the public face of the organizer.
  // Personal user fields (name, email, profile_image) are intentionally NOT
  // surfaced here; attendees should see the brand, not the person.
  id?: string
  business_name?: string | null
  business_type?: string | null
  phone?: string | null
  profile_image_url?: string | null
  // Optional social-media links displayed as icon chips below the brand
  // name. The frontend normalizes them safely before using as an href.
  facebook_url?: string | null
  instagram_url?: string | null
  verified?: boolean
  // True when the organizer has resigned or been revoked by an admin. The
  // event itself stays public; we just relabel the organizer card.
  deactivated?: boolean
 }
 attendees: string[]
 status: string
 featured: boolean
 seating_mode?: SeatingMode | null
 // Free-seating venues optionally upload a reference floor plan so buyers can
 // see the layout before purchase. Rendered as a "Seating layout" section on
 // the event detail page (and again at checkout). Not used by 'reserved' mode
 // (which has its own seat picker) or 'none' (no seating concept).
 layout_image_url?: string | null
 ticket_types?: TicketType[]
 // True when the organizer has hit "Pause sales" — event still exists, but
 // every ticket tier is inactive. Surface as "Event on hold" in the UI
 // instead of falling through to the "Free" registration path.
 sales_paused?: boolean
 // Postpone: `postponed` flags a rescheduled event; `postponed_to` is the new
 // date (null = "to be announced"). Buyability while postponed is governed by
 // sales_paused (open vs closed mode).
 postponed?: boolean
 postponed_to?: string | null
}

const formatLkr = (n: number) =>
 n === 0
  ? "Free"
  : `LKR ${n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

/**
 * Build a safe href for an organizer-supplied social URL.
 *  - "https://…" / "http://…" → used as-is (http upgraded to https)
 *  - "@handle"         → prepended with the platform's base URL
 *  - "facebook.com/x"      → upgraded to "https://" so it can navigate
 *  - bare handle ("yourpage")  → treated as a path on the platform
 *
 * Returns null for empty input AND for anything containing a colon outside
 * an http(s) scheme, so a `javascript:` payload stored in the DB can never
 * end up in an `href` attribute.
 */
const normalizeSocialUrl = (raw: string | null | undefined, platform: "facebook" | "instagram"): string | null => {
 if (!raw) return null
 const v = raw.trim()
 if (!v) return null
 const base = platform === "facebook" ? "https://www.facebook.com/" : "https://www.instagram.com/"
 if (v.startsWith("https://") || v.startsWith("http://")) {
  return v.replace(/^http:\/\//i, "https://")
 }
 // Reject anything with a custom scheme (mailto:, javascript:, data:, …).
 if (/^[a-z][a-z0-9+.-]*:/i.test(v)) return null
 if (v.startsWith("@")) return base + v.slice(1)
 if (/^(?:www\.)?(facebook|instagram)\.com\//i.test(v)) return "https://" + v.replace(/^www\./i, "www.")
 // Plain handle / path — prepend the platform base.
 return base + v.replace(/^\//, "")
}

const ticketRemaining = (t: TicketType) =>
 Math.max(0, (t.quantity_total ?? 0) - (t.quantity_sold ?? 0))

const ticketStatus = (t: TicketType): "soldout" | "not_started" | "ended" | "available" => {
 if (ticketRemaining(t) <= 0) return "soldout"
 const now = Date.now()
 if (t.sale_start && new Date(t.sale_start).getTime() > now) return "not_started"
 if (t.sale_end && new Date(t.sale_end).getTime() < now) return "ended"
 return "available"
}

const formatLongDate = (d: Date) =>
 d.toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })

const formatStartTime = (d: Date) =>
 d.toLocaleString("en-US", { hour: "numeric", minute: "2-digit", hour12: true }).replace(":", ".")

export default function EventDetailsPage() {
 const router = useRouter()
 const params = useParams<{ id: string }>()
 const eventId = params?.id
 const { user, token } = useAuth()

 const [event, setEvent] = React.useState<Event | null>(null)
 const [loading, setLoading] = React.useState(true)
 const [error, setError] = React.useState<string | null>(null)
 const [busy, setBusy] = React.useState(false)
 // Which banner the hero poster is showing. The blurred backdrop always stays
 // on the main (index 0) banner — only the poster cycles.
 const [bannerIdx, setBannerIdx] = React.useState(0)

 // Auto-advance the poster carousel every 5s. Keyed on bannerIdx so a manual
 // arrow/dot tap resets the timer (next auto-advance is 5s after the last
 // change, not mid-cycle). No-op for events with 0–1 banners.
 React.useEffect(() => {
  if (!event) return
  const imgs = (event.banner_images && event.banner_images.length > 0)
   ? event.banner_images
   : (event.banner_url ? [event.banner_url] : [])
  if (imgs.length <= 1) return
  const t = setTimeout(() => setBannerIdx((i) => (i + 1) % imgs.length), 5000)
  return () => clearTimeout(t)
 }, [event, bannerIdx])

 const fetchEvent = React.useCallback(async () => {
  if (!eventId) return
  try {
   setLoading(true)
   setError(null)
   const res = await fetch(`${API_URL}/api/events/${eventId}`)
   const data = await res.json()
   if (data?.success) {
    setEvent(data.data.event as Event)
   } else {
    setError(data?.message || "Event not found.")
   }
  } catch {
   setError("Couldn't reach the server. Please try again.")
  } finally {
   setLoading(false)
  }
 }, [eventId])

 React.useEffect(() => {
  fetchEvent()
 }, [fetchEvent])

 const handleRegister = async () => {
  if (!user || !token) {
   router.push(`/auth/login?redirect=/events/${eventId}`)
   return
  }
  setBusy(true)
  try {
   const res = await fetch(`${API_URL}/api/events/${eventId}/register`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
   })
   const data = await res.json()
   if (data?.success) {
    setEvent(data.data.event)
   } else {
    toast.error(data?.message || "Couldn't register for this event.")
   }
  } catch {
   toast.error("Network error. Please try again.")
  } finally {
   setBusy(false)
  }
 }

 const handleUnregister = async () => {
  if (!user || !token) return
  if (!confirm("Cancel your registration for this event?")) return
  setBusy(true)
  try {
   const res = await fetch(`${API_URL}/api/events/${eventId}/unregister`, {
    method: "POST",
    credentials: "include",
   })
   const data = await res.json()
   if (data?.success) {
    setEvent(data.data.event)
   } else {
    toast.error(data?.message || "Couldn't unregister.")
   }
  } catch {
   toast.error("Network error. Please try again.")
  } finally {
   setBusy(false)
  }
 }

 const handleContinueToCheckout = () => {
  if (!user) {
   const redirect = `/events/${eventId}/checkout`
   router.push(`/auth/login?redirect=${encodeURIComponent(redirect)}`)
   return
  }
  router.push(`/events/${eventId}/checkout`)
 }

 if (loading) return <DetailSkeleton />

 if (error || !event) {
  return (
   <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-4 py-24 text-center">
    <span className="inline-flex h-14 w-14 items-center justify-center rounded-full bg-destructive/10 text-destructive">
     <AlertCircle className="h-6 w-6" />
    </span>
    <h1 className="text-2xl font-semibold">Event not found</h1>
    <p className="text-muted-foreground">{error || "This event may have been removed or never existed."}</p>
    <Button asChild variant="outline">
     <Link href="/events">
      <ArrowLeft /> Back to events
     </Link>
    </Button>
   </div>
  )
 }

 const ticketsAvailable = event.tickets_available ?? 0
 const ticketsSold = event.tickets_sold ?? 0
 const ticketsRemaining = ticketsAvailable - ticketsSold
 const isSoldOut = ticketsAvailable > 0 && ticketsRemaining <= 0
 const isRegistered = !!user && event.attendees?.includes(user.id)
 const isPostponed = !!event.postponed
 const postponedTo = event.postponed_to ?? null
 // Postponed without a new date → no concrete date to show (TBA).
 const whenIso = isPostponed && !postponedTo ? null : (event.start_time || event.date)
 const dateObj = whenIso ? new Date(whenIso) : null
 const venue = event.venue_name || event.location
 // Banner list: prefer the multi-banner array, fall back to the single
 // banner_url for older events. Index 0 is the main banner — it fixes the
 // blurred backdrop; the poster carousel cycles through the whole list.
 const banners = (event.banner_images && event.banner_images.length > 0)
  ? event.banner_images
  : (event.banner_url ? [event.banner_url] : [])
 const mainBanner = banners[0] ?? null
 const safeBannerIdx = banners.length > 0 ? Math.min(bannerIdx, banners.length - 1) : 0
 const activeBanner = banners[safeBannerIdx] ?? null
 const hasTicketTypes = !!event.ticket_types && event.ticket_types.length > 0
 const minTierPrice = hasTicketTypes
  ? Math.min(...event.ticket_types!.map((t) => Number(t.price)))
  : event.price ?? 0
 const maxTierPrice = hasTicketTypes
  ? Math.max(...event.ticket_types!.map((t) => Number(t.price)))
  : event.price ?? 0
 const hasMultipleTiers = hasTicketTypes && event.ticket_types!.length > 1
 // Labels for the merged "Buy tickets" card header. Zoned-seating events
 // refer to "zones" rather than "tiers" in the count pill.
 const isZonedSeating = event.seating_mode === "zoned"
 const tiersCount = event.ticket_types?.length ?? 0
 const tiersLabel = isZonedSeating
  ? tiersCount === 1 ? "zone" : "zones"
  : tiersCount === 1 ? "tier" : "tiers"

 // Computed once, rendered twice — inside the main column on lg+, and below
 // the grid on <lg so it sits under the Buy tickets aside per the layout
 // request. The element gets two DOM instances (one hidden in each direction
 // via Tailwind responsive utilities); cheaper than restructuring the grid.
 const organizerCard = event.organizer && (() => {
  const o = event.organizer
  const brandName = o.business_name?.trim() || "Organizer"
  const initial = brandName.charAt(0).toUpperCase()
  const avatarSrc = o.profile_image_url || null
  const roleLabel = o.deactivated ? "Former organizer" : "Organizer"
  // Social links — normalized for safe href use; nulls suppress the chip.
  const facebookHref = normalizeSocialUrl(o.facebook_url, "facebook")
  const instagramHref = normalizeSocialUrl(o.instagram_url, "instagram")
  const hasSocial = !!(facebookHref || instagramHref)

  return (
   <section>
    <SectionHeading>Organized by</SectionHeading>
    <div className="mt-3 flex items-center gap-3 p-4">
     <span
      className={cn(
       "inline-flex h-12 w-12 shrink-0 overflow-hidden rounded-full bg-primary/10 font-semibold text-primary",
       o.deactivated && "grayscale",
      )}
     >
      {avatarSrc ? (
       // eslint-disable-next-line @next/next/no-img-element
       <img
        src={avatarSrc}
        alt={brandName}
        className="h-full w-full object-cover"
       />
      ) : (
       <span className="flex h-full w-full items-center justify-center text-lg">
        {initial}
       </span>
      )}
     </span>
     <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1.5">
       <span className="truncate font-semibold text-foreground">{brandName}</span>
       {o.verified && (
        // Custom verified badge (blue rosette + tick). File name has a
        // space → URL-encode it. Next.js serves /public/* at the root.
        // eslint-disable-next-line @next/next/no-img-element
        <img
         src="/Images/verified%20badge.png"
         alt="Verified organizer"
         width={16}
         height={16}
         className="h-4 w-4 shrink-0"
        />
       )}
      </div>
      <div className="mt-0.5 text-xs text-muted-foreground">{roleLabel}</div>
     </div>

     {/* Social-link chips — sit on the right edge of the card. Sibling
       of the info block (not nested in the role-label line), so the
       middle `flex-1` pushes them flush right regardless of brand-
       name length. Suppressed entirely when no links are set. */}
     {hasSocial && (
      <div className="flex shrink-0 items-center gap-1.5">
       {facebookHref && (
        <a
         href={facebookHref}
         target="_blank"
         rel="noopener noreferrer"
         aria-label={`${brandName} on Facebook`}
         className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
        >
         <Facebook className="h-4 w-4" />
        </a>
       )}
       {instagramHref && (
        <a
         href={instagramHref}
         target="_blank"
         rel="noopener noreferrer"
         aria-label={`${brandName} on Instagram`}
         className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-primary"
        >
         <Instagram className="h-4 w-4" />
        </a>
       )}
      </div>
     )}
    </div>
   </section>
  )
 })()

 return (
  <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
   {/* Hero — cinematic poster + info */}
   <section className="relative mb-10 overflow-hidden rounded-2xl border border-border/60 bg-muted">
    {/* Blurred backdrop — always the MAIN banner, never changes as the
        poster carousel cycles, so the page tone stays stable. */}
    {mainBanner ? (
     <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
       src={mainBanner}
       alt=""
       aria-hidden="true"
       className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl brightness-110 saturate-150"
      />
      {/* Soft scrim — just enough to keep the white hero text readable on a
          light/pastel banner, without flattening the image's own color like
          a uniform tint does. Bottom-left gradient only, faded out toward
          the poster on the right so that side stays vivid. */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-black/10 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-r from-black/35 via-transparent to-transparent" />
     </>
    ) : (
     <div className="absolute inset-0 bg-muted" />
    )}

    {/* Floating badges (top-right) */}
    {(event.featured || isSoldOut || event.sales_paused || isPostponed) && (
     <div className="absolute right-4 top-4 z-10 flex flex-wrap gap-1.5">
      {event.featured && <Badge variant="warning">Featured</Badge>}
      {isPostponed && <Badge variant="warning">Postponed</Badge>}
      {event.sales_paused && <Badge variant="destructive">On hold</Badge>}
      {isSoldOut && <Badge variant="destructive">Sold out</Badge>}
     </div>
    )}

    {/* Content grid */}
    <div className="relative grid gap-6 p-5 sm:gap-6 sm:p-7 lg:grid-cols-[1fr_280px] lg:gap-8 lg:p-9 lg:min-h-[320px]">
     {/* Info */}
     <div className="order-2 flex flex-col justify-center text-white lg:order-1">
      <h1 className="text-4xl font-bold leading-tight text-white drop-shadow-lg sm:text-5xl lg:text-6xl">
       {event.title}
      </h1>
      <div className="mt-7 space-y-4">
       {isPostponed && (
        <p className="inline-flex w-fit items-center gap-2 rounded-full bg-destructive px-3 py-1 text-sm font-semibold text-white shadow-lg">
         <CalendarPlus className="h-4 w-4" />
         {postponedTo
          ? `Postponed to ${new Date(postponedTo).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
          : "Postponed - new date to be announced"}
        </p>
       )}
       {dateObj && (
        <div className="flex items-center gap-3">
         <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
          <Calendar className="h-5 w-5 text-white" />
         </span>
         <span className="text-base font-bold text-white sm:text-lg">
          {dateObj.toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric" })}
         </span>
        </div>
       )}
       {dateObj && (
        <div className="flex items-center gap-3">
         <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
          <Clock className="h-5 w-5 text-white" />
         </span>
         <span className="text-base font-bold text-white sm:text-lg">
          {formatStartTime(dateObj)}
         </span>
        </div>
       )}
       {venue && (
        <div className="flex items-start gap-3">
         <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 ring-1 ring-white/25 backdrop-blur-sm">
          <MapPin className="h-5 w-5 text-white" />
         </span>
         <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
           <span className="text-base font-bold text-white sm:text-lg">{venue}</span>
           {event.venue_location_url && (
            <a
             href={event.venue_location_url}
             target="_blank"
             rel="noopener noreferrer"
             className="inline-flex items-center gap-1 rounded-full border border-white/30 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-white/90 hover:bg-white/20 transition-colors"
            >
             <ExternalLink className="h-3 w-3" />
             Get directions
            </a>
           )}
          </div>
          {event.venue_address && event.venue_address !== venue && (
           <p className="mt-0.5 text-sm font-medium text-white/75">{event.venue_address}</p>
          )}
         </div>
        </div>
       )}
      </div>
     </div>

     {/* Poster — carousel over all banners. The blurred backdrop above stays
         pinned to the main banner; only this poster cycles. */}
     <div className="order-1 relative aspect-square w-full max-w-[300px] mx-auto overflow-hidden rounded-xl bg-black/30 ring-1 ring-white/10 lg:order-2 lg:mx-0 lg:max-w-none">
      {activeBanner ? (
       // eslint-disable-next-line @next/next/no-img-element
       <img
        key={activeBanner}
        src={activeBanner}
        alt={banners.length > 1 ? `${event.title} - banner ${safeBannerIdx + 1} of ${banners.length}` : event.title}
        className="h-full w-full object-cover"
        onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
       />
      ) : (
       <div className="flex h-full w-full items-center justify-center text-white/40">
        <ImageIcon className="h-20 w-20" />
       </div>
      )}

      {banners.length > 1 && (
       <>
        <button
         type="button"
         aria-label="Previous banner"
         onClick={() => setBannerIdx((safeBannerIdx - 1 + banners.length) % banners.length)}
         className="absolute left-1 top-1/2 z-10 -translate-y-1/2 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] transition-opacity hover:opacity-70"
        >
         <ChevronLeft className="h-7 w-7" />
        </button>
        <button
         type="button"
         aria-label="Next banner"
         onClick={() => setBannerIdx((safeBannerIdx + 1) % banners.length)}
         className="absolute right-1 top-1/2 z-10 -translate-y-1/2 text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)] transition-opacity hover:opacity-70"
        >
         <ChevronRight className="h-7 w-7" />
        </button>
        <div className="absolute inset-x-0 bottom-3 z-10 flex items-center justify-center gap-1.5">
         {banners.map((b, i) => (
          <button
           key={b}
           type="button"
           aria-label={`Go to banner ${i + 1}`}
           aria-current={i === safeBannerIdx}
           onClick={() => setBannerIdx(i)}
           className={cn(
            "h-1.5 rounded-full transition-all",
            i === safeBannerIdx ? "w-5 bg-white" : "w-1.5 bg-white/50 hover:bg-white/80",
           )}
          />
         ))}
        </div>
       </>
      )}
     </div>
    </div>
   </section>

   {/* Main grid */}
   <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
    <div className="space-y-10 lg:col-span-2">
     {/* About */}
     <section>
      <SectionHeading>About this event</SectionHeading>
      <ExpandableText
       className="mt-3"
       textClassName="leading-relaxed text-muted-foreground"
       text={event.description || "No description provided."}
      />
     </section>

     {/* Trailer — embedded YouTube iframe so attendees can play the
       promo video right on the page. Rendered only when the organizer
       attached a parseable YouTube URL (getYouTubeEmbedUrl returns
       null otherwise, which suppresses the whole section). The iframe
       uses youtube-nocookie + loading="lazy" so unrelated visits don't
       pay the embed cost or pick up tracking cookies. */}
     {(() => {
      const embedSrc = getYouTubeEmbedUrl(event.trailer_url)
      if (!embedSrc) return null
      return (
       <section>
        <SectionHeading>Trailer</SectionHeading>
        <div className="relative mt-3 aspect-video overflow-hidden rounded-2xl border border-border bg-black">
         <iframe
          src={embedSrc}
          title={`${event.title} - trailer`}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          className="absolute inset-0 h-full w-full"
         />
        </div>
       </section>
      )
     })()}

     {/* Seating layout preview — for free / zoned events the organizer
       optionally uploads a reference floor plan. Surfaced here so buyers
       can see the venue before clicking through to checkout. Reserved
       events have their own seat picker and skip this. */}
     {event.layout_image_url && (event.seating_mode === "free" || event.seating_mode === "zoned") && (
      <section>
       <SectionHeading icon={ImageIcon}>Seating layout</SectionHeading>
       <div className="mt-3 overflow-hidden rounded-2xl border border-border bg-card/30 backdrop-blur-md">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
         src={event.layout_image_url}
         alt="Seating layout"
         className="block w-full bg-muted object-contain"
         onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
        />
       </div>
      </section>
     )}

     {/* Ticket tiers used to render here as their own card. Merged into the
       right-rail "Buy tickets" aside so price browsing and the Buy CTA
       live together. On mobile (<lg) the aside falls below this column,
       so users still see the tier list in the same scroll, plus the
       mobile sticky CTA bar pinned to the viewport bottom. */}

     {/* Event merch — renders only when the event has published shop products
       attached. Self-gating; no parent guard needed. */}
     <EventMerchSection eventId={event.id || event._id} eventTitle={event.title} />

     {/* Organizer card — sources ONLY from organizer_profiles. Desktop
       copy lives here in the main column; the mobile copy renders
       below the grid so it sits under the Buy tickets aside. */}
     <div className="hidden lg:block">{organizerCard}</div>
    </div>

    {/* Sticky ticket sidebar */}
    <aside className="lg:col-span-1">
     <div className="sticky top-20 space-y-4">
      {/* Countdown to event */}
      {dateObj && dateObj.getTime() > Date.now() && (
       <CountdownCard target={dateObj} />
      )}

      {/* Merged "Buy tickets" card — used to be a separate Ticket Prices
        section in the main column + a Price/CTA card here. Now one
        card: header → tier list (or paused-status / fallback price) →
        CTAs → reassurance. `overflow-hidden` clips the edge-to-edge
        tier list to the card's rounded corners. */}
      <div className="overflow-hidden rounded-2xl border border-border bg-card dark:bg-card/60 dark:backdrop-blur-sm p-6 shadow-xs">
       {/* Header — title + tier/zone count */}
       <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
         <Ticket className="h-4 w-4 text-muted-foreground" />
         <h2 className="text-base font-semibold text-foreground">Buy tickets</h2>
        </div>
        {hasTicketTypes && !event.sales_paused && (
         <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
          {tiersCount} {tiersLabel}
         </span>
        )}
       </div>

       {/* Postpone tag — only when sales stay OPEN. When sales are closed
         the Status block + button below already say "Postponed", so the
         pill here would just repeat it. */}
       {isPostponed && !event.sales_paused && (
        <p className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-destructive px-3 py-1 text-xs font-semibold text-white shadow-lg">
         <CalendarPlus className="h-3.5 w-3.5" />
         {postponedTo
          ? `Postponed to ${new Date(postponedTo).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
          : "Postponed - new date to be announced"}
        </p>
       )}

       {/* Body: status block (paused) | tier list (paid tiers) | fallback single price */}
       {event.sales_paused ? (
        <div className="mb-4">
         <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          Status
         </div>
         <div className="mt-1 font-heading text-2xl font-bold text-destructive">
          {isPostponed ? "Postponed" : "On hold"}
         </div>
         {isPostponed && (
          <div className="mt-1 text-sm text-muted-foreground">
           {postponedTo
            ? `New date: ${new Date(postponedTo).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}`
            : "New date to be announced"}
          </div>
         )}
        </div>
       ) : hasTicketTypes ? (
        // Tier list — extended edge-to-edge inside the card with a
        // subtle tinted background so it reads as a distinct block
        // between the header and the CTAs.
        <ul className="mb-4 -mx-6 divide-y divide-border border-y border-border bg-muted/20">
         {event.ticket_types!.map((tt) => (
          <TicketPriceRow key={tt.id} ticket={tt} />
         ))}
        </ul>
       ) : (
        // No explicit ticket tiers — free RSVP or legacy single-price.
        <div className="mb-4">
         <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {(event.price ?? 0) === 0 ? "Entry" : "Price"}
         </div>
         <div
          className={cn(
           "mt-1 font-heading text-2xl font-bold leading-tight",
           (event.price ?? 0) === 0
            ? "text-emerald-600 dark:text-emerald-400"
            : "text-foreground",
          )}
         >
          {formatLkr(event.price ?? 0)}
         </div>
        </div>
       )}

       {/* CTAs */}
       <div className="space-y-2">
        {isRegistered ? (
         <>
          <div className="flex items-start gap-2 text-sm text-emerald-600 dark:text-emerald-400">
           <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
           <span>You&rsquo;re registered for this event.</span>
          </div>
          <Button variant="outline" className="w-full" onClick={handleUnregister} disabled={busy}>
           {busy ? "Working…" : "Unregister"}
          </Button>
         </>
        ) : event.sales_paused ? (
         // Organizer hit "Pause sales" — tickets exist but every
         // tier is inactive. Show a clear hold state instead of
         // falling through to Buy (which would 409 at checkout) or
         // to Register-Free (which would misrepresent the event).
         <div className="space-y-2">
          {/* Solid red + white text override. The shared
            `destructive` variant is a muted tone (red text on
            translucent red bg); we want a hard "stop" signal
            here. disabled:opacity-100 keeps it vivid when disabled. */}
          <Button
           className="w-full bg-destructive text-white hover:bg-destructive/90 disabled:opacity-100"
           size="lg"
           disabled
          >
           <Ticket /> {isPostponed ? "Event postponed" : "Event on hold"}
          </Button>
          <p className="text-center text-xs text-destructive">
           {isPostponed
            ? "Ticket sales are closed while this event is postponed."
            : "The organizer has temporarily paused ticket sales. Check back soon."}
          </p>
         </div>
        ) : hasTicketTypes ? (
         isSoldOut ? (
          <WaitlistJoin eventId={params.id as string} defaultEmail={user?.email ?? ""} defaultName={user?.name ?? ""} />
         ) : (
          <Button
           className="w-full"
           size="lg"
           onClick={handleContinueToCheckout}
          >
           <Ticket /> {event.seating_mode === "reserved" ? "Pick seats" : "Buy Tickets"}
          </Button>
         )
        ) : isSoldOut ? (
         <WaitlistJoin eventId={params.id as string} defaultEmail={user?.email ?? ""} defaultName={user?.name ?? ""} />
        ) : (
         <Button
          className="w-full"
          size="lg"
          onClick={handleRegister}
          disabled={busy}
         >
          <Ticket /> {busy ? "Processing…" : "Register (Free RSVP)"}
         </Button>
        )}
       </div>

       {/* Reassurance */}
       <div className="mt-5 flex items-start gap-2 border-t border-border pt-4 text-[11px] text-muted-foreground">
        <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
        <span>Secure checkout · Instant e-ticket · QR-coded entry</span>
       </div>
      </div>
     </div>
    </aside>
   </div>

   {/* Mobile-only Organized-by — placed below the grid so on <lg it sits
     directly under the Buy tickets card (which is the last item inside
     the grid on mobile). Desktop copy lives inside the main column. */}
   <div className="mt-8 lg:hidden">{organizerCard}</div>

   {/* Mobile-only sticky CTA bar — on lg+ the right-rail aside is sticky
     and always visible. Below that breakpoint the aside falls below the
     fold, so we surface a compact action bar pinned to the viewport
     bottom with the price + primary CTA. Waitlist / Unregister flows
     still live in the full aside below for the cases that need a form. */}
   <div className="h-20 lg:hidden" aria-hidden />
   <div
    className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur lg:hidden"
    role="region"
    aria-label="Event actions"
   >
    <div className="mx-auto flex max-w-3xl items-center justify-between gap-3">
     {/* Left: price or status — mirrors the aside's branches at smaller size */}
     {event.sales_paused ? (
      <div>
       <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status</div>
       <div className="text-sm font-bold leading-tight text-destructive">
        {isPostponed ? "Postponed" : "On hold"}
       </div>
      </div>
     ) : isRegistered ? (
      <div>
       <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status</div>
       <div className="text-sm font-semibold leading-tight text-emerald-600 dark:text-emerald-400">Registered</div>
      </div>
     ) : isSoldOut ? (
      <div>
       <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Status</div>
       <div className="text-sm font-bold leading-tight text-destructive">Sold out</div>
      </div>
     ) : hasTicketTypes ? (
      <div>
       <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
        {hasMultipleTiers ? "From" : "Price"}
       </div>
       <div className="font-heading text-xl font-bold leading-tight text-foreground">
        {formatLkr(minTierPrice)}
       </div>
      </div>
     ) : (
      <div>
       <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">Entry</div>
       <div className="font-heading text-xl font-bold leading-tight text-emerald-600 dark:text-emerald-400">Free</div>
      </div>
     )}

     {/* Right: primary action — disabled for paused/sold-out states so
       users still see the full waitlist form in the aside below. */}
     {isRegistered ? (
      <Button variant="outline" size="lg" onClick={handleUnregister} disabled={busy} className="shrink-0">
       {busy ? "Working…" : "Unregister"}
      </Button>
     ) : event.sales_paused || isSoldOut ? (
      <Button size="lg" disabled className="shrink-0">
       <Ticket />
       Unavailable
      </Button>
     ) : hasTicketTypes ? (
      <Button size="lg" onClick={handleContinueToCheckout} className="shrink-0">
       <Ticket />
       {event.seating_mode === "reserved" ? "Pick seats" : "Buy Tickets"}
      </Button>
     ) : (
      <Button size="lg" onClick={handleRegister} disabled={busy} className="shrink-0">
       <Ticket />
       {busy ? "Processing…" : "Register"}
      </Button>
     )}
    </div>
   </div>
  </div>
 )
}

function SectionHeading({
 icon: Icon,
 children,
}: {
 icon?: React.ComponentType<{ className?: string }>
 children: React.ReactNode
}) {
 return (
  <h2 className="flex items-center gap-2 text-xl font-bold tracking-tight text-foreground">
   {Icon && (
    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-muted text-muted-foreground">
     <Icon className="h-4 w-4" />
    </span>
   )}
   {children}
  </h2>
 )
}

function CountdownCard({ target }: { target: Date }) {
 const [now, setNow] = React.useState(() => Date.now())

 React.useEffect(() => {
  const t = setInterval(() => setNow(Date.now()), 1000)
  return () => clearInterval(t)
 }, [])

 const diff = Math.max(0, target.getTime() - now)
 const days = Math.floor(diff / (1000 * 60 * 60 * 24))
 const hours = Math.floor((diff / (1000 * 60 * 60)) % 24)
 const minutes = Math.floor((diff / (1000 * 60)) % 60)
 const seconds = Math.floor((diff / 1000) % 60)

 return (
  <div className="overflow-hidden rounded-2xl border border-border bg-card dark:bg-card/60 dark:backdrop-blur-sm p-5">
   <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
    Event starts in
   </div>
   <div className="mt-3 grid grid-cols-4 gap-2">
    <CountdownUnit value={days} label="Days" />
    <CountdownUnit value={hours} label="Hrs" />
    <CountdownUnit value={minutes} label="Min" />
    <CountdownUnit value={seconds} label="Sec" />
   </div>
  </div>
 )
}

function CountdownUnit({ value, label }: { value: number; label: string }) {
 return (
  <div className="flex flex-col items-center rounded-lg bg-muted dark:bg-primary/10 py-2.5">
   <span className="text-2xl font-bold tabular-nums text-foreground">
    {String(value).padStart(2, "0")}
   </span>
   <span className="text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
    {label}
   </span>
  </div>
 )
}

// Embedded inside the aside's "Buy tickets" card (the card has p-6). px-6 here
// aligns row content with the card's title and CTAs above/below.
function TicketPriceRow({ ticket }: { ticket: TicketType }) {
 const status = ticketStatus(ticket)
 const price = Number(ticket.price)

 return (
  <li className="px-6 py-2.5">
   <div className="flex items-center gap-3">
    <div className="min-w-0 flex-1">
     <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-sm font-semibold text-foreground">{ticket.name}</span>
      {status === "soldout" && (
       <span className="rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
        Sold out
       </span>
      )}
      {status === "ended" && (
       <span className="rounded-full bg-destructive/10 px-1.5 py-0.5 text-[10px] font-medium text-destructive">
        Sales ended
       </span>
      )}
      {status === "not_started" && (
       <span className="rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
        Opens {new Date(ticket.sale_start!).toLocaleDateString()}
       </span>
      )}
     </div>
     {ticket.description && (
      <p className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">{ticket.description}</p>
     )}
    </div>

    <div className="shrink-0 text-right">
     <div className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground">LKR</div>
     <div className="font-heading text-base font-bold leading-tight text-foreground">
      {price === 0
       ? "Free"
       : price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
     </div>
    </div>
   </div>
  </li>
 )
}

function DetailSkeleton() {
 return (
  <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10">
   <div className="mb-6 h-4 w-32 animate-pulse rounded bg-muted" />
   <div className="mb-10 h-[420px] w-full animate-pulse bg-muted" />
   <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
    <div className="space-y-6 lg:col-span-2">
     <div className="h-40 animate-pulse bg-muted" />
     <div className="h-60 animate-pulse bg-muted" />
    </div>
    <div className="space-y-4 lg:col-span-1">
     <div className="h-32 animate-pulse bg-muted" />
     <div className="h-72 animate-pulse bg-muted" />
    </div>
   </div>
  </div>
 )
}

// Sold-out events show a small inline form to capture interested buyers.
// Works for guests too (email is the only required field). Persists "joined"
// state in localStorage so a return visitor sees the confirmation instead of
// the form (server is also the source of truth — POSTing again just upserts).
function WaitlistJoin({
 eventId,
 defaultEmail,
 defaultName,
}: {
 eventId: string
 defaultEmail: string
 defaultName: string
}) {
 const STORAGE_KEY = `waitlist:${eventId}`
 const [open, setOpen] = React.useState(false)
 const [email, setEmail] = React.useState(defaultEmail)
 const [name, setName] = React.useState(defaultName)
 const [submitting, setSubmitting] = React.useState(false)
 const [joined, setJoined] = React.useState<string | null>(null) // joined email
 const [error, setError] = React.useState("")

 React.useEffect(() => {
  try {
   const saved = window.localStorage.getItem(STORAGE_KEY)
   if (saved) setJoined(saved)
  } catch { /* localStorage unavailable */ }
 }, [STORAGE_KEY])

 React.useEffect(() => { if (defaultEmail) setEmail(defaultEmail) }, [defaultEmail])
 React.useEffect(() => { if (defaultName) setName(defaultName) }, [defaultName])

 const submit = async (e: React.FormEvent) => {
  e.preventDefault()
  setError("")
  if (!email.trim()) {
   setError("Email is required.")
   return
  }
  setSubmitting(true)
  try {
   const res = await fetch(`${API_URL}/api/events/${eventId}/waitlist`, {
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), name: name.trim() || undefined }),
   })
   const data = await res.json()
   if (!data?.success) {
    setError(data?.message || "Couldn't join the waitlist.")
    return
   }
   setJoined(email.trim())
   try { window.localStorage.setItem(STORAGE_KEY, email.trim()) } catch { /* noop */ }
  } catch {
   setError("Network error. Try again.")
  } finally {
   setSubmitting(false)
  }
 }

 if (joined) {
  return (
   <div className="p-3 text-sm text-emerald-600 dark:text-emerald-400">
    <div className="flex items-start gap-2">
     <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
     <div className="min-w-0">
      <p className="font-medium">You&rsquo;re on the waitlist.</p>
      <p className="mt-0.5 text-xs opacity-80">
       We&rsquo;ll email <span className="font-mono">{joined}</span> if seats open up.
      </p>
     </div>
    </div>
   </div>
  )
 }

 return (
  <div className="space-y-2">
   <Button variant="outline" className="w-full" size="lg" disabled>
    <Ticket /> Sold out
   </Button>
   {!open ? (
    <Button variant="ghost" className="w-full" onClick={() => setOpen(true)}>
     <Bell /> Notify me if seats open up
    </Button>
   ) : (
    <form onSubmit={submit} className="space-y-2 rounded-2xl border border-border bg-muted/30 p-3">
     <div className="text-xs text-muted-foreground">
      Drop your email and we&rsquo;ll let you know if anyone cancels.
     </div>
     <Input
      type="email"
      value={email}
      onChange={(e) => setEmail(e.target.value)}
      placeholder="you@example.com"
      autoComplete="email"
      required
     />
     <Input
      type="text"
      value={name}
      onChange={(e) => setName(e.target.value)}
      placeholder="Your name (optional)"
      autoComplete="name"
     />
     {error && <p className="text-xs text-destructive">{error}</p>}
     <Button type="submit" size="sm" className="w-full" disabled={submitting}>
      {submitting ? <Loader className="animate-spin" /> : <Bell />}
      {submitting ? "Joining…" : "Join waitlist"}
     </Button>
    </form>
   )}
  </div>
 )
}
