"use client"

import * as React from "react"

/**
 * Cloudflare Turnstile widget. Renders the challenge and hands the parent a
 * one-time token via `onVerify`, to be sent to the backend (which verifies it
 * server-side via siteverify). Used in front of payment initialization to stop
 * automated card-testing bots.
 *
 * Progressive rollout: if NEXT_PUBLIC_TURNSTILE_SITE_KEY is unset, this renders
 * nothing and never calls onVerify — the backend verifier also skips when its
 * secret is unset, so checkout keeps working until BOTH env vars are set.
 *
 * ACTIVATION ORDER MATTERS: set NEXT_PUBLIC_TURNSTILE_SITE_KEY (web) and deploy
 * FIRST, then set TURNSTILE_SECRET_KEY (api). If the API secret is enforced
 * while the web key is still missing, no token is sent and checkout 403s.
 */

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || ""
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"

// Module-level loader so the script is injected at most once per page.
let scriptPromise: Promise<void> | null = null
function loadTurnstileScript(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve()
  if (window.turnstile) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script")
    s.src = SCRIPT_SRC
    s.async = true
    s.defer = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error("Failed to load Turnstile"))
    document.head.appendChild(s)
  })
  return scriptPromise
}

// Whether Turnstile is configured on the web side — lets parents gate the Pay
// button on token readiness only when the widget is actually active.
export const turnstileConfigured = SITE_KEY.length > 0

interface TurnstileWidgetProps {
  onVerify: (token: string) => void
  onExpire?: () => void
  className?: string
}

export function TurnstileWidget({ onVerify, onExpire, className }: TurnstileWidgetProps) {
  const containerRef = React.useRef<HTMLDivElement>(null)
  const widgetIdRef = React.useRef<string | null>(null)
  // Keep the latest callbacks without re-running the render effect.
  const cbRef = React.useRef({ onVerify, onExpire })
  cbRef.current = { onVerify, onExpire }

  React.useEffect(() => {
    if (!turnstileConfigured) return
    let cancelled = false

    loadTurnstileScript()
      .then(() => {
        if (cancelled || !containerRef.current || !window.turnstile) return
        widgetIdRef.current = window.turnstile.render(containerRef.current, {
          sitekey: SITE_KEY,
          callback: (token: string) => cbRef.current.onVerify(token),
          "expired-callback": () => {
            cbRef.current.onVerify("")
            cbRef.current.onExpire?.()
          },
          "error-callback": () => cbRef.current.onVerify(""),
        })
      })
      .catch(() => {
        /* script load failed — token stays empty; backend decides fail policy */
      })

    return () => {
      cancelled = true
      if (widgetIdRef.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetIdRef.current)
        } catch {
          /* already gone */
        }
        widgetIdRef.current = null
      }
    }
  }, [])

  if (!turnstileConfigured) return null
  return <div ref={containerRef} className={className} />
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        el: HTMLElement,
        opts: {
          sitekey: string
          callback?: (token: string) => void
          "expired-callback"?: () => void
          "error-callback"?: () => void
        },
      ) => string
      remove: (id: string) => void
      reset: (id?: string) => void
    }
  }
}
