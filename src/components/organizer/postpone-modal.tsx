"use client"

import * as React from "react"
import { CalendarClock, Loader, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"

// Postpone modal. Two modes: keep selling (still buyable, shown as postponed)
// or stop sales (not buyable). A new date is optional — omit it to postpone with
// the date "to be announced". Existing tickets stay valid either way.
export function PostponeModal({
  eventId,
  onClose,
  onDone,
}: {
  eventId: string
  onClose: () => void
  // queued=true when the backend returned 202 (organizer hit; admin must
  // approve before the postpone actually applies).
  onDone: (message: string, queued: boolean) => void
}) {
  const [start, setStart] = React.useState("")
  const [reason, setReason] = React.useState("")
  const [notify, setNotify] = React.useState(true)
  const [closeSales, setCloseSales] = React.useState(false)
  const [busy, setBusy] = React.useState(false)
  const [err, setErr] = React.useState("")

  const submit = async () => {
    setBusy(true)
    setErr("")
    try {
      const res = await fetch(`${API_URL}/api/organizer/events/${eventId}/postpone`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          new_start_time: start || undefined,
          reason: reason.trim() || undefined,
          notify,
          close_sales: closeSales,
        }),
      })
      const body = await res.json()
      if (!body?.success) {
        setErr(body?.message || "Failed to postpone.")
        return
      }
      onDone(body.message || "Event postponed.", body.queued === true)
    } catch {
      setErr("Network error.")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={() => !busy && onClose()}
    >
      <div
        className="w-full max-w-md rounded-2xl bg-card dark:ring-1 dark:ring-white/10 p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-foreground">Postpone event</h2>
            <p className="mt-0.5 text-xs text-muted-foreground">
              Mark this event as postponed. Existing tickets stay valid.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="rounded p-1 text-muted-foreground hover:bg-muted"
            aria-label="Close"
          >
            <XCircle className="h-5 w-5" />
          </button>
        </div>

        {err && (
          <div className="mb-3 rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {err}
          </div>
        )}

        <div className="space-y-4">
          {/* Sales mode */}
          <div>
            <span className="mb-1.5 block text-sm font-medium text-foreground">While postponed</span>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setCloseSales(false)}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  !closeSales
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border hover:border-primary/40 hover:bg-muted/40",
                )}
              >
                <span className="block text-sm font-semibold text-foreground">Keep selling tickets</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">Buyers can still book for the new date.</span>
              </button>
              <button
                type="button"
                onClick={() => setCloseSales(true)}
                className={cn(
                  "rounded-lg border p-3 text-left transition-colors",
                  closeSales
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                    : "border-border hover:border-primary/40 hover:bg-muted/40",
                )}
              >
                <span className="block text-sm font-semibold text-foreground">Stop ticket sales</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">Tickets can&rsquo;t be bought for now.</span>
              </button>
            </div>
          </div>

          {/* New date — optional */}
          <div>
            <label htmlFor="postpone-start" className="mb-1.5 block text-sm font-medium text-foreground">
              New date <span className="text-muted-foreground">(optional)</span>
            </label>
            <Input
              id="postpone-start"
              type="datetime-local"
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              Leave empty to postpone with the new date announced later.
            </p>
          </div>

          {/* Reason */}
          <div>
            <label htmlFor="postpone-reason" className="mb-1.5 block text-sm font-medium text-foreground">
              Reason <span className="text-muted-foreground">(optional)</span>
            </label>
            <p className="mb-1.5 text-xs text-muted-foreground">
              This message is included in the email and SMS sent to confirmed attendees, so please
              word it formally and clearly.
            </p>
            <textarea
              id="postpone-reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
              maxLength={500}
              placeholder="e.g. Due to adverse weather, the event has been rescheduled for everyone's safety."
              className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/40 focus-visible:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={notify}
              onChange={(e) => setNotify(e.target.checked)}
              className="h-4 w-4 rounded border-border"
            />
            Notify confirmed attendees by email &amp; SMS
          </label>
        </div>

        <div className="mt-6 flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" onClick={submit} disabled={busy}>
            {busy ? <Loader className="animate-spin" /> : <CalendarClock />}
            {busy ? "Postponing…" : "Postpone event"}
          </Button>
        </div>
      </div>
    </div>
  )
}
