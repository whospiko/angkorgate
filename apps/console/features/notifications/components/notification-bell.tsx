"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { cn } from "cn"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  RiCheckDoubleLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiCodeBoxLine,
  RiNotification3Fill,
  RiNotification3Line,
} from "@remixicon/react"
import type { AppNotificationItem } from "../types/notifications.types"
import {
  getNotificationsAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "../server/notifications-actions"

export function formatRelativeNotificationTime(iso?: string | null): string {
  if (!iso) return ""
  const time = new Date(iso).getTime()
  if (Number.isNaN(time)) return ""
  const diffSec = Math.max(0, Math.floor((Date.now() - time) / 1000))
  if (diffSec < 60) return "Just now"
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  if (diffDay < 7) return `${diffDay}d ago`
  return new Date(iso).toLocaleDateString()
}

function NotificationTypeIcon({ type }: { type: string }) {
  switch (type) {
    case "DEVELOPER_REQUEST_SUBMITTED":
      return (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-none border border-amber-500/35 bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <RiCodeBoxLine className="size-3.5" />
        </span>
      )
    case "DEVELOPER_REQUEST_APPROVED":
      return (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-none border border-emerald-500/35 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
          <RiCheckboxCircleLine className="size-3.5" />
        </span>
      )
    case "DEVELOPER_REQUEST_REJECTED":
      return (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-none border border-destructive/35 bg-destructive/10 text-destructive">
          <RiCloseCircleLine className="size-3.5" />
        </span>
      )
    default:
      return (
        <span className="flex size-7 shrink-0 items-center justify-center rounded-none border border-primary/35 bg-primary/10 text-primary">
          <RiNotification3Line className="size-3.5" />
        </span>
      )
  }
}

export function NotificationBell({
  initialItems,
  initialUnreadCount,
  pollIntervalMs = 20_000,
  align = "end",
}: {
  initialItems?: AppNotificationItem[]
  initialUnreadCount?: number
  pollIntervalMs?: number
  align?: "start" | "center" | "end"
}) {
  const router = useRouter()
  const [items, setItems] = React.useState<AppNotificationItem[]>(
    initialItems ?? []
  )
  const [unreadCount, setUnreadCount] = React.useState<number>(
    initialUnreadCount ?? 0
  )
  const [markingAll, setMarkingAll] = React.useState(false)

  React.useEffect(() => {
    let active = true
    const load = () => {
      getNotificationsAction({ limit: 20 })
        .then((res) => {
          if (!active) return
          setItems(res.items)
          setUnreadCount(res.unreadCount)
        })
        .catch(() => {
          // Ignore transient polling failures
        })
    }

    load()

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        load()
      }
    }, pollIntervalMs)

    const handleCustomRefresh = () => {
      load()
    }
    window.addEventListener("angkorgate:notifications-refresh", handleCustomRefresh)

    return () => {
      active = false
      window.clearInterval(timer)
      window.removeEventListener(
        "angkorgate:notifications-refresh",
        handleCustomRefresh
      )
    }
  }, [pollIntervalMs])

  const handleOpenItem = async (item: AppNotificationItem) => {
    if (!item.isRead) {
      setItems((prev) =>
        prev.map((row) => (row.id === item.id ? { ...row, isRead: true } : row))
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))
      await markNotificationReadAction(item.id)
    }
    if (item.href) {
      router.push(item.href)
    }
  }

  const handleMarkAllRead = async () => {
    if (unreadCount === 0) return
    setMarkingAll(true)
    const res = await markAllNotificationsReadAction()
    if (res.success) {
      setItems((prev) => prev.map((row) => ({ ...row, isRead: true })))
      setUnreadCount(0)
    }
    setMarkingAll(false)
  }

  const badgeLabel = unreadCount > 9 ? "9+" : String(unreadCount)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              unreadCount > 0
                ? `Notifications (${unreadCount} unread)`
                : "Notifications"
            }
            title="Notifications"
            className="relative h-8 w-8 shrink-0 rounded-none text-muted-foreground hover:text-foreground"
          />
        }
      >
        {unreadCount > 0 ? (
          <RiNotification3Fill className="size-4 text-primary" />
        ) : (
          <RiNotification3Line className="size-4" />
        )}
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-none border border-card bg-destructive px-1 font-mono text-[9px] font-bold leading-none text-destructive-foreground"
          >
            {badgeLabel}
          </span>
        )}
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align={align}
        className="w-80 max-w-[92vw] rounded-none border-border bg-popover p-0 shadow-none sm:w-96"
      >
        <DropdownMenuGroup>
          <div className="flex items-center justify-between gap-2 px-3 py-2.5">
            <DropdownMenuLabel className="flex items-center gap-2 p-0 font-heading text-xs font-semibold text-foreground">
              <span>Notifications</span>
              {unreadCount > 0 && (
                <Badge
                  variant="destructive"
                  className="h-4 rounded-none px-1.5 py-0 font-mono text-[9px]"
                >
                  {unreadCount} new
                </Badge>
              )}
            </DropdownMenuLabel>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={unreadCount === 0 || markingAll}
              onClick={handleMarkAllRead}
              className="h-6 gap-1 rounded-none px-2 font-mono text-[10px] text-muted-foreground hover:text-foreground"
            >
              <RiCheckDoubleLine className="size-3" />
              <span>Mark all read</span>
            </Button>
          </div>
        </DropdownMenuGroup>

        <DropdownMenuSeparator className="m-0" />

        <div className="max-h-96 overflow-y-auto divide-y divide-border/60">
          {items.length > 0 ? (
            items.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void handleOpenItem(item)}
                className={cn(
                  "flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-muted/40",
                  !item.isRead && "bg-primary/5"
                )}
              >
                <NotificationTypeIcon type={item.type} />
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={cn(
                        "truncate text-xs",
                        !item.isRead
                          ? "font-semibold text-foreground"
                          : "font-medium text-foreground/80"
                      )}
                    >
                      {item.title}
                    </span>
                    <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                      {formatRelativeNotificationTime(item.createdAt)}
                    </span>
                  </div>
                  <p className="text-[11px] leading-snug text-muted-foreground">
                    {item.message}
                  </p>
                </div>
                {!item.isRead && (
                  <span
                    aria-label="Unread"
                    className="mt-1.5 size-2 shrink-0 rounded-none bg-primary"
                  />
                )}
              </button>
            ))
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 px-4 py-8 text-center">
              <RiNotification3Line className="size-6 text-muted-foreground/50" />
              <p className="font-heading text-xs font-semibold text-foreground">
                All caught up!
              </p>
              <p className="font-mono text-[11px] text-muted-foreground">
                No notifications right now.
              </p>
            </div>
          )}
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
