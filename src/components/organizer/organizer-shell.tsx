"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname, useSearchParams } from "next/navigation"
import {
  Banknote,
  ChevronRight,
  LayoutDashboard,
  Menu,
  ShoppingBag,
  Ticket,
  UserCircle,
  X,
} from "lucide-react"
import { cn } from "@/lib/utils"
import { OrganizerTopBar } from "@/components/organizer/organizer-top-bar"

const MENU = [
  { href: "/organizer", label: "Overview", icon: LayoutDashboard },
  { href: "/organizer/events", label: "Events", icon: Ticket },
  { href: "/organizer/shop", label: "Shop", icon: ShoppingBag },
  { href: "/organizer/payouts", label: "Payouts", icon: Banknote },
  { href: "/organizer/profile", label: "Profile", icon: UserCircle },
]

// Suspense wrapper — useSearchParams() bails Next prerender otherwise. The
// fallback is invisible in practice: this hook never actually suspends on
// the client, the boundary only exists to satisfy the build-time check.
export function OrganizerShell({ children }: { children: React.ReactNode }) {
  return (
    <React.Suspense fallback={null}>
      <OrganizerShellInner>{children}</OrganizerShellInner>
    </React.Suspense>
  )
}

function OrganizerShellInner({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [mobileOpen, setMobileOpen] = React.useState(false)

  React.useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  const isActive = (href: string) =>
    href === "/organizer" ? pathname === "/organizer" : pathname.startsWith(href)

  // The single-event manage page (/organizer/events/<id>), its Edit event
  // page (/organizer/events/<id>/edit), and sub-pages that render their own
  // EventManageSidebar (currently just .../merch/new) share their own left
  // sidebar for the management tabs — showing this outer Workspace sidebar
  // there too would mean two competing rails. Scoped to exactly those
  // routes (not the /events list or /events/new).
  //
  // The standalone product edit page (/organizer/shop/<id>) is shared by
  // BOTH standalone shop products and event-linked ones — when opened via
  // an event's Shop tab link (?fromEvent=<id>), it renders its own
  // EventManageSidebar too, so this outer shell steps aside the same way.
  const isEventManagePage =
    /^\/organizer\/events\/[^/]+(\/edit|\/merch\/new)?$/.test(pathname ?? "") ||
    (/^\/organizer\/shop\/[^/]+(\/edit)?$/.test(pathname ?? "") && !!searchParams.get("fromEvent"))

  // The event-manage page owns a full-bleed, edge-to-edge sidebar (not a
  // floating card inside the padded/max-width shell like every other
  // organizer page), so it skips this wrapper's padding/gap/max-width
  // entirely and renders its own layout directly.
  if (isEventManagePage) {
    return (
      <div className="organizer-scope min-h-screen bg-background">
        <OrganizerTopBar />
        {children}
      </div>
    )
  }

  return (
    <div className="organizer-scope min-h-screen bg-background">
    <OrganizerTopBar />
    <div className="mx-auto flex w-full max-w-[1600px] gap-6 px-4 py-6 sm:px-6 sm:py-10">
          {/* Desktop sidebar */}
          <aside className="hidden w-60 shrink-0 md:block">
            <div className="sticky top-20 space-y-3">
              <div className="rounded-xl bg-card px-4 py-3 shadow-sm dark:ring-1 dark:ring-white/10">
                <div className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                  Organizer
                </div>
                <div className="text-sm font-semibold text-foreground">Workspace</div>
              </div>
              <nav className="space-y-1 rounded-xl bg-card p-2 shadow-sm dark:ring-1 dark:ring-white/10">
                {MENU.map((item) => {
                  const Icon = item.icon
                  const active = isActive(item.href)
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        active
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-muted hover:text-foreground",
                      )}
                    >
                      <Icon className="h-4 w-4" />
                      {item.label}
                      {active && <ChevronRight className="ml-auto h-3.5 w-3.5" />}
                    </Link>
                  )
                })}
              </nav>
            </div>
          </aside>

          {/* Mobile drawer */}
          <div className="md:hidden">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="fixed bottom-5 right-5 z-30 inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg"
              aria-label="Open organizer menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            {mobileOpen && (
              <div className="fixed inset-0 z-40 flex md:hidden">
                <div
                  className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                  onClick={() => setMobileOpen(false)}
                />
                <nav className="relative ml-auto flex h-full w-72 flex-col gap-1 border-l border-border bg-card p-4 shadow-xl">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-sm font-semibold text-muted-foreground">Organizer</span>
                    <button
                      type="button"
                      onClick={() => setMobileOpen(false)}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                      aria-label="Close menu"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                  {MENU.map((item) => {
                    const Icon = item.icon
                    const active = isActive(item.href)
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          "flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm font-medium",
                          active
                            ? "bg-primary/10 text-primary"
                            : "text-foreground hover:bg-muted",
                        )}
                      >
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </Link>
                    )
                  })}
                </nav>
              </div>
            )}
          </div>

      <div className="min-w-0 flex-1">{children}</div>
    </div>
    </div>
  )
}
