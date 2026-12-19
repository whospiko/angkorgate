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
import {
  RiMailSendLine,
  RiLoader4Line,
  RiCheckDoubleLine,
} from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import type { Role } from "@/features/rbac/types/rbac.types"
import { inviteUserAction } from "../server/users-actions"
import { pickDefaultUserRole, resolveUserRoleOptions } from "../lib/role-options"
import { AppAccessMultiSelect } from "./app-access-multi-select"

interface InviteUserDialogProps {
  apps?: AppSetting[]
  availableRoles?: Role[]
  defaultAppCodes?: string[]
}

export function InviteUserDialog({
  apps,
  availableRoles,
  defaultAppCodes = [],
}: InviteUserDialogProps = {}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const [email, setEmail] = useState("")
  const [expiresInHours, setExpiresInHours] = useState(72)
  const [appCodes, setAppCodes] = useState<string[]>(defaultAppCodes)
  const roleOptions = resolveUserRoleOptions(availableRoles, appCodes)
  const [role, setRole] = useState(() => pickDefaultUserRole(roleOptions))
  const effectiveRole = roleOptions.some((o) => o.code === role)
    ? role
    : pickDefaultUserRole(roleOptions)

  const resetForm = () => {
    setEmail("")
    const nextOpts = resolveUserRoleOptions(availableRoles, defaultAppCodes)
    setRole(pickDefaultUserRole(nextOpts))
    setExpiresInHours(72)
    setAppCodes(defaultAppCodes)
    setError(null)
    setSuccessMsg(null)
  }

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setAppCodes(defaultAppCodes)
      const nextOpts = resolveUserRoleOptions(availableRoles, defaultAppCodes)
      setRole(pickDefaultUserRole(nextOpts))
      setError(null)
      setSuccessMsg(null)
    } else {
      resetForm()
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)
    setSuccessMsg(null)

    const res = await inviteUserAction({
      email,
      roles: [effectiveRole],
      appCodes: appCodes.length > 0 ? appCodes : undefined,
      expiresInHours,
    })

    setLoading(false)
    if (res.success) {
      setSuccessMsg(
        `Invitation email dispatched to ${email.trim().toLowerCase()}.`
      )
      setEmail("")
      setAppCodes(defaultAppCodes)
    } else {
      setError(res.message || "Failed to send invitation")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button variant="outline" size="sm" className="font-mono">
            <RiMailSendLine className="mr-1.5 size-4" /> Invite User
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">
              Invite User by Email
            </DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Send an onboarding link so the user can set their password and
              activate their account.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <div className="my-2 rounded-none border border-destructive/20 bg-destructive/10 p-2.5 font-mono text-xs text-destructive">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="my-2 flex items-center gap-2 rounded-none border border-emerald-500/30 bg-emerald-500/10 p-2.5 font-mono text-xs text-emerald-600 dark:text-emerald-400">
              <RiCheckDoubleLine className="size-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid gap-4 py-4 font-mono text-xs">
            <div className="grid gap-2">
              <Label htmlFor="invite-email">Email Address</Label>
              <Input
                id="invite-email"
                type="email"
                placeholder="staff@angkorgate.local"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="grid gap-2">
              <Label htmlFor="invite-role">Assigned Role</Label>
              <select
                id="invite-role"
                className="h-9 w-full rounded-none border border-input bg-background/90 px-3 py-1.5 font-mono text-xs text-foreground shadow-none outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 dark:bg-black/25"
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

            <div className="grid gap-2">
              <Label htmlFor="invite-expiry">Link Expiration</Label>
              <select
                id="invite-expiry"
                className="h-9 w-full rounded-none border border-input bg-background/90 px-3 py-1.5 font-mono text-xs text-foreground shadow-none outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/40 dark:bg-black/25"
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(Number(e.target.value))}
              >
                <option value={24}>24 hours</option>
                <option value={48}>48 hours</option>
                <option value={72}>72 hours (Default)</option>
                <option value={168}>7 days</option>
              </select>
            </div>

            <AppAccessMultiSelect
              apps={apps}
              selectedAppCodes={appCodes}
              onChange={setAppCodes}
              disabled={loading}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => handleOpenChange(false)}
              disabled={loading}
            >
              {successMsg ? "Close" : "Cancel"}
            </Button>
            <Button type="submit" size="sm" disabled={loading}>
              {loading ? (
                <>
                  <RiLoader4Line className="mr-1.5 size-4 animate-spin" /> Sending...
                </>
              ) : (
                "Send Invitation"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
