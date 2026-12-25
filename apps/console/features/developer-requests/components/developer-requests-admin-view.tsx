"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { UserAvatar } from "@/components/user-avatar"
import {
  RiCheckLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiCloseLine,
  RiCodeBoxLine,
  RiLoader4Line,
  RiTimeLine,
} from "@remixicon/react"
import type {
  DeveloperRequestItem,
  DeveloperRequestStatus,
} from "../types/developer-requests.types"
import {
  approveDeveloperRequestAction,
  listDeveloperRequestsAction,
  rejectDeveloperRequestAction,
} from "../server/developer-requests-actions"

type FilterTab = "ALL" | DeveloperRequestStatus

function StatusBadge({ status }: { status: DeveloperRequestStatus }) {
  if (status === "APPROVED") {
    return (
      <Badge
        variant="outline"
        className="gap-1 rounded-none border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
      >
        <RiCheckboxCircleLine className="size-3" />
        APPROVED
      </Badge>
    )
  }
  if (status === "REJECTED") {
    return (
      <Badge
        variant="outline"
        className="gap-1 rounded-none border-destructive/40 bg-destructive/10 font-mono text-[10px] text-destructive"
      >
        <RiCloseCircleLine className="size-3" />
        REJECTED
      </Badge>
    )
  }
  return (
    <Badge
      variant="outline"
      className="gap-1 rounded-none border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-700 dark:text-amber-300"
    >
      <RiTimeLine className="size-3" />
      PENDING
    </Badge>
  )
}

export function DeveloperRequestsAdminView({
  initialItems,
}: {
  initialItems: DeveloperRequestItem[]
}) {
  const router = useRouter()
  const [items, setItems] = React.useState<DeveloperRequestItem[]>(initialItems)
  const [filter, setFilter] = React.useState<FilterTab>("PENDING")
  const [busyId, setBusyId] = React.useState<string | null>(null)
  const [rejectTarget, setRejectTarget] =
    React.useState<DeveloperRequestItem | null>(null)
  const [rejectNote, setRejectNote] = React.useState("")
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const counts = React.useMemo(
    () => ({
      ALL: items.length,
      PENDING: items.filter((i) => i.status === "PENDING").length,
      APPROVED: items.filter((i) => i.status === "APPROVED").length,
      REJECTED: items.filter((i) => i.status === "REJECTED").length,
    }),
    [items]
  )

  const visibleItems = React.useMemo(
    () =>
      filter === "ALL" ? items : items.filter((i) => i.status === filter),
    [items, filter]
  )

  const refresh = React.useCallback(async () => {
    const fresh = await listDeveloperRequestsAction()
    setItems(fresh)
    window.dispatchEvent(new Event("angkorgate:notifications-refresh"))
    router.refresh()
  }, [router])

  const handleApprove = async (item: DeveloperRequestItem) => {
    setBusyId(item.id)
    setFeedback(null)
    const res = await approveDeveloperRequestAction(item.id)
    if (res.success) {
      setFeedback({
        type: "success",
        text: `Approved ${item.userEmail || item.userFullName || item.userId} and granted DEVELOPER role.`,
      })
      await refresh()
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Failed to approve request.",
      })
    }
    setBusyId(null)
  }

  const handleConfirmReject = async () => {
    if (!rejectTarget) return
    setBusyId(rejectTarget.id)
    setFeedback(null)
    const res = await rejectDeveloperRequestAction(rejectTarget.id, rejectNote)
    if (res.success) {
      setFeedback({
        type: "success",
        text: `Rejected request from ${rejectTarget.userEmail || rejectTarget.userId}.`,
      })
      setRejectTarget(null)
      setRejectNote("")
      await refresh()
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Failed to reject request.",
      })
    }
    setBusyId(null)
  }

  const tabs: Array<{ id: FilterTab; label: string }> = [
    { id: "PENDING", label: "Pending" },
    { id: "APPROVED", label: "Approved" },
    { id: "REJECTED", label: "Rejected" },
    { id: "ALL", label: "All" },
  ]

  return (
    <div className="space-y-5">
      {/* KPI Summary Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="rounded-none border border-border p-4 shadow-none">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Pending Review
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
            {counts.PENDING}
          </div>
        </Card>
        <Card className="rounded-none border border-border p-4 shadow-none">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Approved
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {counts.APPROVED}
          </div>
        </Card>
        <Card className="rounded-none border border-border p-4 shadow-none">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Rejected
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-destructive">
            {counts.REJECTED}
          </div>
        </Card>
        <Card className="rounded-none border border-border p-4 shadow-none">
          <div className="font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            Total Requests
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-foreground">
            {counts.ALL}
          </div>
        </Card>
      </div>

      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-none border p-3 font-mono text-xs ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.type === "success" ? (
            <RiCheckboxCircleLine className="size-4 shrink-0" />
          ) : (
            <RiCloseCircleLine className="size-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filter Bar + Request List */}
      <Card className="overflow-hidden rounded-none border border-border shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "inline-flex cursor-pointer items-center gap-1.5 rounded-none border px-2.5 py-1 font-mono text-xs transition-colors",
                  filter === tab.id
                    ? "border-primary bg-primary text-primary-foreground font-semibold"
                    : "border-border bg-card text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{tab.label}</span>
                <span className="opacity-80">({counts[tab.id]})</span>
              </button>
            ))}
          </div>
        </div>

        <CardContent className="p-0">
          {visibleItems.length > 0 ? (
            <div className="divide-y divide-border/70">
              {visibleItems.map((item) => {
                const busy = busyId === item.id
                return (
                  <div
                    key={item.id}
                    className="flex flex-col gap-4 p-4 lg:flex-row lg:items-start lg:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-3">
                      <UserAvatar
                        src={item.userAvatarUrl}
                        fallbackSeed={item.userId}
                        name={item.userFullName}
                        email={item.userEmail}
                        className="size-10 shrink-0 border border-border bg-muted"
                      />
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-heading text-sm font-semibold text-foreground">
                            {item.userFullName || item.userEmail || item.userId}
                          </span>
                          <StatusBadge status={item.status} />
                          {item.organizationName && (
                            <Badge
                              variant="secondary"
                              className="rounded-none font-mono text-[10px]"
                            >
                              Workspace: {item.organizationName}
                            </Badge>
                          )}
                          {item.intendedApp && (
                            <Badge
                              variant="outline"
                              className="rounded-none font-mono text-[10px] text-primary border-primary/35"
                            >
                              {item.intendedApp}
                            </Badge>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] text-muted-foreground">
                          <span>{item.userEmail || item.userId}</span>
                          <span>·</span>
                          <span>
                            Submitted {new Date(item.createdAt).toLocaleString()}
                          </span>
                        </div>
                        <p className="font-sans text-xs leading-relaxed text-foreground/90">
                          {item.reason}
                        </p>
                        {item.status !== "PENDING" && (
                          <div className="font-mono text-[11px] text-muted-foreground">
                            Reviewed by {item.reviewedByEmail || "Admin"}
                            {item.reviewedAt
                              ? ` on ${new Date(item.reviewedAt).toLocaleString()}`
                              : ""}
                            {item.reviewNote ? ` — "${item.reviewNote}"` : ""}
                          </div>
                        )}
                      </div>
                    </div>

                    {item.status === "PENDING" && (
                      <div className="flex shrink-0 items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleApprove(item)}
                          className="h-8 gap-1.5 rounded-none font-mono text-xs"
                        >
                          {busy ? (
                            <RiLoader4Line className="size-3.5 animate-spin" />
                          ) : (
                            <RiCheckLine className="size-3.5" />
                          )}
                          <span>Approve</span>
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            setRejectTarget(item)
                            setRejectNote("")
                          }}
                          className="h-8 gap-1.5 rounded-none font-mono text-xs text-destructive hover:text-destructive"
                        >
                          <RiCloseLine className="size-3.5" />
                          <span>Reject</span>
                        </Button>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center gap-2 py-12 text-center">
              <RiCodeBoxLine className="size-8 text-muted-foreground/50" />
              <p className="font-heading text-sm font-semibold text-foreground">
                No {filter === "ALL" ? "" : filter.toLowerCase()} developer requests
              </p>
              <p className="font-mono text-xs text-muted-foreground">
                When users request Developer access from the Account Portal, they appear here and trigger a bell alert.
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Reject Reason Dialog */}
      <Dialog
        open={Boolean(rejectTarget)}
        onOpenChange={(open) => {
          if (!open) setRejectTarget(null)
        }}
      >
        <DialogContent className="rounded-none border-border sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading text-base font-semibold">
              Reject Developer Request
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Decline request from{" "}
              <span className="font-semibold text-foreground">
                {rejectTarget?.userEmail || rejectTarget?.userFullName}
              </span>
              . They will receive a notification with your reason.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="reject-reason" className="font-mono text-xs">
              Reason (optional)
            </Label>
            <Textarea
              id="reject-reason"
              rows={3}
              value={rejectNote}
              onChange={(e) => setRejectNote(e.target.value)}
              placeholder="Explain what information is needed or why the request was declined..."
              className="rounded-none font-mono text-xs"
            />
          </div>
          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setRejectTarget(null)}
              className="rounded-none font-mono text-xs"
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={Boolean(busyId)}
              onClick={() => void handleConfirmReject()}
              className="gap-1.5 rounded-none font-mono text-xs"
            >
              {busyId && <RiLoader4Line className="size-3.5 animate-spin" />}
              <span>Confirm Reject</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
