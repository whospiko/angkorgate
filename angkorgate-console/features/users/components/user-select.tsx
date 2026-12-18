"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { Popover as PopoverPrimitive } from "@base-ui/react/popover"
import {
  RiArrowDownSLine,
  RiCheckLine,
  RiCloseLine,
  RiLoader4Line,
  RiSearchLine,
  RiUserLine,
} from "@remixicon/react"
import { cn } from "cn"
import { Input } from "@/components/ui/input"
import { UserAvatar } from "@/components/user-avatar"
import { getUsers } from "../server/users-actions"
import type { User } from "../types/users.types"

export interface UserSelectProps {
  id?: string
  users?: User[]
  value: string
  onValueChange: (userId: string, user?: User) => void
  excludedUserIds?: string[] | Set<string>
  excludedLabel?: string
  disableExcluded?: boolean
  placeholder?: string
  emptyMessage?: string
  disabled?: boolean
  size?: "sm" | "default"
  className?: string
  popoverClassName?: string
  allowClear?: boolean
}

export function formatUserDisplayLabel(user: User): string {
  const primary = user.email || user.phone || user.id.slice(0, 8)
  return user.fullName ? `${primary} (${user.fullName})` : primary
}

export function UserSelect({
  id,
  users: initialUsers,
  value,
  onValueChange,
  excludedUserIds,
  excludedLabel = "Linked",
  disableExcluded = true,
  placeholder = "Select user...",
  emptyMessage = "No matching users found.",
  disabled = false,
  size = "default",
  className,
  popoverClassName,
  allowClear = false,
}: UserSelectProps) {
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [remoteUsers, setRemoteUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(false)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const excludedSet = useMemo(() => {
    if (!excludedUserIds) return new Set<string>()
    return excludedUserIds instanceof Set ? excludedUserIds : new Set(excludedUserIds)
  }, [excludedUserIds])

  // Load users automatically when no preloaded list was passed, or when user types a search query.
  useEffect(() => {
    if (!open) return
    const trimmed = search.trim()
    const needsInitialFetch = !initialUsers || initialUsers.length === 0
    if (!needsInitialFetch && !trimmed) return

    let cancelled = false
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const res = await getUsers({
          search: trimmed || undefined,
          page: 1,
          limit: 50,
        })
        if (!cancelled) {
          setRemoteUsers(res.items || [])
        }
      } finally {
        if (!cancelled) {
          setLoading(false)
        }
      }
    }, trimmed ? 220 : 0)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, search, initialUsers])

  useEffect(() => {
    if (open) {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 20)
      return () => clearTimeout(timer)
    } else {
      setSearch("")
    }
  }, [open])

  const mergedUsers = useMemo(() => {
    const byId = new Map<string, User>()
    for (const u of initialUsers || []) {
      byId.set(u.id, u)
    }
    for (const u of remoteUsers) {
      byId.set(u.id, u)
    }
    return Array.from(byId.values())
  }, [initialUsers, remoteUsers])

  const selectedUser = useMemo(
    () => mergedUsers.find((u) => u.id === value) ?? null,
    [mergedUsers, value]
  )

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    const matches = q
      ? mergedUsers.filter((u) => {
          const haystack = [
            u.email || "",
            u.fullName || "",
            u.phone || "",
            u.id,
            ...(u.roles || []),
          ]
            .join(" ")
            .toLowerCase()
          return haystack.includes(q)
        })
      : mergedUsers

    // Keep selectable/unlinked users first, and already-linked/excluded users below.
    return [...matches].sort((a, b) => {
      const aExcl = excludedSet.has(a.id) ? 1 : 0
      const bExcl = excludedSet.has(b.id) ? 1 : 0
      if (aExcl !== bExcl) return aExcl - bExcl
      return (a.email || a.fullName || "").localeCompare(b.email || b.fullName || "")
    })
  }, [mergedUsers, search, excludedSet])

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen} modal={false}>
      <div className={cn("relative flex items-center min-w-0 flex-1", className)}>
        <PopoverPrimitive.Trigger
          id={id}
          type="button"
          disabled={disabled}
          className={cn(
            "flex w-full min-w-0 items-center justify-between gap-2 rounded-none border border-input bg-background/90 dark:bg-black/25 px-2.5 text-xs font-mono text-foreground transition-colors outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50 hover:border-primary/40",
            size === "sm" ? "h-7 text-[11px] px-2" : "h-9 px-3",
            allowClear && value ? "pr-12" : ""
          )}
        >
          <span className="flex items-center gap-1.5 min-w-0 flex-1 text-left">
            <RiUserLine className="size-3.5 shrink-0 text-muted-foreground" />
            <span
              className={cn(
                "truncate",
                !selectedUser && !value && "text-muted-foreground"
              )}
            >
              {selectedUser
                ? formatUserDisplayLabel(selectedUser)
                : value
                ? `${value.slice(0, 8)}...`
                : placeholder}
            </span>
          </span>
          <RiArrowDownSLine className="size-4 shrink-0 text-muted-foreground" />
        </PopoverPrimitive.Trigger>

        {allowClear && value && !disabled && (
          <button
            type="button"
            aria-label="Clear selected user"
            onClick={(e) => {
              e.stopPropagation()
              onValueChange("", undefined)
            }}
            className="absolute right-7 inline-flex size-5 items-center justify-center rounded-none text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <RiCloseLine className="size-3.5" />
          </button>
        )}
      </div>

      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Positioner
          side="bottom"
          align="start"
          sideOffset={4}
          className="isolate z-[70]"
        >
          <PopoverPrimitive.Popup
            className={cn(
              "z-[70] w-72 sm:w-84 max-w-[calc(100vw-2rem)] rounded-none border border-border bg-popover p-2 text-popover-foreground shadow-none outline-none data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
              popoverClassName
            )}
          >
            <div className="relative mb-2">
              <RiSearchLine className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search email, name, role..."
                className="h-8 pl-8 pr-7 text-xs font-mono"
              />
              {search && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                >
                  <RiCloseLine className="size-4" />
                </button>
              )}
            </div>

            <div className="max-h-56 overflow-y-auto space-y-0.5 pr-0.5">
              {loading && filteredUsers.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs font-mono text-muted-foreground">
                  <RiLoader4Line className="size-4 animate-spin" />
                  Loading users...
                </div>
              ) : filteredUsers.length === 0 ? (
                <div className="py-5 px-2 text-center text-xs font-mono text-muted-foreground">
                  {emptyMessage}
                </div>
              ) : (
                filteredUsers.map((u) => {
                  const isExcluded = excludedSet.has(u.id) && u.id !== value
                  const isDisabled = disableExcluded && isExcluded
                  const isSelected = u.id === value
                  const primaryLabel = u.email || u.phone || u.id

                  return (
                    <button
                      key={u.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => {
                        onValueChange(u.id, u)
                        setOpen(false)
                      }}
                      className={cn(
                        "flex w-full items-center justify-between gap-2 rounded-none px-2.5 py-2 text-left text-xs font-mono transition-colors",
                        isSelected
                          ? "bg-primary/10 text-primary"
                          : "hover:bg-muted/70 text-foreground",
                        isDisabled && "opacity-45 cursor-not-allowed hover:bg-transparent"
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <UserAvatar
                          src={u.avatarUrl}
                          fallbackSeed={u.id}
                          name={u.fullName}
                          email={u.email}
                          size="sm"
                          className="shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="truncate font-semibold">{primaryLabel}</span>
                            {isExcluded && (
                              <span className="shrink-0 rounded-none border border-border bg-muted px-1 py-0.5 text-[9px] uppercase text-muted-foreground">
                                {excludedLabel}
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-muted-foreground truncate">
                            {u.fullName && <span className="truncate">{u.fullName}</span>}
                            {u.roles && u.roles.length > 0 && (
                              <span className="shrink-0 text-primary/80">
                                {u.roles.join(", ")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                      {isSelected && <RiCheckLine className="size-4 shrink-0 text-primary" />}
                    </button>
                  )
                })
              )}
            </div>
          </PopoverPrimitive.Popup>
        </PopoverPrimitive.Positioner>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  )
}
