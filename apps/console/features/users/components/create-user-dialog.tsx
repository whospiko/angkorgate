"use client"

import { useState } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { RiBuilding2Line, RiUserAddLine, RiLoader4Line } from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { useTenantContext } from "@/features/tenants"
import type { Role } from "@/features/rbac/types/rbac.types"
import type { User } from "../types/users.types"
import { createUserAction } from "../server/users-actions"
import { pickDefaultUserRole, resolveUserRoleOptions } from "../lib/role-options"
import { AppAccessMultiSelect } from "./app-access-multi-select"

interface CreateUserDialogProps {
  apps?: AppSetting[]
  availableRoles?: Role[]
  defaultAppCodes?: string[]
  lockedAppCode?: string
  lockedAppName?: string
  triggerLabel?: string
  onUserCreated?: (user?: User) => void
}

export function CreateUserDialog({
  apps,
  availableRoles,
  defaultAppCodes = [],
  lockedAppCode,
  lockedAppName,
  triggerLabel = "Create User",
  onUserCreated,
}: CreateUserDialogProps = {}) {
  const effectiveDefaultAppCodes = lockedAppCode ? [lockedAppCode] : defaultAppCodes
  const { activeTenant } = useTenantContext()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [appCodes, setAppCodes] = useState<string[]>(effectiveDefaultAppCodes)
  const roleOptions = resolveUserRoleOptions(availableRoles, appCodes)
  const [role, setRole] = useState(() => pickDefaultUserRole(roleOptions))
  const effectiveRole = roleOptions.some((o) => o.code === role)
    ? role
    : pickDefaultUserRole(roleOptions)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setAppCodes(effectiveDefaultAppCodes)
      const nextOpts = resolveUserRoleOptions(availableRoles, effectiveDefaultAppCodes)
      setRole(pickDefaultUserRole(nextOpts))
      setError(null)
    } else {
      setError(null)
      setAppCodes(effectiveDefaultAppCodes)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const targetAppCodes = lockedAppCode ? [lockedAppCode] : appCodes
    const res = await createUserAction({
      email,
      password,
      ...(fullName.trim() ? { fullName: fullName.trim() } : {}),
      roles: [effectiveRole],
      appCodes: targetAppCodes.length > 0 ? targetAppCodes : undefined,
      isActive: true,
      isEmailVerified: true,
    })

    setLoading(false)
    if (res.success) {
      setOpen(false)
      setEmail("")
      setFullName("")
      setPassword("")
      setAppCodes(effectiveDefaultAppCodes)
      onUserCreated?.(res.data)
    } else {
      setError(res.message || "Failed to create user")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button size="sm" className="min-h-9 font-mono text-xs">
            <RiUserAddLine className="mr-1.5 size-4" /> {triggerLabel}
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-heading text-lg leading-snug">
              {lockedAppCode
                ? `Create User for ${lockedAppName || lockedAppCode}`
                : "Create New User Account"}
            </DialogTitle>
            <DialogDescription className="font-mono text-xs leading-relaxed">
              {lockedAppCode
                ? `Provision a new user and assign access directly to ${lockedAppCode}.`
                : "Provision a new administrative or customer user in AngkorGate Core."}
            </DialogDescription>
          </DialogHeader>

          {error && (
            <div className="font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none my-2 border border-destructive/20">
              {error}
            </div>
          )}

          <div className="grid gap-4 py-4 font-mono text-xs">
            <div className="flex items-center justify-between rounded-none border border-border/60 bg-muted/20 px-3 py-2">
              <span className="text-muted-foreground">Target Workspace</span>
              <Badge variant="outline" className="font-mono text-[11px] gap-1">
                <RiBuilding2Line className="size-3 text-primary" />
                {activeTenant
                  ? `${activeTenant.name} (${activeTenant.slug})`
                  : "Global Directory (All Workspaces)"}
              </Badge>
            </div>

            <div className="grid gap-2">
              <Label htmlFor="user-full-name">Full Name (optional)</Label>
              <Input
                id="user-full-name"
                type="text"
                placeholder="Sok Dara"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="user-email">Email Address</Label>
              <Input
                id="user-email"
                type="email"
                placeholder="developer@angkorgate.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="user-password">Temporary Password</Label>
              <Input
                id="user-password"
                type="password"
                placeholder="At least 8 characters"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={8}
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="user-role">Primary Role</Label>
              <select
                id="user-role"
                className="w-full h-9 rounded-none border border-input bg-background/90 dark:bg-black/25 px-3 py-1.5 font-mono text-xs text-foreground shadow-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 outline-none"
                value={effectiveRole}
                onChange={(e) => setRole(e.target.value)}
              >
                {roleOptions.map((opt) => (
                  <option key={opt.code} value={opt.code}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {lockedAppCode ? (
              <div className="flex items-center justify-between rounded-none border border-primary/30 bg-primary/5 px-3 py-2">
                <span className="text-muted-foreground">Assigned App</span>
                <Badge variant="outline" className="border-primary/40 font-mono text-[11px] text-primary">
                  {lockedAppName ? `${lockedAppName} (${lockedAppCode})` : lockedAppCode}
                </Badge>
              </div>
            ) : (
              <AppAccessMultiSelect
                apps={apps}
                selectedAppCodes={appCodes}
                onChange={setAppCodes}
                disabled={loading}
              />
            )}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setOpen(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> Provisioning...
                </>
              ) : (
                "Create Account"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
