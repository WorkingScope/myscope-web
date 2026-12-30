"use client"

import * as React from "react"
import Link from "next/link"
import toast from "react-hot-toast"
import {
  AlertCircle,
  Archive,
  BarChart2,
  Calendar,
  CheckCircle,
  Clock,
  Edit3,
  FileText,
  Loader,
  MapPin,
  Plus,
  Search,
  Send,
  Ticket,
  Trash2,
  XCircle,
} from "lucide-react"
import { useOrganizerGuard } from "@/hooks/useOrganizerGuard"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ContactCollaborate } from "@/components/organizer/contact-collaborate"
import { cn } from "@/lib/utils"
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

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

type ApprovalStatus = "draft" | "pending" | "approved" | "rejected" | "cancelled"

type SeatingMode = "none" | "free" | "zoned" | "reserved"

interface EventRow {
  id: string
  title: string
  description: string | null
  category: string | null
  venue_name: string | null
  start_time: string | null
  date: string | null
  approval_status: ApprovalStatus
  rejection_reason: string | null
  created_at: string
  banner_url?: string | null
  seating_mode?: SeatingMode | null
}

const SEATING_MODE_LABEL: Record<SeatingMode, string> = {
  none: "No seating",
  free: "Free seating",
  zoned: "Zoned",
  reserved: "Reserved",
}

const STATUS_META: Record<
  ApprovalStatus,
  { label: string; variant: "default" | "warning" | "success" | "destructive" | "outline"; icon: React.ComponentType<{ className?: string }> }
> = {
  draft: { label: "Draft", variant: "outline", icon: FileText },
  pending: { label: "Under review", variant: "warning", icon: Clock },
  approved: { label: "Live", variant: "success", icon: CheckCircle },
  rejected: { label: "Rejected", variant: "destructive", icon: XCircle },
  cancelled: { label: "Cancelled", variant: "outline", icon: XCircle },
}

// "Drafts" omitted — the draft flow has been removed from the product.
// STATUS_META.draft is kept around as a fallback for any legacy draft rows
// that may still exist in the DB (the row filter below hides them from the UI).
const STATUS_FILTERS: Array<{ value: "all" | ApprovalStatus; label: string }> = [
  { value: "all", label: "All" },
  { value: "pending", label: "Pending" },
  { value: "approved", label: "Live" },
  { value: "rejected", label: "Rejected" },
]

type ViewMode = "upcoming" | "past"

export default function OrganizerEventsPage() {
  const { user, loading: authLoading } = useOrganizerGuard("/organizer/events")
  const [events, setEvents] = React.useState<EventRow[]>([])
  const [loading, setLoading] = React.useState(true)
  const [submittingId, setSubmittingId] = React.useState<string | null>(null)
  const [error, setError] = React.useState("")
  const [search, setSearch] = React.useState("")
  const [statusFilter, setStatusFilter] = React.useState<"all" | ApprovalStatus>("all")
  // Upcoming vs Past split — drives both the API `when=` query and which
  // status filter chips actually make sense (drafts can't be "past" etc.).
  const [viewMode, setViewMode] = React.useState<ViewMode>("upcoming")
  // Background count of past events so the "Past" tab has a number badge even
  // before the user clicks it. Fetched on mount alongside the upcoming list.
  const [pastCount, setPastCount] = React.useState<number | null>(null)
  // Delete-confirmation state — only ever set for cancelled events (see
  // OrganizerEventRow, which only renders the Delete button then).
  const [deleteTarget, setDeleteTarget] = React.useState<EventRow | null>(null)
  const [deleting, setDeleting] = React.useState(false)
  const [deleteError, setDeleteError] = React.useState("")

  const fetchEvents = React.useCallback(async (when: ViewMode) => {
    try {
      setLoading(true)
      setError("")
      const res = await fetch(`${API_URL}/api/organizer/events?when=${when}`, { credentials: "include" })
      const data = await res.json()
      if (data?.success) {
        setEvents(data.data?.events ?? [])
      } else {
        setError(data?.message || "Failed to load events.")
      }
    } catch {
      setError("Network error loading events.")
    } finally {
      setLoading(false)
    }
  }, [])

  // Refetch whenever the user toggles between Upcoming and Past.
  React.useEffect(() => {
    if (user && ["organizer", "superadmin"].includes(user.role || "")) {
      fetchEvents(viewMode)
    }
  }, [user, fetchEvents, viewMode])

  // Background count for the "Past" badge so it's never blank on first visit.
  React.useEffect(() => {
    if (!user || !["organizer", "superadmin"].includes(user.role || "")) return
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`${API_URL}/api/organizer/events?when=past`, { credentials: "include" })
        const data = await res.json()
        if (!cancelled && data?.success) {
          setPastCount((data.data?.events ?? []).length)
        }
      } catch { /* badge is best-effort */ }
    })()
    return () => { cancelled = true }
  }, [user])

  const handleSubmit = async (id: string) => {
    if (!confirm("Submit this event for admin review? You won't be able to edit it while pending.")) return
    setSubmittingId(id)
    try {
      const res = await fetch(`${API_URL}/api/organizer/events/${id}/submit`, {
        method: "POST",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        await fetchEvents(viewMode)
      } else {
        toast.error(data?.message || "Failed to submit.")
      }
    } finally {
      setSubmittingId(null)
    }
  }

  const handleDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    setDeleteError("")
    try {
      const res = await fetch(`${API_URL}/api/organizer/events/${deleteTarget.id}`, {
        method: "DELETE",
        credentials: "include",
      })
      const data = await res.json()
      if (data?.success) {
        setDeleteTarget(null)
        toast.success("Event deleted.")
        await fetchEvents(viewMode)
      } else {
        setDeleteError(data?.message || "Failed to delete event.")
      }
    } catch {
      setDeleteError("Network error.")
    } finally {
      setDeleting(false)
    }
  }

  // Hide legacy draft rows — the draft feature is gone, so showing them in
  // the list would be confusing (they aren't editable through the new flow).
  const visibleEvents = React.useMemo(
    () => events.filter((e) => e.approval_status !== "draft"),
    [events],
  )

  const filtered = React.useMemo(() => {
    return visibleEvents.filter((e) => {
      if (statusFilter !== "all" && e.approval_status !== statusFilter) return false
      if (search.trim()) {
        const q = search.toLowerCase()
        return (
          e.title?.toLowerCase().includes(q) ||
          e.venue_name?.toLowerCase().includes(q) ||
          e.category?.toLowerCase().includes(q)
        )
      }
      return true
    })
  }, [visibleEvents, statusFilter, search])

  // Counts per status for the filter tabs — sourced from the post-draft-filter
  // list so "All" doesn't include hidden drafts.
  const counts = React.useMemo(() => {
    const c: Record<string, number> = { all: visibleEvents.length }
    for (const e of visibleEvents) c[e.approval_status] = (c[e.approval_status] ?? 0) + 1
    return c
  }, [visibleEvents])

  if (authLoading || loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">My events</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {viewMode === "past"
              ? "Events that have already happened. Hidden from public listings but available here for analytics and reuse."
              : "Submitted events go to admin review. Approved events show up on MyScope."}
          </p>
        </div>
        <Button asChild>
          <Link href="/organizer/events/create">
            <Plus /> Create event
          </Link>
        </Button>
      </div>

      {/* Toolbar — view toggle + search on one row, status filters as a
          distinct second row. Split into two clearly separated groups
          (rather than one dense panel) so each control reads at a glance. */}
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Upcoming / Past toggle — drives the API call. "Past" hides events
              that have already happened from public listings but keeps them
              here so organizers can pull analytics, reuse templates, or re-list. */}
          <div className="inline-flex shrink-0 rounded-lg bg-muted p-1">
            <button
              type="button"
              onClick={() => {
                setViewMode("upcoming")
                setStatusFilter("all")
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                viewMode === "upcoming"
                  ? "bg-card text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Calendar className="h-3.5 w-3.5" />
              Upcoming
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode("past")
                setStatusFilter("all")
              }}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-sm font-medium transition-colors",
                viewMode === "past"
                  ? "bg-card text-primary shadow-sm"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Archive className="h-3.5 w-3.5" />
              Past events
              {pastCount !== null && pastCount > 0 && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                    viewMode === "past" ? "bg-primary/15 text-primary" : "bg-background text-muted-foreground",
                  )}
                >
                  {pastCount}
                </span>
              )}
            </button>
          </div>

          {/* Search */}
          <div className="relative sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              placeholder="Search your events…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:outline-none focus:ring-2 focus:ring-primary/40"
            />
          </div>
        </div>

        {/* Status filters — only meaningful for upcoming events. For past
            events everything is by definition "Live" (otherwise it wouldn't
            have run), so the filter row would just be noise. A real
            segmented control (one active pill, not two overlapping "active"
            treatments) with the count folded into the label instead of a
            separate competing badge. */}
        {viewMode === "upcoming" && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
            <span className="mr-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Status
            </span>
            {STATUS_FILTERS.map((f) => {
              const active = statusFilter === f.value
              const n = counts[f.value] ?? 0
              return (
                <button
                  key={f.value}
                  type="button"
                  onClick={() => setStatusFilter(f.value)}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "bg-muted text-muted-foreground hover:bg-muted/70 hover:text-foreground",
                  )}
                >
                  {f.label}
                  <span className={cn("ml-1.5 tabular-nums", active ? "text-primary-foreground/70" : "text-muted-foreground/70")}>
                    {n}
                  </span>
                </button>
              )
            })}
          </div>
        )}
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <EmptyState hasFilters={statusFilter !== "all" || !!search} viewMode={viewMode} />
      ) : (
        <ul className="space-y-3">
          {filtered.map((event) => (
            <OrganizerEventRow
              key={event.id}
              event={event}
              submitting={submittingId === event.id}
              onSubmit={() => handleSubmit(event.id)}
              onDelete={() => {
                setDeleteError("")
                setDeleteTarget(event)
              }}
            />
          ))}
        </ul>
      )}

      {/* Delete-cancelled-event confirmation */}
      <AlertDialog open={deleteTarget !== null} onOpenChange={(open) => { if (!open && !deleting) setDeleteTarget(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this event?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && (
                <>
                  You&rsquo;re about to permanently delete <span className="font-medium text-foreground">&ldquo;{deleteTarget.title}&rdquo;</span>.
                  This can&rsquo;t be undone.
                </>
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {deleteError && (
            <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{deleteError}</span>
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting} onClick={() => setDeleteTarget(null)}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deleting}
              onClick={(e) => { e.preventDefault(); handleDelete() }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? <Loader className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Delete event
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function OrganizerEventRow({
  event,
  onSubmit,
  submitting,
  onDelete,
}: {
  event: EventRow
  onSubmit: () => void
  submitting: boolean
  onDelete: () => void
}) {
  const meta = STATUS_META[event.approval_status] ?? STATUS_META.draft
  const Icon = meta.icon
  const when = event.start_time || event.date
  const dateObj = when ? new Date(when) : null
  // Pending events are still editable (organizer fixes typos before review) but
  // shouldn't expose the Manage dashboard or a re-submit action.
  const canEdit =
    event.approval_status === "draft" ||
    event.approval_status === "rejected" ||
    event.approval_status === "pending"
  const canSubmit = event.approval_status === "draft" || event.approval_status === "rejected"

  return (
    <li className="overflow-hidden rounded-xl border border-border bg-card shadow-sm transition-shadow hover:shadow-md">
      <div className="flex flex-col gap-0 sm:flex-row">
        {/* Banner thumbnail — no overlaid badge. Status lives in the content
            header instead, where it's legible against every banner image
            (an overlaid badge was unreadable against busy/dark artwork). */}
        <div className="aspect-21/9 w-full shrink-0 overflow-hidden bg-muted sm:aspect-auto sm:h-auto sm:w-48">
          {event.banner_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={event.banner_url}
              alt=""
              className="h-full w-full object-cover"
              onError={(e) => ((e.target as HTMLImageElement).style.display = "none")}
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-linear-to-br from-primary/15 via-primary/5 to-secondary text-primary/60">
              <Ticket className="h-8 w-8" />
            </div>
          )}
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col gap-3 p-4 sm:py-5 sm:pr-5">
          {/* Header: status leads (it's the single most important fact about
              this row), title follows at a clear, larger weight. Category /
              seating-mode tags move to their own row below so they never
              compete with the title for space. */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-2">
              <Badge variant={meta.variant}>
                <Icon className="h-3 w-3" />
                {meta.label}
              </Badge>
              {(event.category || (event.seating_mode && event.seating_mode !== "none")) && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {event.category && (
                    <Badge variant="outline" className="capitalize">
                      {event.category}
                    </Badge>
                  )}
                  {event.seating_mode && event.seating_mode !== "none" && (
                    <Badge variant="outline">
                      {SEATING_MODE_LABEL[event.seating_mode]}
                    </Badge>
                  )}
                </div>
              )}
            </div>
            <h3 className="text-lg font-semibold leading-tight text-foreground">
              {event.title}
            </h3>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-sm text-muted-foreground">
            {dateObj && (
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-4 w-4" />
                {dateObj.toLocaleString("en-US", {
                  month: "short",
                  day: "numeric",
                  year: "numeric",
                  hour: "numeric",
                  minute: "2-digit",
                })}
              </span>
            )}
            {event.venue_name && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" />
                {event.venue_name}
              </span>
            )}
          </div>

          {event.approval_status === "rejected" && event.rejection_reason && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
              <span className="font-semibold">Rejection reason: </span>
              {event.rejection_reason}
            </div>
          )}

          {event.approval_status === "pending" && (
            <ContactCollaborate
              variant="small"
              eventTitle={event.title}
              subtitle="While your event is under review, chat with us on WhatsApp for further process of your event."
            />
          )}

          {/* Actions — Manage is the primary action for live events (solid
              button); Edit/Delete are secondary (outline). Separated from the
              content above by a hairline so the row reads as a distinct
              footer instead of just more stacked text. */}
          <div className="mt-auto flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
            {/* "Manage" opens the per-event control page (analytics + tickets +
                attendees + promo + waitlist + comms in one). Hidden for draft
                and pending events — there's nothing to manage until an event is
                live, so those only get Edit/Delete. */}
            {event.approval_status !== "draft" && event.approval_status !== "pending" && (
              <Button asChild size="sm">
                <Link href={`/organizer/events/${event.id}`}>
                  <BarChart2 /> Manage
                </Link>
              </Button>
            )}
            {canEdit && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/organizer/events/${event.id}/edit`}>
                  <Edit3 /> Edit
                </Link>
              </Button>
            )}
            {canSubmit && (
              <Button size="sm" onClick={onSubmit} disabled={submitting}>
                {submitting ? <Loader className="animate-spin" /> : <Send />}
                Submit for review
              </Button>
            )}
            {event.approval_status === "cancelled" && (
              <Button
                variant="outline"
                size="sm"
                onClick={onDelete}
                className="hover:bg-destructive/10 hover:text-destructive"
              >
                <Trash2 /> Delete
              </Button>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}

function EmptyState({ hasFilters, viewMode }: { hasFilters: boolean; viewMode: ViewMode }) {
  if (viewMode === "past") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/40 p-12 text-center">
        <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Archive className="h-5 w-5" />
        </span>
        <h3 className="text-base font-semibold text-foreground">
          {hasFilters ? "No past events match your search" : "No past events yet"}
        </h3>
        <p className="max-w-sm text-sm text-muted-foreground">
          {hasFilters
            ? "Try clearing the search."
            : "Events you've hosted will land here once their date passes."}
        </p>
      </div>
    )
  }
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-border bg-card/40 p-12 text-center">
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Ticket className="h-5 w-5" />
      </span>
      <h3 className="text-base font-semibold text-foreground">
        {hasFilters ? "No events match your filters" : "No events yet"}
      </h3>
      <p className="max-w-sm text-sm text-muted-foreground">
        {hasFilters
          ? "Try clearing the search or switching tabs."
          : "Create your first event and submit it for review."}
      </p>
      <Button asChild className="mt-2">
        <Link href="/organizer/events/create">
          <Plus /> Create event
        </Link>
      </Button>
    </div>
  )
}
