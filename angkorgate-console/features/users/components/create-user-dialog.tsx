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
import { RiUserAddLine, RiLoader4Line } from "@remixicon/react"
import type { AppSetting } from "@/features/apps/types/apps.types"
import { createUserAction } from "../server/users-actions"
import { AppAccessMultiSelect } from "./app-access-multi-select"

interface CreateUserDialogProps {
  apps?: AppSetting[]
  defaultAppCodes?: string[]
}

export function CreateUserDialog({
  apps,
  defaultAppCodes = [],
}: CreateUserDialogProps = {}) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [role, setRole] = useState("ADMIN")
  const [appCodes, setAppCodes] = useState<string[]>(defaultAppCodes)

  const handleOpenChange = (next: boolean) => {
    setOpen(next)
    if (next) {
      setAppCodes(defaultAppCodes)
      setError(null)
    } else {
      setError(null)
      setAppCodes(defaultAppCodes)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError(null)

    const res = await createUserAction({
      email,
      password,
      roles: [role],
      appCodes: appCodes.length > 0 ? appCodes : undefined,
      isActive: true,
      isEmailVerified: true,
    })

    setLoading(false)
    if (res.success) {
      setOpen(false)
      setEmail("")
      setPassword("")
      setAppCodes(defaultAppCodes)
    } else {
      setError(res.message || "Failed to create user")
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger
        render={
          <Button size="sm" className="font-mono">
            <RiUserAddLine className="mr-1.5 size-4" /> Create User
          </Button>
        }
      />
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle className="font-heading text-lg">Create New User Account</DialogTitle>
            <DialogDescription className="font-mono text-xs">
              Provision a new administrative or customer user in AngkorGate Core.
            </DialogDescription>
          </DialogHeader>

          {error && (
            <div className="font-mono text-xs text-destructive bg-destructive/10 p-2.5 rounded-none my-2 border border-destructive/20">
              {error}
            </div>
          )}

          <div className="grid gap-4 py-4 font-mono text-xs">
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
                value={role}
                onChange={(e) => setRole(e.target.value)}
              >
                <option value="ADMIN">ADMIN (Full Access)</option>
                <option value="DOCTOR">DOCTOR</option>
                <option value="RECEPTIONIST">RECEPTIONIST</option>
                <option value="ACCOUNTANT">ACCOUNTANT</option>
                <option value="CUSTOMER">CUSTOMER</option>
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
