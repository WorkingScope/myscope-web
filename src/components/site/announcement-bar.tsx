// Short promo/info messages shown in the moving top bar (above the navbar).
// Keep them brief — they scroll continuously.
const MESSAGES = [
  "Discover live events across Sri Lanka",
  "Entertain In A Perfect Scope",
  "Concerts · Theatre · Sports · and more",
  "Are you an organizer? Sell tickets on MyScope",
]

// Auto-scrolling announcement strip above the navbar. The track renders the
// messages twice and translates -50% (see --animate-marquee in globals.css),
// so it loops seamlessly. Pauses on hover; respects prefers-reduced-motion.
//
// Light mode: a dark-violet bar with white text. Dark mode: flips to a light
// bar (bg-foreground) with dark-violet letters. The violet hue (~302) reads as
// a true violet rather than blue.
export function AnnouncementBar() {
  return (
    <div className="w-full overflow-hidden bg-[oklch(0.37_0.17_302)] text-white dark:bg-foreground dark:text-[oklch(0.33_0.16_302)]">
      <div className="flex w-max animate-marquee whitespace-nowrap py-2.5 hover:paused">
        {/* Two identical sets back-to-back for the seamless -50% loop. */}
        {[0, 1].map((copy) => (
          <div key={copy} className="flex shrink-0 items-center" aria-hidden={copy === 1 || undefined}>
            {MESSAGES.map((msg, i) => (
              <span key={`${copy}-${i}`} className="flex items-center">
                <span className="text-[11px] leading-relaxed font-semibold uppercase tracking-wider sm:text-xs">
                  {msg}
                </span>
                <span className="mx-5 opacity-50" aria-hidden>
                  &bull;
                </span>
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  )
}
