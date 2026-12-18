"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  RiMoreLine,
  RiUserLine,
  RiLockUnlockLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiEyeLine,
  RiLockPasswordLine,
  RiSearchLine,
  RiAppsLine,
  RiGlobalLine,
  RiExternalLinkLine,
} from "@remixicon/react"
import { OAuthProviderIcon } from "@/components/oauth-provider-icon"
import { UserAvatar } from "@/components/user-avatar"
import type { AppSetting } from "@/features/apps/types/apps.types"
import type { User } from "../types/users.types"
import { toggleUserStatusAction, unlockUserAction, deleteUserAction } from "../server/users-actions"

interface UsersTableProps {
  users: User[]
  apps?: AppSetting[]
  initialAppFilter?: string
  selectedApp?: string
  onSelectedAppChange?: (app: string) => void
}

export function UsersTable({
  users,
  apps = [],
  initialAppFilter = "all",
  selectedApp: controlledSelectedApp,
  onSelectedAppChange,
}: UsersTableProps) {
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">("all")
  const [internalSelectedApp, setInternalSelectedApp] = useState<string>(initialAppFilter || "all")

  const isControlledApp = controlledSelectedApp !== undefined
  const selectedApp = isControlledApp ? controlledSelectedApp : internalSelectedApp

  const handleAppChange = (appCode: string) => {
    if (onSelectedAppChange) {
      onSelectedAppChange(appCode)
    } else {
      setInternalSelectedApp(appCode)
    }
  }

  const appMetaMap = useMemo(() => {
    const map = new Map<string, AppSetting>()
    for (const app of apps) {
      map.set(app.appCode, app)
    }
    return map
  }, [apps])

  const appFilters = useMemo(() => {
    const codes = new Set<string>()
    for (const app of apps) {
      if (app.appCode) codes.add(app.appCode)
    }
    for (const u of users) {
      for (const code of u.appCodes || []) {
        if (code) codes.add(code)
      }
    }
    return ["all", "_global", ...Array.from(codes).sort()]
  }, [apps, users])

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase()
    return users.filter((u) => {
      const userAppCodes = u.appCodes || []
      const matchApp =
        selectedApp === "all"
          ? true
          : selectedApp === "_global"
            ? userAppCodes.length === 0
            : userAppCodes.includes(selectedApp)
      if (!matchApp) return false

      if (statusFilter === "active" && !u.isActive) return false
      if (statusFilter === "inactive" && u.isActive) return false

      if (!q) return true
      return (
        (u.email && u.email.toLowerCase().includes(q)) ||
        (u.phone && u.phone.toLowerCase().includes(q)) ||
        (u.fullName && u.fullName.toLowerCase().includes(q)) ||
        u.id.toLowerCase().includes(q) ||
        (u.roles && u.roles.some((r) => r.toLowerCase().includes(q))) ||
        userAppCodes.some((code) => code.toLowerCase().includes(q))
      )
    })
  }, [users, selectedApp, statusFilter, search])

  const handleToggle = async (userId: string, currentActive: boolean) => {
    setLoadingId(userId)
    try {
      await toggleUserStatusAction(userId, !currentActive)
    } finally {
      setLoadingId(null)
    }
  }

  const handleUnlock = async (userId: string) => {
    setLoadingId(userId)
    try {
      await unlockUserAction(userId)
    } finally {
      setLoadingId(null)
    }
  }

  const handleDelete = async (userId: string, email: string) => {
    if (!confirm(`Are you sure you want to delete user "${email}"?`)) return
    setLoadingId(userId)
    try {
      await deleteUserAction(userId)
    } finally {
      setLoadingId(null)
    }
  }

  const selectedAppMeta =
    selectedApp !== "all" && selectedApp !== "_global"
      ? appMetaMap.get(selectedApp)
      : undefined
  const selectedAppLabel =
    selectedApp !== "all" && selectedApp !== "_global"
      ? selectedAppMeta?.name || selectedApp
      : null

  return (
    <div className="space-y-4">
      {/* Standalone App Scope Filter Pills (hidden when controlled by UsersDirectoryView) */}
      {!isControlledApp && appFilters.length > 2 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <RiAppsLine className="size-4 text-muted-foreground shrink-0 mr-1" />
          <span className="font-mono text-[11px] text-muted-foreground mr-1">App Scope:</span>
          {appFilters.map((appCode) => (
            <button
              key={appCode}
              type="button"
              onClick={() => handleAppChange(appCode)}
              className={`px-2.5 py-1 rounded-none text-[11px] font-mono whitespace-nowrap transition-colors ${
                selectedApp === appCode
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {appCode === "all"
                ? "All Users"
                : appCode === "_global"
                  ? "Global / Unassigned"
                  : appCode}
            </button>
          ))}
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 max-w-md">
            <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder="Search by name, email, phone, role, or app..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 h-9 font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-1">
            {(["all", "active", "inactive"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => setStatusFilter(status)}
                className={`px-2.5 py-1.5 rounded-none font-mono text-[11px] capitalize transition-colors border ${
                  statusFilter === status
                    ? "bg-primary text-primary-foreground border-primary font-semibold"
                    : "bg-muted/40 text-muted-foreground border-border/50 hover:bg-muted hover:text-foreground"
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
        <div className="font-mono text-xs text-muted-foreground">
          Showing <strong className="text-foreground">{filteredUsers.length}</strong> of{" "}
          <strong className="text-foreground">{users.length}</strong> users
        </div>
      </div>

      {filteredUsers.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-none border border-dashed border-border/60 p-10 text-center bg-card">
          <RiUserLine className="size-10 text-muted-foreground/60 mb-3" />
          <h3 className="font-heading text-base font-semibold">
            {selectedAppLabel
              ? `No Users Assigned to ${selectedAppLabel}`
              : search || statusFilter !== "all"
                ? "No Matching Users"
                : "No Users Found"}
          </h3>
          <p className="font-mono text-xs text-muted-foreground max-w-lg mt-1.5 leading-relaxed">
            {selectedAppLabel ? (
              selectedAppMeta?.requireAppAssignment ? (
                <>
                  Application <code className="text-foreground">{selectedApp}</code> is set to{" "}
                  <strong className="text-foreground">Assigned Only</strong>, and no users are
                  assigned yet. Directory accounts under Platform Global cannot sign in here until
                  assigned via &quot;Create User&quot;, &quot;Invite User&quot;, or the App&apos;s
                  Users tab.
                </>
              ) : (
                <>
                  No users have an explicit per-app assignment row for{" "}
                  <code className="text-foreground">{selectedApp}</code> yet. Note that{" "}
                  <code className="text-foreground">{selectedApp}</code> currently allows{" "}
                  <strong className="text-foreground">All Active Users</strong>—any active
                  Global directory account can sign in unless you enable &quot;Require User
                  Assignment&quot;.
                </>
              )
            ) : search || statusFilter !== "all" ? (
              "No users matched your active search query or status filter."
            ) : (
              "No users registered in AngkorGate Core yet."
            )}
          </p>
          {(selectedApp !== "all" || search || statusFilter !== "all") && (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {search && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSearch("")}
                  className="font-mono text-xs"
                >
                  Clear Search
                </Button>
              )}
              {statusFilter !== "all" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setStatusFilter("all")}
                  className="font-mono text-xs"
                >
                  Reset Status
                </Button>
              )}
              {selectedApp !== "_global" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleAppChange("_global")}
                  className="font-mono text-xs"
                >
                  View Global / Unassigned
                </Button>
              )}
              {selectedApp !== "all" && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => handleAppChange("all")}
                  className="font-mono text-xs"
                >
                  Show All Users
                </Button>
              )}
              {selectedAppLabel && (
                <Button
                  variant="outline"
                  size="sm"
                  className="font-mono text-xs"
                  render={<Link href={`/apps/${encodeURIComponent(selectedApp)}?tab=users`} />}
                >
                  Assign Users in {selectedApp}
                  <RiExternalLinkLine className="ml-1.5 size-3" />
                </Button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-none border border-border/50 bg-card overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="font-mono text-xs">Email / User ID</TableHead>
                <TableHead className="font-mono text-xs">Sign-In Method</TableHead>
                <TableHead className="font-mono text-xs">Status</TableHead>
                <TableHead className="font-mono text-xs">Email Verified</TableHead>
                <TableHead className="font-mono text-xs">App Access</TableHead>
                <TableHead className="font-mono text-xs">Assigned Roles</TableHead>
                <TableHead className="font-mono text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((u) => {
                const userAppCodes = u.appCodes || []
                return (
                  <TableRow key={u.id} className="font-mono text-xs">
                    <TableCell>
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar
                          src={u.avatarUrl}
                          fallbackSeed={u.id}
                          name={u.fullName}
                          email={u.email}
                          className="size-8 shrink-0 border border-border/60 bg-muted"
                        />
                        <div className="min-w-0">
                          <Link
                            href={`/users/${u.id}`}
                            className="font-sans font-medium text-sm text-foreground hover:text-primary hover:underline transition-colors block truncate"
                          >
                            {u.fullName || u.email || u.phone || "Unnamed User"}
                          </Link>
                          <div className="font-mono text-[11px] text-muted-foreground truncate max-w-[220px]">
                            {u.fullName && (u.email || u.phone) ? (u.email || u.phone) : u.id}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1 flex-wrap">
                        {u.oauthProviders && u.oauthProviders.length > 0 ? (
                          u.oauthProviders.map((provider) => (
                            <Badge
                              key={provider}
                              variant="outline"
                              className="font-mono text-[10px] gap-1 capitalize"
                            >
                              <OAuthProviderIcon code={provider} className="size-3" />
                              {provider}
                            </Badge>
                          ))
                        ) : (
                          <Badge
                            variant="secondary"
                            className="font-mono text-[10px] gap-1 text-muted-foreground"
                          >
                            <RiLockPasswordLine className="size-3" />
                            Password
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={u.isActive ? "outline" : "secondary"}
                        className="font-mono text-[11px] gap-1 cursor-pointer select-none"
                        onClick={() => handleToggle(u.id, u.isActive)}
                      >
                        <span
                          className={`size-1.5 rounded-full inline-block ${
                            u.isActive ? "bg-emerald-500" : "bg-muted-foreground"
                          }`}
                        />
                        {u.isActive ? "Active" : "Deactivated"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      {u.isEmailVerified ? (
                        <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1 font-mono text-[11px]">
                          <RiCheckLine className="size-3.5" /> Verified
                        </span>
                      ) : (
                        <span className="text-muted-foreground flex items-center gap-1 font-mono text-[11px]">
                          <RiCloseLine className="size-3.5" /> Unverified
                        </span>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1 flex-wrap max-w-[220px]">
                        {userAppCodes.length > 0 ? (
                          userAppCodes.map((code) => {
                            const appName = appMetaMap.get(code)?.name
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => handleAppChange(code)}
                                title={appName ? `${appName} (${code})` : code}
                                className="inline-flex cursor-pointer"
                              >
                                <Badge
                                  variant="outline"
                                  className="font-mono text-[10px] border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20"
                                >
                                  <RiAppsLine className="mr-1 size-3" />
                                  {code}
                                </Badge>
                              </button>
                            )
                          })
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleAppChange("_global")}
                            title="No explicit app assignment (Global directory account)"
                            className="inline-flex cursor-pointer"
                          >
                            <Badge
                              variant="secondary"
                              className="font-mono text-[10px] text-muted-foreground hover:text-foreground"
                            >
                              <RiGlobalLine className="mr-1 size-3" />
                              Global / Unassigned
                            </Badge>
                          </button>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1 flex-wrap">
                        {u.roles && u.roles.length > 0 ? (
                          u.roles.map((r) => (
                            <Badge key={r} variant="outline" className="text-[10px]">
                              {r}
                            </Badge>
                          ))
                        ) : (
                          <Badge variant="secondary" className="text-[10px]">
                            CUSTOMER
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 gap-1 font-mono text-xs"
                          render={<Link href={`/users/${u.id}`} />}
                        >
                          <RiEyeLine className="size-3.5" />
                          <span>View</span>
                        </Button>
                        <DropdownMenu>
                          <DropdownMenuTrigger
                            render={
                              <Button variant="ghost" size="icon" className="size-8" disabled={loadingId === u.id}>
                                <RiMoreLine className="size-4" />
                              </Button>
                            }
                          />
                          <DropdownMenuContent align="end" className="font-mono text-xs">
                            <DropdownMenuGroup>
                              <DropdownMenuLabel>User Actions</DropdownMenuLabel>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem render={<Link href={`/users/${u.id}`} />}>
                                <RiEyeLine className="mr-2 size-4" /> View Details
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleToggle(u.id, u.isActive)}>
                                {u.isActive ? "Deactivate User" : "Activate User"}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => handleUnlock(u.id)}>
                                <RiLockUnlockLine className="mr-2 size-4" /> Reset Failed Attempts
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => handleDelete(u.id, u.email || u.id)}
                                className="text-destructive focus:text-destructive"
                              >
                                <RiDeleteBinLine className="mr-2 size-4" /> Delete Account
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </div>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
