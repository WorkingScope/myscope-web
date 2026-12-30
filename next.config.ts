import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs";

const nextConfig: NextConfig = {
  // Minimal, self-contained server bundle — this app is self-hosted on a
  // VPS behind Nginx (not Vercel), so `next start`'s full node_modules tree
  // isn't needed; PM2 runs the standalone server.js instead.
  output: "standalone",
  reactCompiler: true,
  // Drops the "X-Powered-By: Next.js" response header — free framework
  // fingerprinting for an attacker, no upside for anyone else.
  poweredByHeader: false,
  images: {
    remotePatterns: [
      // Google profile pictures
      { protocol: "https", hostname: "lh3.googleusercontent.com" },
      // Cloudflare R2 (event banners, avatars, etc.) — replaces Supabase
      // Storage, which this app no longer talks to.
      { protocol: "https", hostname: "cdn.myscope.lk" },
    ],
  },
  async headers() {
    // Content-Security-Policy — REPORT-ONLY for now (Content-Security-Policy-
    // Report-Only), deliberately NOT enforced yet. This app has real, hard-to-
    // fully-audit-from-code integrations that a wrong/strict CSP could break
    // silently in production: Google Identity Services (OAuth popup/script),
    // the Koko BNPL checkout (a real <form> POST to a hosted domain, which
    // IS governed by `form-action` — unlike Dialog's plain
    // `window.location.href` redirect in src/lib/dialogCheckout.ts, which
    // CSP doesn't restrict at all), Sentry error reporting, and the YouTube-
    // nocookie trailer embed. Report-Only mode logs violations to the
    // browser console / a report endpoint without blocking anything, so this
    // is zero functional risk — it exists to gather real violation data
    // before anyone flips this to an enforced `Content-Security-Policy`
    // header. Review DevTools console reports across the Google-login flow,
    // an event checkout (both Dialog and Koko), and a trailer-embed page
    // before ever enforcing.
    const csp = [
      "default-src 'self'",
      // 'unsafe-inline' is required because Next.js App Router ships its own
      // inline hydration/RSC scripts without a nonce wired up here (that
      // would need middleware changes — a separate, larger follow-up).
      "script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      "connect-src 'self' https://api.myscope.lk https://o4511461186732032.ingest.us.sentry.io https://accounts.google.com",
      "frame-src https://www.youtube-nocookie.com https://accounts.google.com",
      // Koko's hosted checkout domain isn't in client code (the backend
      // returns it dynamically) — left unscoped here deliberately so
      // Report-Only surfaces the real domain in violation reports instead of
      // guessing; add it before ever enforcing.
      "form-action 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "frame-ancestors 'none'",
      // Routes violations to the backend so they land in the Security Center
      // event log instead of only ever showing up in a visitor's own
      // devtools console. See myscope-api/routes/cspReport.js. NEXT_PUBLIC_API_URL
      // is inconsistent across apps about whether it already includes a
      // trailing /api (myscope-admin's does, myscope-web's doesn't) — strip
      // it first so this never double-appends.
      `report-uri ${(process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/api\/?$/, '')}/api/csp-report`,
    ].join('; ');

    return [
      {
        source: "/:path*",
        headers: [
          // Vercel already sends a baseline HSTS header; this is the same
          // directive made explicit in code (not dependent on platform
          // defaults) plus includeSubDomains/preload, which Vercel's own
          // default doesn't add.
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          // No legitimate reason for any page here to render inside another
          // site's iframe (no embed/widget feature exists).
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Opt out of browser features this app never uses, rather than
          // leaving every permission at its (permissive) default.
          // camera=(self), not camera=() — src/app/scanner/page.tsx uses
          // getUserMedia (via html5-qrcode) for QR scanning.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=()" },
          { key: "Content-Security-Policy-Report-Only", value: csp },
        ],
      },
    ];
  },
};

// Sentry build-time wrapper. Uploads source maps so production stack traces
// resolve to readable file:line numbers, then strips the maps from the
// shipped bundle. Source-map upload only runs when SENTRY_AUTH_TOKEN is set
// (Vercel build env); local `next build` is a no-op for that step.
export default withSentryConfig(nextConfig, {
  // Org + project read from env so rotating Sentry slugs (or copying this
  // file to another app) doesn't require a code change. The wizard hardcodes
  // these — we don't.
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,

  // Suppress upload chatter outside CI; failures still surface.
  silent: !process.env.CI,

  // Upload an extra slice of source maps (Next's _next/static chunks that
  // ship to clients). Adds ~10s to the build but means hover-on-trace in
  // Sentry shows your source lines, not minified bundles. Worth it.
  widenClientFileUpload: true,

  // tunnelRoute was previously "/monitoring" to route browser events through
  // our domain (dodge ad blockers). DISABLED because the generated route
  // handler was returning 404 in production (x-matched-path: /404) — meaning
  // events were being POSTed into a Next.js 404 page and silently lost. With
  // tunnelRoute off, the SDK ships events directly to o4511461186732032.
  // ingest.us.sentry.io which is well-known and works without the proxy.
  // Re-enable once the tunnel route generation works (likely needs a
  // matching middleware.ts allowlist).
  // tunnelRoute: "/monitoring",

  // Upload then delete source maps so they aren't shipped to browsers.
  sourcemaps: { disable: false, deleteSourcemapsAfterUpload: true },

  webpack: {
    // We have no Vercel Cron Monitors; off keeps the webpack pass lean.
    automaticVercelMonitors: false,

    // Strip Sentry's internal debug `logger.*` calls at build time — shaves
    // a few KB off the client bundle.
    treeshake: {
      removeDebugLogging: true,
    },
  },
});
