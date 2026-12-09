"use client"

import Link from "next/link"
import { useAuth } from "@/context/AuthContext"

// Swaps between "Become an organizer" and "Organizer dashboard" depending on
// whether the signed-in user already has organizer access — there's no point
// pitching the application flow to someone who already has the role.
// A standalone client component (not the whole SiteFooter) so the rest of
// the footer, including the copyright line, stays a server-rendered static
// node — see site-chrome.tsx for why that distinction matters here.
export function OrganizerFooterLink() {
  const { user } = useAuth()
  const isOrganizer = user?.role === "organizer" || user?.role === "superadmin"

  if (isOrganizer) {
    return (
      <a
        href="https://organizer.myscope.lk"
        target="_blank"
        rel="noopener noreferrer"
        className="text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        Organizer dashboard
      </a>
    )
  }

  return (
    <Link
      href="/become-organizer"
      className="text-sm text-muted-foreground transition-colors hover:text-foreground"
    >
      Become an organizer
    </Link>
  )
}
