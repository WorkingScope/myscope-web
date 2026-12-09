"use client"

import * as React from "react"
import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { DropdownMenu } from "radix-ui"

import {
  Calendar,
  ChevronDown,
  LogOut,
  ShoppingBag,
  User,
} from "lucide-react"
import { useAuth } from "@/context/AuthContext"
import { useTheme } from "@/components/theme/theme-provider"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export function SiteHeader() {
  const { user, logout } = useAuth()
  const router = useRouter()

  // Separate logo art per theme (drawn for each background specifically,
  // not just a recolor) — default to the light logo before mount so SSR and
  // the first client render match; ThemeToggle uses the same guard pattern.
  const { resolvedTheme } = useTheme()
  const [mounted, setMounted] = React.useState(false)
  React.useEffect(() => setMounted(true), [])
  const logoSrc =
    mounted && resolvedTheme === "dark"
      ? "/Images/navbar_logo_dark.png"
      : "/Images/navbar_logo_light.png"

  const handleLogout = () => {
    logout()
    router.push("/")
  }

  return (
    <>
    {/* Transparent header, not sticky — scrolls away with the page instead
        of staying pinned, matching the reference's top-of-hero overlay. */}
    <header className="relative z-10 w-full">
      <div className="mx-auto max-w-7xl px-1 sm:px-2">
        <div className="flex h-24 items-center gap-1.5 sm:gap-2">
        {/* Brand */}
        <Link href="/" className="flex shrink-0 items-center" aria-label="MyScope home">
          <Image
            src={logoSrc}
            alt="MyScope"
            width={275}
            height={80}
            className="h-28 w-auto"
            style={{ width: "auto" }}
            priority
          />
        </Link>

        {/* Right cluster — account dropdown / sign-in button, same on every
            screen size. No separate mobile drawer: there was nothing in it
            that isn't already here (nav links were already gone, search was
            removed, and these same account actions were duplicated there). */}
        <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
          {user ? (
            // Radix owns the a11y: roving focus, escape, outside-click, aria wiring.
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="group inline-flex items-center gap-2 rounded-full py-1 pl-1 pr-2 text-sm transition-colors hover:bg-muted data-[state=open]:bg-muted dark:hover:bg-primary-foreground/10 dark:data-[state=open]:bg-primary-foreground/10"
                >
                  <Avatar user={user} className="h-7 w-7 text-xs dark:bg-primary-foreground/20 dark:text-primary-foreground" />
                  <span className="hidden text-sm font-medium sm:inline">{user.name?.split(" ")[0]}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 group-data-[state=open]:rotate-180 dark:text-primary-foreground/70" />
                </button>
              </DropdownMenu.Trigger>

              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={10}
                  // Digital Ceylon's dark-section card treatment: flat
                  // glass surface (border + low-opacity fill, no heavy
                  // shadow) with items that shift border/bg colour on
                  // hover instead of a solid highlight fill.
                  className="z-50 w-60 origin-[var(--radix-dropdown-menu-content-transform-origin)] overflow-hidden rounded-2xl border border-border/60 bg-popover p-2 text-popover-foreground data-[state=closed]:animate-out data-[state=open]:animate-in data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-1 dark:border-white/10 dark:bg-[#15111f]"
                >
                  <div className="flex items-center gap-3 px-2 py-3">
                    <Avatar user={user} className="h-9 w-9 text-sm" />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-medium">{user.name}</div>
                      <div className="truncate text-xs text-muted-foreground">{user.email}</div>
                    </div>
                  </div>
                  <DropdownMenu.Separator className="my-1 h-px bg-border/60 dark:bg-white/10" />
                  <MenuItem href="/dashboard" icon={Calendar}>My Events</MenuItem>
                  <MenuItem href="/shop/orders" icon={ShoppingBag}>My Orders</MenuItem>
                  <MenuItem href="/dashboard/profile" icon={User}>Profile</MenuItem>
                  <DropdownMenu.Separator className="my-1 h-px bg-border/60 dark:bg-white/10" />
                  <DropdownMenu.Item
                    onSelect={handleLogout}
                    className="flex cursor-pointer items-center gap-2 rounded-lg border border-transparent px-2.5 py-2 text-sm text-destructive outline-none transition-colors data-[highlighted]:border-destructive/30 data-[highlighted]:bg-destructive/5"
                  >
                    <LogOut className="h-4 w-4" />
                    Sign out
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : (
            <Button
              asChild
              className="rounded-full dark:bg-primary-foreground dark:text-[#401268] dark:hover:bg-primary-foreground/90"
            >
              <Link href="/auth/login">Sign in</Link>
            </Button>
          )}
        </div>
      </div>
      </div>
    </header>
    </>
  )
}

// Shared avatar chip — profile image when present, otherwise the first
// initial on the brand-tint disc. Sized by the caller via `className`.
function Avatar({
  user,
  className,
}: {
  user: { name?: string | null; profileImage?: string | null }
  className?: string
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary/10 font-semibold text-primary",
        className,
      )}
    >
      {user.profileImage ? (
        <Image
          src={user.profileImage}
          alt={user.name ?? "User"}
          width={40}
          height={40}
          className="h-full w-full object-cover"
        />
      ) : (
        <span>{user.name?.charAt(0).toUpperCase() ?? "U"}</span>
      )}
    </span>
  )
}

function MenuItem({
  href,
  icon: Icon,
  children,
}: {
  href: string
  icon: React.ComponentType<{ className?: string }>
  children: React.ReactNode
}) {
  return (
    <DropdownMenu.Item asChild>
      <Link
        href={href}
        className="flex cursor-pointer items-center gap-2 rounded-lg border border-transparent px-2.5 py-2 text-sm text-foreground outline-none transition-colors data-[highlighted]:border-primary/30 data-[highlighted]:bg-primary/5"
      >
        <Icon className="h-4 w-4 text-muted-foreground" />
        {children}
      </Link>
    </DropdownMenu.Item>
  )
}
