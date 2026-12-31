"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

// Long descriptions (product/event) show truncated with a "See more" toggle
// instead of dumping the whole thing at once. The threshold is a length
// heuristic rather than measured overflow (no ResizeObserver) — simple and
// good enough for prose descriptions; a short text under the threshold never
// shows the toggle at all.
const COLLAPSE_THRESHOLD = 240

export function ExpandableText({
  text,
  className,
  textClassName = "text-sm text-foreground/90",
}: {
  text: string
  className?: string
  textClassName?: string
}) {
  const [expanded, setExpanded] = React.useState(false)
  const needsToggle = text.length > COLLAPSE_THRESHOLD

  return (
    <div className={className}>
      <p
        className={cn(
          "whitespace-pre-line",
          textClassName,
          !expanded && needsToggle && "line-clamp-4",
        )}
      >
        {text}
      </p>
      {needsToggle && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1.5 text-xs font-medium text-primary hover:underline"
        >
          {expanded ? "Show less" : "See more"}
        </button>
      )}
    </div>
  )
}
