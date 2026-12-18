"use client"

import { RiSearchLine } from "@remixicon/react"
import { cn } from "@/lib/utils"

export function SearchForm({
  className,
  ...props
}: React.ComponentProps<"div">) {
  const openPalette = () => {
    window.dispatchEvent(new CustomEvent("angkorgate:open-command-palette"))
  }

  return (
    <div className={cn("w-full max-w-md", className)} {...props}>
      <button
        type="button"
        onClick={openPalette}
        className="flex h-8 w-full cursor-pointer items-center justify-between gap-2 rounded-none border border-input bg-background px-3 text-xs text-muted-foreground shadow-none transition-colors hover:border-primary/50 hover:bg-muted/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          <RiSearchLine className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate">Search users, apps, roles, and settings...</span>
        </span>
        <kbd className="hidden shrink-0 items-center gap-0.5 rounded-none border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
          ⌘K
        </kbd>
      </button>
    </div>
  )
}
