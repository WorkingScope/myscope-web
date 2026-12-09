import { Search, ShieldCheck, Ticket } from "lucide-react"

const STEPS = [
  {
    icon: Search,
    title: "Find your event",
    desc: "Browse concerts, theatre, sports, and more happening across Sri Lanka.",
  },
  {
    icon: ShieldCheck,
    title: "Book securely",
    desc: "Pick your tickets and pay safely with your card or mobile wallet.",
  },
  {
    icon: Ticket,
    title: "Get your e-ticket",
    desc: "Your ticket lands instantly - just show the QR code at the door.",
  },
]

export function HowItWorks() {
  return (
    <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="mb-6 text-center sm:mb-8">
        <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          How MyScope.lk Works
        </h2>
      </div>

      {/* Horizontally scrollable on mobile (snap-x, bleeding to the screen
          edge so cards peek at ~75% width), a plain 3-col grid from sm up. */}
      <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-3 sm:overflow-visible sm:px-0 sm:pb-0 sm:snap-none [&::-webkit-scrollbar]:hidden">
        {STEPS.map(({ icon: Icon, title, desc }, i) => (
          <div
            key={title}
            className="flex w-[75%] shrink-0 snap-center flex-col gap-3 rounded-2xl border border-border bg-card p-6 shadow-sm dark:bg-card/60 dark:backdrop-blur-sm sm:w-auto sm:shrink sm:snap-align-none"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <Icon className="h-5 w-5" />
              </span>
              <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Step {i + 1}
              </span>
            </div>
            <h3 className="text-lg font-semibold text-foreground">{title}</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">{desc}</p>
          </div>
        ))}
      </div>
    </section>
  )
}
