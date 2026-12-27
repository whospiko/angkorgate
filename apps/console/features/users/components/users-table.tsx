"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { Card } from "@/components/ui/card"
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
  RiShieldCheckLine,
  RiRestartLine,
  RiArrowLeftRightLine,
  RiBuilding2Line,
} from "@remixicon/react"
import { OAuthProviderIcon } from "@/components/oauth-provider-icon"
import { UserAvatar } from "@/components/user-avatar"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { TransferWorkspaceDialog, useTenantContext } from "@/features/tenants"
import {
  collectDistinctUserRoles,
  filterDirectoryUsers,
  getRoleBadgeTone,
  type UserStatusFilter,
} from "../lib/users-directory.helpers"
import type { User } from "../types/users.types"
import {
  toggleUserStatusAction,
  unlockUserAction,
  deleteUserAction,
  transferUserWorkspaceAction,
} from "../server/users-actions"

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
  const { tenants, activeTenantId } = useTenantContext()
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [statusFilter, setStatusFilter] = useState<UserStatusFilter>("all")
  const [roleFilter, setRoleFilter] = useState<string>("all")
  const [workspaceFilter, setWorkspaceFilter] = useState<string>("all")
  const [internalSelectedApp, setInternalSelectedApp] = useState<string>(initialAppFilter || "all")
  const [transferUser, setTransferUser] = useState<User | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null)
  const [deletedUserIds, setDeletedUserIds] = useState<Set<string>>(() => new Set())
  const [actionBanner, setActionBanner] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const tenantMap = useMemo(
    () => new Map(tenants.map((t) => [t.id, t])),
    [tenants]
  )
  const showWorkspaceFilter = !activeTenantId && tenants.length > 1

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

  const visibleUsers = useMemo(
    () => (deletedUserIds.size === 0 ? users : users.filter((u) => !deletedUserIds.has(u.id))),
    [users, deletedUserIds]
  )

  const roleOptions = useMemo(() => collectDistinctUserRoles(visibleUsers), [visibleUsers])

  const filteredUsers = useMemo(
    () =>
      filterDirectoryUsers(visibleUsers, {
        selectedApp,
        workspaceFilter: showWorkspaceFilter ? workspaceFilter : "all",
        statusFilter,
        roleFilter,
        search,
      }),
    [visibleUsers, selectedApp, showWorkspaceFilter, workspaceFilter, statusFilter, roleFilter, search]
  )

  const handleToggle = async (userId: string, currentActive: boolean) => {
    setLoadingId(userId)
    setActionBanner(null)
    try {
      const res = await toggleUserStatusAction(userId, !currentActive)
      if (!res.success) {
        setActionBanner({ type: "error", message: res.message || "Failed to update user status" })
      }
    } finally {
      setLoadingId(null)
    }
  }

  const handleUnlock = async (userId: string) => {
    setLoadingId(userId)
    setActionBanner(null)
    try {
      const res = await unlockUserAction(userId)
      if (!res.success) {
        setActionBanner({ type: "error", message: res.message || "Failed to unlock user account" })
      }
    } finally {
      setLoadingId(null)
    }
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return { success: false, message: "No account selected" }
    const targetId = deleteTarget.id
    const targetLabel = deleteTarget.email || deleteTarget.phone || deleteTarget.fullName || targetId
    setLoadingId(targetId)
    setActionBanner(null)
    try {
      const res = await deleteUserAction(targetId)
      if (!res.success) {
        return { success: false, message: res.message || "Failed to delete user account." }
      }
      setDeletedUserIds((prev) => {
        const next = new Set(prev)
        next.add(targetId)
        return next
      })
      setActionBanner({
        type: "success",
        message: `Account "${targetLabel}" has been deleted.`,
      })
      return { success: true }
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

  const hasActiveFilters =
    Boolean(search) ||
    statusFilter !== "all" ||
    roleFilter !== "all" ||
    (showWorkspaceFilter && workspaceFilter !== "all")

  const statusTabs: Array<{ id: UserStatusFilter; label: string }> = [
    { id: "all", label: "All" },
    { id: "active", label: "Active" },
    { id: "inactive", label: "Inactive" },
    { id: "unverified", label: "Unverified" },
  ]

  const toolbarHeader = (
    <div className="border-b border-border/50 bg-muted/20 px-4 py-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <RiSearchLine className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            placeholder="Search name, email, phone, role, or app..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 h-9 font-mono text-xs bg-background"
          />
        </div>

        <div className="flex items-center border border-border/60 bg-background p-0.5">
          {statusTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-2.5 h-8 rounded-none font-mono text-[11px] transition-colors cursor-pointer ${
                statusFilter === tab.id
                  ? "bg-primary text-primary-foreground font-semibold"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
          className="h-9 rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
        >
          <option value="all">All Roles</option>
          {roleOptions.map((role) => (
            <option key={role} value={role}>
              {role}
            </option>
          ))}
        </select>

        {showWorkspaceFilter && (
          <select
            aria-label="Filter by workspace"
            value={workspaceFilter}
            onChange={(e) => setWorkspaceFilter(e.target.value)}
            className="h-9 rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
          >
            <option value="all">All Workspaces</option>
            {tenants.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.slug})
              </option>
            ))}
            <option value="_global">Unassigned / Global</option>
          </select>
        )}

        {hasActiveFilters && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-9 px-2.5 font-mono text-xs text-muted-foreground hover:text-foreground"
            onClick={() => {
              setSearch("")
              setStatusFilter("all")
              setRoleFilter("all")
              setWorkspaceFilter("all")
            }}
          >
            <RiRestartLine className="mr-1 size-3.5" />
            Reset
          </Button>
        )}
      </div>

      <div className="font-mono text-xs text-muted-foreground shrink-0">
        Showing <strong className="text-foreground">{filteredUsers.length}</strong> of{" "}
        <strong className="text-foreground">{visibleUsers.length}</strong> users
      </div>
    </div>
  )

  return (
    <div className="space-y-4">
      {actionBanner && (
        <div
          role={actionBanner.type === "error" ? "alert" : "status"}
          className={`flex items-center justify-between gap-2 rounded-none border px-3.5 py-2.5 font-mono text-xs ${
            actionBanner.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <span>{actionBanner.message}</span>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="cursor-pointer opacity-75 hover:opacity-100"
            aria-label="Dismiss notification"
          >
            <RiCloseLine className="size-4" />
          </button>
        </div>
      )}
      {/* Standalone App Scope Filter Dropdown (hidden when controlled by UsersDirectoryView) */}
      {!isControlledApp && appFilters.length > 2 && (
        <div className="flex flex-wrap items-center gap-2">
          <RiAppsLine className="size-4 text-muted-foreground shrink-0" />
          <label
            htmlFor="users-table-app-scope-select"
            className="font-mono text-[11px] text-muted-foreground"
          >
            App Scope:
          </label>
          <select
            id="users-table-app-scope-select"
            aria-label="Filter users by app scope"
            value={selectedApp}
            onChange={(e) => handleAppChange(e.target.value)}
            className="h-9 min-w-[200px] rounded-none border border-input bg-background px-2.5 font-mono text-xs text-foreground outline-none"
          >
            {appFilters.map((appCode) => (
              <option key={appCode} value={appCode}>
                {appCode === "all"
                  ? "All Users"
                  : appCode === "_global"
                    ? "Global / Unassigned"
                    : appCode}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Unified Directory Card */}
      <Card className="overflow-hidden rounded-none border-border/50 bg-card shadow-none">
        {toolbarHeader}

        {filteredUsers.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-10 text-center">
            <RiUserLine className="size-10 text-muted-foreground/60 mb-3" />
            <h3 className="font-heading text-base font-semibold">
              {selectedAppLabel
                ? `No Users Assigned to ${selectedAppLabel}`
                : hasActiveFilters
                  ? "No Matching Users"
                  : "No Users Found"}
            </h3>
            <p className="font-mono text-xs text-muted-foreground max-w-lg mt-1.5 leading-relaxed">
              {selectedAppLabel ? (
                selectedAppMeta?.requireAppAssignment ? (
                  <>
                    Application <code className="text-foreground">{selectedApp}</code> is set to{" "}
                    <strong className="text-foreground">Assigned Only</strong>, and no users are
                    assigned yet. Assign accounts via &quot;Create User&quot;, &quot;Invite User&quot;,
                    or the App&apos;s Users tab.
                  </>
                ) : (
                  <>
                    No users have an explicit per-app assignment for{" "}
                    <code className="text-foreground">{selectedApp}</code> yet. Since it allows{" "}
                    <strong className="text-foreground">All Active Users</strong>, any Global account
                    can currently sign in.
                  </>
                )
              ) : hasActiveFilters ? (
                "No users matched your active search, status, or role filter."
              ) : (
                "No users registered in AngkorGate Core yet."
              )}
            </p>
            {(selectedApp !== "all" || hasActiveFilters) && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                {hasActiveFilters && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSearch("")
                      setStatusFilter("all")
                      setRoleFilter("all")
                      setWorkspaceFilter("all")
                    }}
                    className="font-mono text-xs"
                  >
                    Clear Filters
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
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30">
                <TableHead className="font-mono text-xs">User</TableHead>
                <TableHead className="font-mono text-xs">Auth Method</TableHead>
                <TableHead className="font-mono text-xs">Status &amp; Verification</TableHead>
                <TableHead className="font-mono text-xs">Workspace</TableHead>
                <TableHead className="font-mono text-xs">App Access</TableHead>
                <TableHead className="font-mono text-xs">Roles</TableHead>
                <TableHead className="font-mono text-xs text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredUsers.map((u) => {
                const userAppCodes = u.appCodes || []
                const displayName = u.fullName || u.email || u.phone || "Unnamed User"
                const secondaryIdentity =
                  u.fullName && (u.email || u.phone)
                    ? u.email || u.phone
                    : u.email && u.phone
                      ? u.phone
                      : !u.email && !u.phone
                        ? `#${u.id.slice(0, 8)}`
                        : null
                const rolesList = u.roles && u.roles.length > 0 ? u.roles : ["GUEST"]

                return (
                  <TableRow key={u.id} className="font-mono text-xs hover:bg-muted/20">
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
                            {displayName}
                          </Link>
                          {secondaryIdentity && (
                            <div className="font-mono text-[11px] text-muted-foreground truncate max-w-[240px]">
                              {secondaryIdentity}
                            </div>
                          )}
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
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={u.isActive ? "outline" : "secondary"}
                          className={`font-mono text-[10px] gap-1 ${
                            u.isActive
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : "text-muted-foreground"
                          }`}
                        >
                          <span
                            className={`size-1.5 rounded-full inline-block ${
                              u.isActive ? "bg-emerald-500" : "bg-muted-foreground"
                            }`}
                          />
                          {u.isActive ? "Active" : "Inactive"}
                        </Badge>
                        {u.isEmailVerified ? (
                          <span
                            title="Email verified"
                            className="inline-flex items-center gap-0.5 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                          >
                            <RiCheckLine className="size-3" /> Verified
                          </span>
                        ) : (
                          <span
                            title="Email not yet verified"
                            className="inline-flex items-center gap-0.5 font-mono text-[10px] text-amber-600 dark:text-amber-400"
                          >
                            <RiCloseLine className="size-3" /> Unverified
                          </span>
                        )}
                      </div>
                    </TableCell>

                    <TableCell>
                      {(() => {
                        const userTenant = u.primaryTenantId
                          ? tenantMap.get(u.primaryTenantId)
                          : undefined
                        if (userTenant) {
                          return (
                            <button
                              type="button"
                              onClick={() => {
                                if (showWorkspaceFilter) setWorkspaceFilter(userTenant.id)
                              }}
                              title={`${userTenant.name} (${userTenant.slug})`}
                              className={showWorkspaceFilter ? "inline-flex cursor-pointer" : "inline-flex"}
                            >
                              <Badge
                                variant="outline"
                                className="font-mono text-[10px] gap-1 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              >
                                <RiBuilding2Line className="size-3" />
                                {userTenant.slug}
                              </Badge>
                            </button>
                          )
                        }
                        return (
                          <Badge
                            variant="secondary"
                            className="font-mono text-[10px] text-muted-foreground"
                          >
                            Global
                          </Badge>
                        )
                      })()}
                    </TableCell>

                    <TableCell>
                      <div className="flex gap-1 flex-wrap max-w-[210px]">
                        {userAppCodes.length > 0 ? (
                          userAppCodes.map((code) => {
                            const appName = appMetaMap.get(code)?.name
                            return (
                              <button
                                key={code}
                                type="button"
                                onClick={() => handleAppChange(code)}
                                title={appName ? `Filter by ${appName} (${code})` : `Filter by ${code}`}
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
                        {rolesList.map((r) => {
                          const tone = getRoleBadgeTone(r)
                          const toneClass =
                            tone === "privileged"
                              ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                              : tone === "custom"
                                ? "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                                : "text-muted-foreground"
                          return (
                            <Badge
                              key={r}
                              variant={u.roles && u.roles.length > 0 ? "outline" : "secondary"}
                              className={`font-mono text-[10px] gap-1 ${toneClass}`}
                            >
                              {tone === "privileged" && <RiShieldCheckLine className="size-3" />}
                              {r}
                            </Badge>
                          )
                        })}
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
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                disabled={loadingId === u.id}
                              >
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
                              <DropdownMenuItem onClick={() => setTransferUser(u)}>
                                <RiArrowLeftRightLine className="mr-2 size-4" /> Transfer Workspace
                              </DropdownMenuItem>
                            </DropdownMenuGroup>
                            <DropdownMenuSeparator />
                            <DropdownMenuGroup>
                              <DropdownMenuItem
                                onClick={() => setDeleteTarget(u)}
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
        )}
      </Card>

      <TransferWorkspaceDialog
        open={Boolean(transferUser)}
        onOpenChange={(next) => {
          if (!next) setTransferUser(null)
        }}
        resourceKind="user"
        resourceLabel={transferUser?.fullName || transferUser?.email || "User"}
        resourceIdentifier={transferUser?.email || transferUser?.phone || transferUser?.id || ""}
        currentTenantId={transferUser?.primaryTenantId}
        onConfirm={({ targetTenantId }) =>
          transferUserWorkspaceAction(transferUser!.id, targetTenantId)
        }
      />

      <ConfirmDeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(next) => {
          if (!next) setDeleteTarget(null)
        }}
        title="Delete User Account"
        description={
          <>
            This will permanently deactivate and soft-delete{" "}
            <strong className="text-foreground">
              {deleteTarget?.email || deleteTarget?.phone || deleteTarget?.fullName || deleteTarget?.id}
            </strong>
            .
          </>
        }
        confirmText={deleteTarget?.email || deleteTarget?.phone || deleteTarget?.id || "DELETE"}
        confirmLabel={deleteTarget?.email ? "account email" : deleteTarget?.phone ? "phone number" : "user ID"}
        consequences={[
          "All active refresh sessions and workspace memberships will be revoked immediately.",
          "Access to connected client applications (including AngkorHR) will be revoked immediately.",
        ]}
        confirmButtonLabel="Delete Account"
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
