"use client"

import { useMemo, useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Checkbox } from "@/components/ui/checkbox"
import {
  RiApps2Line,
  RiGlobalLine,
  RiLoader4Line,
  RiSaveLine,
  RiShieldUserLine,
} from "@remixicon/react"
import type { Role } from "@/features/rbac/types/rbac.types"
import { replaceUserRolesAction } from "@/features/users/server/users-actions"
import type { AppAssignedUser } from "../../types/apps.types"

interface AppUserRolesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  appCode: string
  appName?: string
  user: AppAssignedUser | null
  availableRoles: Role[]
  onUpdated: (userId: string, nextRoles: string[], nextAppRoles: string[]) => void
}

export function AppUserRolesDialog({
  open,
  onOpenChange,
  appCode,
  appName,
  user,
  availableRoles,
  onUpdated,
}: AppUserRolesDialogProps) {
  const [selectedRoles, setSelectedRoles] = useState<string[]>([])
  const [prevUserKey, setPrevUserKey] = useState<string>("")
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentKey = open && user ? `${user.id}:${(user.roles ?? []).join(",")}` : ""
  if (currentKey && currentKey !== prevUserKey) {
    setPrevUserKey(currentKey)
    setSelectedRoles(user?.roles ?? [])
    setError(null)
  } else if (!open && prevUserKey) {
    setPrevUserKey("")
  }

  const appScopedRoles = useMemo(
    () => availableRoles.filter((r) => r.appCode === appCode),
    [availableRoles, appCode]
  )

  const globalRoles = useMemo(
    () => availableRoles.filter((r) => !r.appCode),
    [availableRoles]
  )

  const otherAppRoleCodes = useMemo(() => {
    const visibleCodes = new Set([...appScopedRoles, ...globalRoles].map((r) => r.code))
    return selectedRoles.filter((code) => !visibleCodes.has(code))
  }, [appScopedRoles, globalRoles, selectedRoles])

  const toggleRole = (code: string) => {
    setSelectedRoles((prev) =>
      prev.includes(code) ? prev.filter((item) => item !== code) : [...prev, code]
    )
  }

  const handleSave = async () => {
    if (!user) return
    setSaving(true)
    setError(null)

    const res = await replaceUserRolesAction(user.id, selectedRoles)
    setSaving(false)

    if (res.success) {
      const appRoleCodeSet = new Set(appScopedRoles.map((r) => r.code))
      const nextAppRoles = selectedRoles.filter((c) => appRoleCodeSet.has(c))
      onUpdated(user.id, selectedRoles, nextAppRoles)
      onOpenChange(false)
    } else {
      setError(res.message || "Failed to update user roles.")
    }
  }

  const displayName = user?.fullName || user?.email || user?.phone || user?.id || ""

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-heading text-base leading-snug">
            <RiShieldUserLine className="size-4 text-primary" />
            Manage Roles — {displayName}
          </DialogTitle>
          <DialogDescription className="font-mono text-xs leading-relaxed">
            Update roles for <strong className="text-foreground">{appName || appCode}</strong>{" "}
            without leaving this app. Roles assigned to other applications are preserved.
          </DialogDescription>
        </DialogHeader>

        {error && (
          <div className="rounded-none border border-destructive/30 bg-destructive/10 px-3 py-2 font-mono text-xs text-destructive">
            {error}
          </div>
        )}

        <div className="space-y-4 py-2">
          {/* App-Scoped Roles */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-foreground">
                <RiApps2Line className="size-3.5 text-primary" />
                {appCode} Roles ({appScopedRoles.length})
              </span>
              <Badge
                variant="outline"
                className="rounded-none border-primary/30 bg-primary/10 font-mono text-[10px] text-primary"
              >
                App Scoped
              </Badge>
            </div>

            {appScopedRoles.length === 0 ? (
              <div className="rounded-none border border-dashed border-border/60 bg-muted/20 px-3 py-4 text-center font-mono text-[11px] text-muted-foreground">
                No dedicated roles created for <code className="text-foreground">{appCode}</code> yet.
                Create them in the <strong>Roles &amp; Permissions</strong> tab.
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {appScopedRoles.map((role) => {
                  const checked = selectedRoles.includes(role.code)
                  const permCount = role.permissions?.length ?? 0
                  return (
                    <label
                      key={role.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-none border p-2.5 transition-colors ${
                        checked
                          ? "border-primary/50 bg-primary/5"
                          : "border-border/60 hover:bg-muted/30"
                      }`}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleRole(role.code)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold text-foreground break-all">
                            {role.code}
                          </span>
                          <Badge variant="secondary" className="h-4 px-1 font-mono text-[9px]">
                            {permCount}P
                          </Badge>
                        </div>
                        <div className="truncate font-sans text-[11px] text-muted-foreground">
                          {role.name}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          {/* Platform Global Roles */}
          {globalRoles.length > 0 && (
            <div className="space-y-2 border-t border-border/50 pt-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-muted-foreground">
                  <RiGlobalLine className="size-3.5" />
                  Platform Global Roles ({globalRoles.length})
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">
                  Shared across apps
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {globalRoles.map((role) => {
                  const checked = selectedRoles.includes(role.code)
                  return (
                    <label
                      key={role.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-none border p-2.5 transition-colors ${
                        checked
                          ? "border-border bg-muted/40"
                          : "border-border/50 hover:bg-muted/20"
                      }`}
                    >
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => toggleRole(role.code)}
                        className="mt-0.5"
                      />
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <span className="font-mono text-xs font-medium text-foreground">
                          {role.code}
                        </span>
                        <div className="truncate font-sans text-[11px] text-muted-foreground">
                          {role.name}
                        </div>
                      </div>
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          {/* Preserved other-app roles notice */}
          {otherAppRoleCodes.length > 0 && (
            <div className="rounded-none border border-border/60 bg-muted/20 px-3 py-2 font-mono text-[11px] text-muted-foreground">
              Preserved roles from other apps:{" "}
              <span className="text-foreground">{otherAppRoleCodes.join(", ")}</span>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={handleSave}
            disabled={saving}
            className="gap-1.5 font-mono text-xs"
          >
            {saving ? (
              <>
                <RiLoader4Line className="size-3.5 animate-spin" /> Saving...
              </>
            ) : (
              <>
                <RiSaveLine className="size-3.5" /> Save Roles
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
