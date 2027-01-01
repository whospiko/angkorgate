"use client"

import { useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Badge } from "@/components/ui/badge"
import {
  RiAddLine,
  RiAlertLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBinLine,
  RiGroupLine,
  RiLoader4Line,
  RiRefreshLine,
  RiSearchLine,
  RiShieldUserLine,
  RiUserAddLine,
} from "@remixicon/react"
import { UserSelect } from "@/features/users/components/user-select"
import { CreateUserDialog } from "@/features/users/components/create-user-dialog"
import type { User } from "@/features/users/types/users.types"
import type { Role } from "@/features/rbac/types/rbac.types"
import type { AppAssignedUser } from "../types/apps.types"
import {
  assignAppUserAction,
  getAppUsersAction,
  removeAppUserAction,
  setAppUsersAction,
  updateAppAction,
} from "../server/apps-actions"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"
import { AppUserRolesDialog } from "./detail/app-user-roles-dialog"

interface ClientUsersTabProps {
  appCode: string
  appName?: string
  availableRoles?: Role[]
  requireAppAssignment: boolean
  onRequireAppAssignmentChange: (next: boolean) => void
  assignedUsers: AppAssignedUser[]
  loadingUsers: boolean
  usersError: string | null
  onAssignedUsersChange: (users: AppAssignedUser[]) => void
  onReloadUsers: () => void
}

export function ClientUsersTab({
  appCode,
  appName,
  availableRoles = [],
  requireAppAssignment,
  onRequireAppAssignmentChange,
  assignedUsers,
  loadingUsers,
  usersError,
  onAssignedUsersChange,
  onReloadUsers,
}: ClientUsersTabProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedUserId, setSelectedUserId] = useState("")
  const [selectedUserObj, setSelectedUserObj] = useState<User | undefined>(undefined)
  const [togglingPolicy, setTogglingPolicy] = useState(false)
  const [assigning, setAssigning] = useState(false)
  const [removingUserId, setRemovingUserId] = useState<string | null>(null)
  const [roleDialogUser, setRoleDialogUser] = useState<AppAssignedUser | null>(null)
  const [removeTarget, setRemoveTarget] = useState<
    | { mode: "one"; user: AppAssignedUser }
    | { mode: "all" }
    | null
  >(null)
  const [clearingAll, setClearingAll] = useState(false)
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  )

  const excludedUserIds = useMemo(
    () => assignedUsers.map((u) => u.id),
    [assignedUsers]
  )

  const appScopedRoleCodes = useMemo(
    () => new Set(availableRoles.filter((r) => r.appCode === appCode).map((r) => r.code)),
    [availableRoles, appCode]
  )

  const createUserRoleOptions = useMemo(
    () => availableRoles.filter((r) => r.appCode === appCode || !r.appCode),
    [availableRoles, appCode]
  )

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return assignedUsers
    return assignedUsers.filter((u) => {
      const haystack = [
        u.email || "",
        u.fullName || "",
        u.phone || "",
        u.id,
        ...(u.roles ?? []),
      ]
        .join(" ")
        .toLowerCase()
      return haystack.includes(q)
    })
  }, [assignedUsers, searchQuery])

  const handleToggleRequireAssignment = async (next: boolean) => {
    setTogglingPolicy(true)
    setFeedback(null)
    const previous = requireAppAssignment
    onRequireAppAssignmentChange(next)

    const res = await updateAppAction(appCode, { requireAppAssignment: next })
    setTogglingPolicy(false)

    if (res.success) {
      setFeedback({
        type: "success",
        text: next
          ? "Access restriction enabled. Only assigned users can sign in."
          : "Access restriction disabled. All active users can sign in.",
      })
    } else {
      onRequireAppAssignmentChange(previous)
      setFeedback({
        type: "error",
        text: res.message || "Failed to update user assignment requirement.",
      })
    }
  }

  const handleAssignUser = async () => {
    if (!selectedUserId) return
    setAssigning(true)
    setFeedback(null)

    const res = await assignAppUserAction(appCode, selectedUserId)
    if (res.success) {
      const refreshed = await getAppUsersAction(appCode)
      if (refreshed.success && refreshed.data) {
        onAssignedUsersChange(refreshed.data.users)
      } else if (selectedUserObj) {
        onAssignedUsersChange([
          {
            id: selectedUserObj.id,
            email: selectedUserObj.email,
            phone: selectedUserObj.phone,
            fullName: selectedUserObj.fullName,
            isActive: selectedUserObj.isActive,
            assignedAt: res.data?.assignedAt || new Date().toISOString(),
            assignedBy: res.data?.assignedBy ?? null,
            roles: selectedUserObj.roles ?? [],
            appRoles: (selectedUserObj.roles ?? []).filter((c) => appScopedRoleCodes.has(c)),
          },
          ...assignedUsers.filter((u) => u.id !== selectedUserObj.id),
        ])
      }
      setSelectedUserId("")
      setSelectedUserObj(undefined)
      setFeedback({
        type: "success",
        text: `Assigned ${selectedUserObj?.email || selectedUserObj?.fullName || "user"} to ${appCode}.`,
      })
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Failed to assign user.",
      })
    }

    setAssigning(false)
  }

  const handleConfirmRemove = async () => {
    if (!removeTarget) return { success: false, message: "No user target selected." }
    setFeedback(null)

    if (removeTarget.mode === "one") {
      const user = removeTarget.user
      setRemovingUserId(user.id)
      const res = await removeAppUserAction(appCode, user.id)
      setRemovingUserId(null)

      if (res.success) {
        onAssignedUsersChange(assignedUsers.filter((u) => u.id !== user.id))
        setFeedback({
          type: "success",
          text: `Removed ${user.email || user.fullName || user.id} from ${appCode}.`,
        })
        return { success: true }
      }
      return {
        success: false,
        message: res.message || "Failed to remove user assignment.",
      }
    }

    if (assignedUsers.length === 0) return { success: true }
    setClearingAll(true)
    const res = await setAppUsersAction(appCode, [])
    setClearingAll(false)

    if (res.success) {
      onAssignedUsersChange(res.data?.users ?? [])
      setFeedback({
        type: "success",
        text: `Cleared all user assignments for ${appCode}.`,
      })
      return { success: true }
    }
    return {
      success: false,
      message: res.message || "Failed to clear assigned users.",
    }
  }

  const handleRolesUpdated = (userId: string, nextRoles: string[], nextAppRoles: string[]) => {
    onAssignedUsersChange(
      assignedUsers.map((u) =>
        u.id === userId ? { ...u, roles: nextRoles, appRoles: nextAppRoles } : u
      )
    )
    const target = assignedUsers.find((u) => u.id === userId)
    setFeedback({
      type: "success",
      text: `Updated roles for ${target?.email || target?.fullName || userId} in ${appCode}.`,
    })
  }

  return (
    <div className="space-y-4">
      {/* Access Policy Instant Toggle Card */}
      <div className="rounded-none border border-border/60 bg-card/70 p-4 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <RiShieldUserLine className="size-4 text-primary" />
              <span className="font-heading text-sm font-semibold leading-snug text-foreground">
                Require User Assignment
              </span>
              <Badge
                variant="outline"
                className={
                  requireAppAssignment
                    ? "font-mono text-[10px] border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400"
                    : "font-mono text-[10px] border-border/60 text-muted-foreground"
                }
              >
                {requireAppAssignment ? "Restricted" : "Open to All Active Users"}
              </Badge>
            </div>
            <p className="text-[11px] text-muted-foreground font-sans leading-relaxed">
              Only users explicitly assigned below can sign in to this application. Leave off to allow all active users.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {togglingPolicy && <RiLoader4Line className="size-3.5 animate-spin text-primary" />}
            <Switch
              checked={requireAppAssignment}
              disabled={togglingPolicy}
              onCheckedChange={handleToggleRequireAssignment}
              aria-label="Require User Assignment"
            />
          </div>
        </div>
      </div>

      {/* Warning banner when restriction is active with 0 assigned users */}
      {requireAppAssignment && !loadingUsers && assignedUsers.length === 0 && (
        <div className="rounded-none border border-amber-500/40 bg-amber-500/10 px-3.5 py-3 text-xs text-amber-800 dark:text-amber-200 flex items-start gap-2.5">
          <RiAlertLine className="size-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
          <div className="space-y-0.5 font-sans">
            <div className="font-semibold font-mono text-[11px] uppercase tracking-wider">
              No Users Assigned
            </div>
            <p className="text-[11px] leading-relaxed">
              <strong>Require User Assignment</strong> is enabled, but 0 users are currently assigned. Nobody will be able to sign in to{" "}
              <code className="font-mono font-semibold">{appCode}</code> until at least one user is assigned or created below.
            </p>
          </div>
        </div>
      )}

      {usersError && (
        <div className="rounded-none border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-xs font-sans text-destructive flex items-center justify-between gap-2">
          <span>{usersError}</span>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onReloadUsers}
            className="h-7 px-2 font-mono text-[11px]"
          >
            <RiRefreshLine className="size-3.5 mr-1" /> Retry
          </Button>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-none border px-3.5 py-2.5 text-xs font-sans flex items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <RiCheckLine className="size-4 shrink-0" />
            ) : (
              <RiAlertLine className="size-4 shrink-0" />
            )}
            {feedback.text}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
          >
            <RiCloseLine className="size-4" />
          </button>
        </div>
      )}

      {/* Assign Existing User Picker + Direct Create User Inside App */}
      <div className="rounded-none border border-border/60 bg-muted/20 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
            <RiUserAddLine className="size-3.5 text-primary" />
            <span>Assign or Create User in {appName || appCode}</span>
          </div>
          <CreateUserDialog
            lockedAppCode={appCode}
            lockedAppName={appName}
            availableRoles={createUserRoleOptions}
            triggerLabel="Create User"
            onUserCreated={(created) => {
              setFeedback({
                type: "success",
                text: `Created ${created?.email || "new user"} and assigned to ${appCode}.`,
              })
              onReloadUsers()
            }}
          />
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
          <UserSelect
            value={selectedUserId}
            onValueChange={(uid, user) => {
              setSelectedUserId(uid)
              setSelectedUserObj(user)
            }}
            excludedUserIds={excludedUserIds}
            excludedLabel="Assigned"
            disableExcluded={true}
            placeholder="Search existing user by email, name, or role..."
            allowClear
          />
          <Button
            type="button"
            size="sm"
            onClick={handleAssignUser}
            disabled={!selectedUserId || assigning}
            className="h-9 px-3 font-mono text-xs gap-1.5 shrink-0"
          >
            {assigning ? (
              <RiLoader4Line className="size-3.5 animate-spin" />
            ) : (
              <RiAddLine className="size-3.5" />
            )}
            Assign User
          </Button>
        </div>
      </div>

      {/* Assigned Users Search + List */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="relative flex-1 min-w-[200px]">
            <RiSearchLine className="absolute left-3 top-1/2 -translate-y-1/2 size-3.5 text-muted-foreground/60" />
            <Input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter assigned users by email, name, phone, or role..."
              className="pl-9 h-9 font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onReloadUsers}
              disabled={loadingUsers}
              className="h-9 px-2.5 font-mono text-xs gap-1"
              title="Refresh assigned users"
            >
              <RiRefreshLine className={`size-3.5 ${loadingUsers ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            {assignedUsers.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRemoveTarget({ mode: "all" })}
                disabled={clearingAll}
                className="h-9 px-2.5 font-mono text-xs text-destructive hover:text-destructive border-destructive/30 hover:bg-destructive/10"
              >
                {clearingAll ? (
                  <RiLoader4Line className="size-3.5 animate-spin mr-1" />
                ) : (
                  <RiDeleteBinLine className="size-3.5 mr-1" />
                )}
                Clear All
              </Button>
            )}
          </div>
        </div>

        <div className="rounded-none border border-border/60 bg-card overflow-hidden">
          {loadingUsers ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs font-mono text-muted-foreground">
              <RiLoader4Line className="size-4 animate-spin" />
              Loading assigned users...
            </div>
          ) : assignedUsers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-10 px-4 text-center">
              <RiGroupLine className="size-8 text-muted-foreground/50 mb-2" />
              <p className="font-mono text-xs font-medium text-foreground">
                No users explicitly assigned
              </p>
              <p className="font-sans text-[11px] text-muted-foreground mt-1 max-w-sm">
                Use <strong>Create User</strong> or the user picker above to grant users access and manage their roles directly in{" "}
                <code className="font-mono text-foreground">{appCode}</code>.
              </p>
            </div>
          ) : filteredUsers.length === 0 ? (
            <div className="py-8 text-center text-xs font-mono text-muted-foreground">
              No assigned users match &ldquo;{searchQuery}&rdquo;.
            </div>
          ) : (
            <div className="divide-y divide-border/50 max-h-[460px] overflow-y-auto">
              {filteredUsers.map((user) => {
                const displayPrimary = user.email || user.phone || user.id
                const isRemoving = removingUserId === user.id
                const allUserRoles = user.roles ?? []
                const userAppRoles =
                  user.appRoles ?? allUserRoles.filter((code) => appScopedRoleCodes.has(code))
                const userGlobalOrOtherRoles = allUserRoles.filter(
                  (code) => !userAppRoles.includes(code)
                )

                return (
                  <div
                    key={user.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-muted/20 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-foreground truncate">
                          {displayPrimary}
                        </span>
                        <Badge
                          variant={user.isActive ? "outline" : "secondary"}
                          className="font-mono text-[10px] py-0 h-4"
                        >
                          {user.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {userAppRoles.map((code) => (
                          <Badge
                            key={`app-${code}`}
                            variant="outline"
                            className="h-4 rounded-none border-primary/40 bg-primary/10 px-1.5 py-0 font-mono text-[10px] text-primary"
                          >
                            {code}
                          </Badge>
                        ))}
                        {userGlobalOrOtherRoles.slice(0, 3).map((code) => (
                          <Badge
                            key={`global-${code}`}
                            variant="outline"
                            className="h-4 rounded-none border-border/60 px-1.5 py-0 font-mono text-[10px] text-muted-foreground"
                          >
                            {code}
                          </Badge>
                        ))}
                        {userGlobalOrOtherRoles.length > 3 && (
                          <Badge
                            variant="outline"
                            className="h-4 rounded-none border-border/60 px-1.5 py-0 font-mono text-[10px] text-muted-foreground"
                          >
                            +{userGlobalOrOtherRoles.length - 3}
                          </Badge>
                        )}
                        {allUserRoles.length === 0 && (
                          <span className="font-mono text-[10px] text-muted-foreground/80">
                            No roles assigned
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground font-sans flex-wrap">
                        {user.fullName && <span>{user.fullName}</span>}
                        {user.fullName && user.assignedAt && <span>•</span>}
                        {user.assignedAt && (
                          <span className="font-mono text-[10px]">
                            Assigned {new Date(user.assignedAt).toLocaleDateString()}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setRoleDialogUser(user)}
                        className="h-7 px-2 font-mono text-[11px] gap-1"
                      >
                        <RiShieldUserLine className="size-3.5 text-primary" />
                        Roles
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={isRemoving}
                        onClick={() => setRemoveTarget({ mode: "one", user })}
                        className="h-7 px-2 font-mono text-[11px] text-muted-foreground hover:text-destructive hover:bg-destructive/10 shrink-0"
                      >
                        {isRemoving ? (
                          <RiLoader4Line className="size-3.5 animate-spin" />
                        ) : (
                          <>
                            <RiDeleteBinLine className="size-3.5 mr-1" />
                            Remove
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>

      <AppUserRolesDialog
        open={Boolean(roleDialogUser)}
        onOpenChange={(next) => {
          if (!next) setRoleDialogUser(null)
        }}
        appCode={appCode}
        appName={appName}
        user={roleDialogUser}
        availableRoles={availableRoles}
        onUpdated={handleRolesUpdated}
      />

      <ConfirmDeleteDialog
        open={Boolean(removeTarget)}
        onOpenChange={(next) => {
          if (!next) setRemoveTarget(null)
        }}
        title={
          removeTarget?.mode === "all"
            ? "Remove All Assigned Users"
            : "Remove User Access"
        }
        description={
          removeTarget?.mode === "all" ? (
            <>
              Remove all <strong className="text-foreground">{assignedUsers.length}</strong>{" "}
              assigned user(s) from{" "}
              <code className="font-mono text-foreground">{appCode}</code>?
            </>
          ) : (
            <>
              Remove{" "}
              <strong className="text-foreground">
                {removeTarget?.user.email ||
                  removeTarget?.user.fullName ||
                  removeTarget?.user.id}
              </strong>{" "}
              from <code className="font-mono text-foreground">{appCode}</code>?
            </>
          )
        }
        confirmText={
          removeTarget?.mode === "all"
            ? "REMOVE ALL"
            : removeTarget?.user.email || removeTarget?.user.phone || "REMOVE"
        }
        confirmLabel={
          removeTarget?.mode === "one" && removeTarget.user.email
            ? "user email"
            : undefined
        }
        confirmButtonLabel={
          removeTarget?.mode === "all" ? "Remove All Users" : "Remove User"
        }
        onConfirm={handleConfirmRemove}
      />
    </div>
  )
}
