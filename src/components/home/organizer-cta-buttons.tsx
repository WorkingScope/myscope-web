"use client"

import Link from "next/link"
import { useAuth } from "@/context/AuthContext"
import { Button } from "@/components/ui/button"

// "Organizer dashboard" only makes sense for a signed-in organizer — everyone
// else (logged out, or a regular attendee) only sees "Start hosting".
export function OrganizerCtaButtons() {
  const { user } = useAuth()
  const isOrganizer = user?.role === "organizer"

  return (
    <div className="mt-4 flex flex-col gap-2 sm:mt-6 sm:flex-row sm:gap-3">
      <Button
        asChild
        size="lg"
        className="w-full bg-white text-[oklch(0.37_0.17_302)] hover:bg-white/90 dark:bg-primary dark:text-primary-foreground dark:hover:bg-primary/80 sm:w-auto"
      >
        <Link href="/become-organizer">Start hosting</Link>
      </Button>
      {isOrganizer && (
        <Button
          asChild
          size="lg"
          variant="ghost"
          className="w-full text-white hover:bg-white/10 hover:text-white dark:text-foreground dark:hover:bg-muted dark:hover:text-foreground sm:w-auto"
        >
          <a href="https://organizer.myscope.lk" target="_blank" rel="noopener noreferrer">
            Organizer dashboard
          </a>
        </Button>
      )}
    </div>
  )
}
