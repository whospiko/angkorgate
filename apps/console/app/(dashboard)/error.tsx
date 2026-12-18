"use client"

import { useEffect } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { RiAlertLine, RiRefreshLine, RiArrowRightLine } from "@remixicon/react"

export default function DashboardError({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  useEffect(() => {
    console.error("Dashboard caught error:", error)
  }, [error])

  return (
    <div className="flex flex-1 flex-col items-center justify-center p-6 min-h-[60vh]">
      <div className="w-full max-w-md rounded-none border border-border bg-card p-6 shadow-none text-center space-y-4">
        <div className="mx-auto flex size-12 items-center justify-center rounded-none bg-destructive/10 text-destructive border border-destructive/30 shadow-none">
          <RiAlertLine className="size-6" />
        </div>

        <Badge
          variant="outline"
          className="rounded-none font-mono text-xs text-destructive border-destructive/40 bg-destructive/10 shadow-none"
        >
          Operation Interrupted
        </Badge>

        <div className="space-y-1.5">
          <h2 className="font-heading text-lg font-semibold tracking-tight text-foreground">
            Failed to load content
          </h2>
          <p className="font-mono text-xs text-muted-foreground leading-relaxed">
            {error.message || "An unexpected error occurred while communicating with AngkorGate Core."}
          </p>
        </div>

        {error.digest ? (
          <div className="rounded-none border border-border bg-muted/40 px-3 py-1.5 font-mono text-[11px] text-muted-foreground shadow-none">
            Error Digest: <span className="text-foreground">{error.digest}</span>
          </div>
        ) : null}

        <div className="flex flex-col sm:flex-row gap-2 border-t border-border pt-4">
          <Button
            onClick={() => reset()}
            className="flex-1 rounded-none font-mono text-xs shadow-none"
          >
            <RiRefreshLine className="mr-1.5 size-4" />
            Try Again
          </Button>
          <Button
            variant="outline"
            render={<Link href="/dashboard" />}
            className="flex-1 rounded-none border-border font-mono text-xs shadow-none"
          >
            Overview <RiArrowRightLine className="ml-1.5 size-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
