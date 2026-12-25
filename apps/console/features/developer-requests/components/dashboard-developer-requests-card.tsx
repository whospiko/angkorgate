"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { UserAvatar } from "@/components/user-avatar"
import {
  RiArrowRightLine,
  RiCheckLine,
  RiCloseLine,
  RiCodeBoxLine,
  RiLoader4Line,
} from "@remixicon/react"
import type { DeveloperRequestItem } from "../types/developer-requests.types"
import {
  approveDeveloperRequestAction,
  rejectDeveloperRequestAction,
} from "../server/developer-requests-actions"

export function DashboardDeveloperRequestsCard({
  initialItems,
}: {
  initialItems: DeveloperRequestItem[]
}) {
  const router = useRouter()
  const [items, setItems] = React.useState<DeveloperRequestItem[]>(initialItems)
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const handleDecision = async (
    id: string,
    decision: "approve" | "reject"
  ) => {
    setBusyId(id)
    setFeedback(null)
    const res =
      decision === "approve"
        ? await approveDeveloperRequestAction(id)
        : await rejectDeveloperRequestAction(id)

    if (res.success) {
      setItems((prev) => prev.filter((item) => item.id !== id))
      setFeedback({
        type: "success",
        text: res.message || `Request ${decision}d.`,
      })
      window.dispatchEvent(new Event("angkorgate:notifications-refresh"))
      router.refresh()
    } else {
      setFeedback({
        type: "error",
        text: res.message || `Failed to ${decision} request.`,
      })
    }
    setBusyId(null)
  }

  if (items.length === 0 && !feedback) {
    return null
  }

  return (
    <Card className="rounded-none border border-amber-500/40 bg-card shadow-none">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 font-heading text-sm font-semibold">
            <RiCodeBoxLine className="size-4 text-amber-600 dark:text-amber-400" />
            <span>Pending Developer Account Requests</span>
            <Badge
              variant="outline"
              className="h-4 rounded-none border-amber-500/40 bg-amber-500/10 px-1.5 py-0 font-mono text-[10px] text-amber-700 dark:text-amber-300"
            >
              {items.length}
            </Badge>
          </CardTitle>
          <CardDescription className="font-mono text-[11px]">
            Approve to grant DEVELOPER role and auto-create their starter workspace (if requested), or reject with a notification alert.
          </CardDescription>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 gap-1 rounded-none font-mono text-xs text-primary"
          render={<Link href="/developer-requests" />}
        >
          <span>View queue</span>
          <RiArrowRightLine className="size-3.5" />
        </Button>
      </CardHeader>
      <CardContent className="space-y-3">
        {feedback && (
          <div
            className={`rounded-none border px-3 py-2 font-mono text-xs ${
              feedback.type === "success"
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-destructive/40 bg-destructive/10 text-destructive"
            }`}
          >
            {feedback.text}
          </div>
        )}

        <div className="divide-y divide-border/60 border border-border/60">
          {items.slice(0, 5).map((item) => {
            const busy = busyId === item.id
            return (
              <div
                key={item.id}
                className="flex flex-col gap-3 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <UserAvatar
                    src={item.userAvatarUrl}
                    fallbackSeed={item.userId}
                    name={item.userFullName}
                    email={item.userEmail}
                    className="size-9 shrink-0 border border-border bg-muted"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-heading text-xs font-semibold text-foreground">
                        {item.userFullName || item.userEmail || item.userId}
                      </span>
                      {item.intendedApp && (
                        <Badge
                          variant="secondary"
                          className="h-4 rounded-none px-1.5 py-0 font-mono text-[9px]"
                        >
                          {item.intendedApp}
                        </Badge>
                      )}
                    </div>
                    {item.userEmail && (
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {item.userEmail}
                      </p>
                    )}
                    <p className="line-clamp-1 font-sans text-xs text-muted-foreground">
                      {item.reason}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleDecision(item.id, "approve")}
                    className="h-7 gap-1 rounded-none font-mono text-[11px]"
                  >
                    {busy ? (
                      <RiLoader4Line className="size-3 animate-spin" />
                    ) : (
                      <RiCheckLine className="size-3" />
                    )}
                    <span>Approve</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => void handleDecision(item.id, "reject")}
                    className="h-7 gap-1 rounded-none font-mono text-[11px] text-destructive hover:text-destructive"
                  >
                    <RiCloseLine className="size-3" />
                    <span>Reject</span>
                  </Button>
                </div>
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}
