"use client"

import { useState } from "react"
import { useSearchParams } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  RiAlertLine,
  RiCheckDoubleLine,
  RiLoader4Line,
  RiLockPasswordLine,
  RiLoginBoxLine,
} from "@remixicon/react"
import { acceptInviteAction } from "../server/users-actions"

function validateStrongPassword(password: string): string | null {
  if (password.length < 10) {
    return "Password must be at least 10 characters long."
  }
  if (!/[A-Z]/.test(password)) {
    return "Password must include at least one uppercase letter."
  }
  if (!/[a-z]/.test(password)) {
    return "Password must include at least one lowercase letter."
  }
  if (!/[0-9]/.test(password)) {
    return "Password must include at least one digit."
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return "Password must include at least one symbol."
  }
  return null
}

export function AcceptInviteForm() {
  const searchParams = useSearchParams()
  const token = searchParams.get("token")

  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activatedEmail, setActivatedEmail] = useState<string | null>(null)

  if (!token) {
    return (
      <div className="w-full max-w-sm rounded-none border border-border/60 bg-card p-6 text-center shadow-none">
        <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-none bg-destructive/10 text-destructive">
          <RiAlertLine className="size-5" />
        </div>
        <h1 className="font-heading text-xl font-bold tracking-tight text-foreground">
          Invalid Invitation Link
        </h1>
        <p className="mt-2 font-mono text-xs leading-relaxed text-muted-foreground">
          Missing invitation token. Please open the full link from your
          invitation email or request a new invite from an administrator.
        </p>
        <div className="mt-6">
          <Link href="/login" className="block w-full">
            <Button type="button" className="w-full font-mono text-xs">
              <RiLoginBoxLine className="mr-1.5 size-3.5" />
              Return to Sign In
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  if (activatedEmail !== null) {
    return (
      <div className="w-full max-w-sm rounded-none border border-border/60 bg-card p-6 text-center shadow-none">
        <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-none bg-emerald-500/10 text-emerald-500">
          <RiCheckDoubleLine className="size-5" />
        </div>
        <h1 className="font-heading text-xl font-bold tracking-tight text-foreground">
          Account Activated
        </h1>
        <p className="mt-2 font-mono text-xs leading-relaxed text-muted-foreground">
          Your password has been set and{" "}
          <span className="font-semibold text-foreground">{activatedEmail}</span>{" "}
          is now active.
        </p>
        <div className="mt-6">
          <Link href="/login" className="block w-full">
            <Button type="button" className="w-full font-mono text-xs">
              <RiLoginBoxLine className="mr-1.5 size-3.5" />
              Continue to Sign In
            </Button>
          </Link>
        </div>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    const policyError = validateStrongPassword(password)
    if (policyError) {
      setError(policyError)
      return
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.")
      return
    }

    setLoading(true)
    const res = await acceptInviteAction(token, password)
    setLoading(false)

    if (res.success) {
      setActivatedEmail(res.email || "your account")
    } else {
      setError(
        res.message || "Invitation link is invalid, expired, or already used."
      )
    }
  }

  return (
    <div className="w-full max-w-sm rounded-none border border-border/60 bg-card p-6 shadow-none">
      <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-none bg-primary/10 text-primary">
        <RiLockPasswordLine className="size-5" />
      </div>

      <div className="text-center">
        <h1 className="font-heading text-xl font-bold tracking-tight text-foreground">
          Accept Invitation
        </h1>
        <p className="mt-1 font-mono text-xs text-muted-foreground">
          Set a strong password to activate your AngkorGate account.
        </p>
      </div>

      {error && (
        <div className="mt-4 rounded-none border border-destructive/20 bg-destructive/10 p-2.5 font-mono text-xs text-destructive">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="mt-5 grid gap-4 font-mono text-xs">
        <div className="grid gap-2">
          <Label htmlFor="accept-password">Password</Label>
          <Input
            id="accept-password"
            type="password"
            placeholder="At least 10 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={10}
          />
        </div>

        <div className="grid gap-2">
          <Label htmlFor="accept-confirm-password">Confirm Password</Label>
          <Input
            id="accept-confirm-password"
            type="password"
            placeholder="Re-enter your password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            required
            minLength={10}
          />
        </div>

        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Must be at least 10 characters with uppercase, lowercase, a digit, and
          a symbol.
        </p>

        <Button type="submit" className="w-full font-mono text-xs" disabled={loading}>
          {loading ? (
            <>
              <RiLoader4Line className="mr-1.5 size-4 animate-spin" />
              Activating Account...
            </>
          ) : (
            "Activate Account"
          )}
        </Button>
      </form>
    </div>
  )
}
