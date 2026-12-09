import Image from "next/image"

// Static hero — headline over a background photo.
// hero-bg.webp is a compressed (~60KB) copy of the original Hero.png
// (~1.6MB) so the LCP image stays light; next/image further resizes/
// re-encodes per device on top of that.
export function HeroBanner() {
  return (
    // -mt-24 pulls this section up underneath the (transparent) header so
    // the background image spreads behind the nav bar too, instead of
    // stopping where the hero starts. z-0 + header's z-10 keep the
    // header's logo/sign-in clickable and on top.
    <section className="relative isolate z-0 -mt-24 overflow-hidden text-white">
        <Image
          src="/Images/hero-bg.webp"
          alt=""
          fill
          priority
          sizes="100vw"
          className="object-cover"
        />
        {/* Dark gradient over the photo so the headline stays legible. */}
        <div className="absolute inset-0 bg-linear-to-b from-black/70 via-black/55 to-[oklch(0.37_0.17_302)]/90" />

        {/* Thin glowing curved line sitting exactly on the section's own
            bottom pixel row (absolute bottom-0, same box as the Image
            above) — a stroke, not a filled shape, so it reads as a subtle
            accent on the hero's actual edge rather than a hard cut. */}
        <svg
          className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 w-full translate-y-1/2 sm:h-8"
          viewBox="0 0 1440 32"
          preserveAspectRatio="none"
          aria-hidden
        >
          <defs>
            <linearGradient id="hero-divider" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="oklch(0.78 0.14 320)" stopOpacity="0" />
              <stop offset="50%" stopColor="oklch(0.78 0.14 320)" stopOpacity="1" />
              <stop offset="100%" stopColor="oklch(0.78 0.14 320)" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            d="M0,16 Q720,0 1440,16"
            fill="none"
            stroke="url(#hero-divider)"
            strokeWidth="3"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            style={{ filter: "drop-shadow(0 0 10px oklch(0.78 0.14 320 / 0.8))" }}
          />
        </svg>

        <div className="relative mx-auto flex max-w-3xl flex-col items-center justify-center px-4 pb-24 pt-32 text-center sm:px-6 sm:pb-32 sm:pt-[calc(6rem+2.5rem)] lg:pb-40 lg:pt-36">
          <h1 className="text-balance text-3xl font-bold leading-[1.1] tracking-[-0.02em] text-white sm:text-4xl lg:text-5xl">
            Discover What&apos;s Happening
          </h1>
          <p className="mt-3 max-w-md text-pretty text-sm leading-relaxed text-white/80 sm:mt-4 sm:text-base">
            Bring entertainment into Your Scope
          </p>
        </div>
      </section>
  )
}
