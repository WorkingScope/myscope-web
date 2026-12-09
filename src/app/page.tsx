import { Suspense } from "react"
import type { Metadata } from "next"
import Image from "next/image"
import {
  BarChart3,
  QrCode,
  TicketCheck,
  Wallet,
} from "lucide-react"
import { type EventCardData } from "@/components/events/event-card"
import { HeroBanner } from "@/components/home/hero-banner"
import { HowItWorks } from "@/components/home/how-it-works"
import { UpcomingEventsSection } from "@/components/home/upcoming-events-section"
import { PastEventsMarquee, type PastEventItem } from "@/components/home/past-events-marquee"
import { PartnersMarquee, type PartnerItem } from "@/components/home/partners-marquee"
import { RevealOnScroll } from "@/components/site/reveal-on-scroll"
import { OrganizerCtaButtons } from "@/components/home/organizer-cta-buttons"

// ISR — pre-render the homepage and refresh at most once per 60s. After the
// window, the next visitor serves the cached HTML while Vercel triggers a
// background refresh; if that refresh fails, stale content keeps being served.
// Together with on-demand revalidatePath('/') from the admin/publish flow,
// this gives near-instant freshness for important changes and near-zero API
// load for everything else. The homepage previously fired 4 client-side
// fetches per visitor against the Render API in Oregon — that's the latency
// this conversion eliminates.
export const revalidate = 60

// Homepage title/description come from the layout defaults (they're already
// correct here) — this just adds the self-referencing canonical, which the
// layout can't provide per-route.
export const metadata: Metadata = {
  alternates: { canonical: "https://www.myscope.lk/" },
}

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Each section fetches independently and soft-fails to a safe empty value so
// one slow/broken endpoint never blanks out the whole page. Matches the
// soft-fail behaviour of the previous client-side fetches.
async function fetchJson<T>(path: string, fallback: T): Promise<T> {
  try {
    const res = await fetch(`${API_URL}${path}`, { next: { revalidate: 60 } })
    if (!res.ok) return fallback
    const data = await res.json()
    if (!data?.success) return fallback
    return (data.data ?? fallback) as T
  } catch {
    return fallback
  }
}

async function getHomepageData() {
  const [eventsRes, pastRes, partnersRes] = await Promise.all([
    fetchJson<{ events: EventCardData[] }>("/api/events?upcoming=true&limit=8", { events: [] }),
    fetchJson<{ items: PastEventItem[] }>("/api/past-events", { items: [] }),
    fetchJson<{ items: PartnerItem[] }>("/api/partners", { items: [] }),
  ])
  return {
    events: eventsRes.events ?? [],
    pastEvents: pastRes.items ?? [],
    partners: partnersRes.items ?? [],
  }
}

export default async function HomePage() {
  const { events, pastEvents, partners } = await getHomepageData()

  return (
    <div>
      <HeroBanner />

      {/* Featured events — category pills filter this section in place,
          client-side (see UpcomingEventsSection), instead of navigating
          away to /events. */}
      <section id="shop" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <RevealOnScroll>
          <Suspense fallback={null}>
            <UpcomingEventsSection initialEvents={events} />
          </Suspense>
        </RevealOnScroll>
      </section>

      {/* Past events — auto-scrolling photo strip (admin-curated). Hidden when empty. */}
      {pastEvents.length > 0 && (
        <section className="py-12">
          <RevealOnScroll>
          <div className="mx-auto mb-6 max-w-7xl px-4 sm:px-6">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground">Past events</h2>
            <p className="text-sm text-muted-foreground">
              A look back at shows that lit up the stage.
            </p>
          </div>
          <PastEventsMarquee items={pastEvents} />
          </RevealOnScroll>
        </section>
      )}

      <RevealOnScroll>
        <HowItWorks />
      </RevealOnScroll>

      {/* Organizer CTA */}
      <section>
        <RevealOnScroll>
        <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-16">
          {/* Light mode: brand violet block, same as the hero/footer/
              announcement bar (oklch(0.37 0.17 302)). Dark mode: transparent
              translucent card (matches the "Manage your event" card below) so
              the page-wide aurora shows through instead of a flat block. */}
          <div className="overflow-hidden rounded-2xl border border-transparent bg-[oklch(0.37_0.17_302)] dark:border-border dark:bg-card/60 dark:backdrop-blur-sm p-5 sm:p-12">
            <div className="grid items-center gap-6 sm:gap-8 md:grid-cols-2">
              <div>
                <h2 className="text-xl font-bold tracking-tight text-white dark:text-foreground sm:text-4xl">
                  Sell out your next show.
                </h2>
                <p className="mt-2 text-sm text-white/80 dark:text-muted-foreground sm:mt-3 sm:text-base">
                  Publish your event, take secure payments, scan tickets at the door,
                  and request payouts anytime - all from one dashboard built for Sri Lankan organizers.
                </p>
                <OrganizerCtaButtons />
              </div>

              <ul className="grid grid-cols-2 gap-2 sm:gap-3">
                {[
                  { icon: TicketCheck, title: "Multi-tier tickets", desc: "Early bird, VIP, regular." },
                  { icon: QrCode, title: "QR check-in", desc: "Scan tickets at the door." },
                  { icon: BarChart3, title: "Live analytics", desc: "Sales and attendance, real-time." },
                  { icon: Wallet, title: "Secure Payouts", desc: "Get secure payouts." },
                ].map(({ icon: Icon, title, desc }) => (
                  <li
                    key={title}
                    className="rounded-xl border border-white/15 bg-white/10 p-3 dark:border-border dark:bg-card/40 sm:p-4"
                  >
                    <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-white/20 text-white dark:bg-primary/10 dark:text-primary sm:h-8 sm:w-8">
                      <Icon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </span>
                    <h3 className="mt-2 text-xs font-semibold text-white dark:text-foreground sm:mt-2.5 sm:text-sm">{title}</h3>
                    <p className="mt-0.5 text-[11px] text-white/70 dark:text-muted-foreground sm:text-xs">{desc}</p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
        </RevealOnScroll>
      </section>

      {/* Our Partners — admin-curated logo strip. Hidden when empty so the
          home page stays clean before any partners are added. */}
      {partners.length > 0 && (
        <section className="py-16 sm:py-20">
          <RevealOnScroll>
          <div className="mx-auto mb-8 max-w-7xl px-4 text-center sm:mb-10 sm:px-6">
            <h2 className="text-sm font-semibold uppercase tracking-[0.3em] text-foreground sm:text-base">
              Our Partners
            </h2>
          </div>
          <PartnersMarquee items={partners} />
          </RevealOnScroll>
        </section>
      )}

      {/* MyScope Organizer app promo — deliberately simple (no nested cards
          inside this one, per feedback): just a heading, description, and the
          real App Store badge asset. iOS link only for now. Sits as the last
          section before the global footer. */}
      <section>
        <RevealOnScroll>
        <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 sm:py-12">
          {/* Light mode: same brand violet block as the hero/footer/announcement
              bar (oklch(0.37 0.17 302)), so this card reads as an identity
              moment rather than a plain content card. Dark mode keeps the
              existing translucent card treatment. */}
          <div className="rounded-2xl border border-transparent bg-[oklch(0.37_0.17_302)] dark:border-border dark:bg-card/60 dark:backdrop-blur-sm p-5 sm:p-10">
            <div className="mx-auto max-w-2xl text-center">
              <Image
                src="/Images/myscope_client_splash.png"
                alt="MyScope Client"
                width={1600}
                height={1600}
                className="mx-auto mb-4 h-16 w-16 rounded-2xl shadow-lg sm:mb-5 sm:h-20 sm:w-20"
              />
              <h2 className="text-xl font-bold tracking-tight text-white dark:text-foreground sm:text-3xl">
                Manage your event with MyScope Client
              </h2>
              <p className="mt-2 text-sm text-white/80 dark:text-muted-foreground sm:mt-3 sm:text-base">
                Manage events, monitor ticket sales, track bookings, handle check-ins, and
                access real-time event insights - all from one powerful platform designed
                to simplify event management.
              </p>
              <div className="mt-5 flex flex-wrap justify-center gap-3 sm:mt-6">
                <a
                  href="https://apps.apple.com/lk/app/myscope-client/id6771127791"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Download MyScope Client on the App Store"
                >
                  <Image
                    src="/Images/appstore.png"
                    alt="Download on the App Store"
                    width={180}
                    height={63}
                    className="h-12 w-auto sm:h-14"
                  />
                </a>
                <a
                  href="https://play.google.com/store/apps/details?id=com.myscope.organizer&pcampaignid=web_share"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Get MyScope Client on Google Play"
                >
                  <Image
                    src="/Images/playstore.png"
                    alt="Get it on Google Play"
                    width={180}
                    height={63}
                    className="h-12 w-auto sm:h-14"
                  />
                </a>
              </div>
            </div>
          </div>
        </div>
        </RevealOnScroll>
      </section>
    </div>
  )
}

