"use client"

import Link from "next/link"
import {
  ArrowLeft,
  BarChart2,
  Bell,
  ChevronRight,
  ClipboardList,
  Edit3,
  Mail,
  QrCode,
  Send,
  ShoppingBag,
  Tag,
  Ticket,
  Users as UsersIcon,
} from "lucide-react"
import { cn } from "@/lib/utils"

export type EventManageTab =
  | "overview"
  | "tickets"
  | "merch"
  | "attendees"
  | "checkin"
  | "scanners"
  | "promo"
  | "waitlist"
  | "comms"
  | "invite"

export const EVENT_MANAGE_TABS: Array<{ value: EventManageTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: "overview",  label: "Overview",   icon: BarChart2 },
  { value: "tickets",   label: "Tickets",    icon: Ticket },
  { value: "merch",     label: "Merch",      icon: ShoppingBag },
  { value: "attendees", label: "Attendees",  icon: UsersIcon },
  { value: "checkin",   label: "Check-in",   icon: ClipboardList },
  { value: "scanners",  label: "Scanners",   icon: QrCode },
  { value: "promo",     label: "Promos & offers", icon: Tag },
  { value: "waitlist",  label: "Waitlist",   icon: Bell },
  { value: "comms",     label: "Comms",      icon: Mail },
  { value: "invite",    label: "Invite",     icon: Send },
]

// Sidebar grouping — same 10 tabs, just organized into labeled sections.
export const EVENT_MANAGE_TAB_GROUPS: Array<{ label: string; values: EventManageTab[] }> = [
  { label: "Overview", values: ["overview"] },
  { label: "Sales", values: ["tickets", "merch", "promo", "invite"] },
  { label: "Guests", values: ["attendees", "checkin", "scanners", "waitlist"] },
  { label: "Marketing", values: ["comms"] },
]

const itemClass = (active: boolean) =>
  cn(
    "flex w-full items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm font-medium transition-colors",
    active
      ? "border-primary/40 bg-primary/10 text-primary"
      : "border-transparent text-muted-foreground hover:border-primary/30 hover:bg-primary/5 hover:text-foreground",
  )

type Props =
  | {
      mode: "manage"
      eventId: string
      activeTab: EventManageTab
      onTabChange: (tab: EventManageTab) => void
    }
  | {
      mode: "edit"
      eventId: string
    }

// Shared left rail for the event-manage dashboard and its Edit event page —
// same 9 management tabs either way, so the two screens read as one
// connected dashboard instead of Edit being a disconnected standalone page.
// In "manage" mode tab clicks flip local state (no page navigation); in
// "edit" mode they're plain links back to the manage page with that tab
// selected via a `?tab=` query param (read by the manage page on mount).
export function EventManageSidebar(props: Props) {
  const { eventId } = props

  return (
    <aside className="sticky top-16 hidden h-[calc(100vh-4rem)] w-64 shrink-0 overflow-y-auto border-r border-border/60 bg-card lg:block">
      <nav className="flex flex-col">
        <Link
          href="/organizer/events"
          className="flex items-center gap-2 border-b border-border/60 px-4 py-3 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to events
        </Link>

        <div className="space-y-4 p-3">
          {EVENT_MANAGE_TAB_GROUPS.map((group) => (
            <div key={group.label} className="space-y-1">
              <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                {group.label}
              </div>
              {group.values.map((value) => {
                const t = EVENT_MANAGE_TABS.find((x) => x.value === value)!
                const Icon = t.icon
                const active = props.mode === "manage" && props.activeTab === value

                if (props.mode === "manage") {
                  return (
                    <button
                      key={value}
                      type="button"
                      onClick={() => props.onTabChange(value)}
                      className={itemClass(active)}
                    >
                      <Icon className="h-4 w-4" />
                      {t.label}
                      {active && <ChevronRight className="ml-auto h-3.5 w-3.5" />}
                    </button>
                  )
                }

                return (
                  <Link
                    key={value}
                    href={`/organizer/events/${eventId}?tab=${value}`}
                    className={itemClass(false)}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </Link>
                )
              })}
            </div>
          ))}

          <div className="space-y-1">
            <div className="px-2 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              Settings
            </div>
            <Link
              href={`/organizer/events/${eventId}/edit`}
              className={itemClass(props.mode === "edit")}
            >
              <Edit3 className="h-4 w-4" />
              Edit event
              {props.mode === "edit" && <ChevronRight className="ml-auto h-3.5 w-3.5" />}
            </Link>
          </div>
        </div>
      </nav>
    </aside>
  )
}
