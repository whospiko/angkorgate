"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getPublicCoreUrl } from "@/lib/env"
import {
  RiAlertLine,
  RiCheckDoubleLine,
  RiLoader4Line,
  RiLoginBoxLine,
  RiMailCheckLine,
  RiRefreshLine,
  RiShieldCheckLine,
} from "@remixicon/react"

type VerifyStatus = "verifying" | "verified" | "error" | "missing_token"

export function VerifyEmailCard() {
  const searchParams = useSearchParams()
  const token = searchParams.get("token")
  const appCode = searchParams.get("app")

  const [status, setStatus] = useState<VerifyStatus>(
    token ? "verifying" : "missing_token"
  )
  const [message, setMessage] = useState<string>(
    token ? "Verifying your email address..." : "Missing verification token."
  )
  const [resendEmail, setResendEmail] = useState("")
  const [resending, setResending] = useState(false)
  const [resendNotice, setResendNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!token) return
    let cancelled = false

    const coreUrl = getPublicCoreUrl()
    fetch(`${coreUrl}/auth/verify-email`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ token }),
    })
      .then(async (res) => {
        const raw = (await res.json().catch(() => ({}))) as {
          data?: { message?: string }
          message?: string | string[]
        }
        const msg = Array.isArray(raw?.message)
          ? raw.message.join(", ")
          : raw?.data?.message || raw?.message

        if (cancelled) return
        if (!res.ok) {
          setStatus("error")
          setMessage(msg || "Verification link is invalid or has expired.")
        } else {
          setStatus("verified")
          setMessage(msg || "Email verified successfully! You can now sign in.")
        }
      })
      .catch(() => {
        if (cancelled) return
        setStatus("error")
        setMessage("Unable to contact authentication service.")
      })

    return () => {
      cancelled = true
    }
  }, [token])

  const loginHref = appCode ? `/login?app=${encodeURIComponent(appCode)}` : "/login"

  const handleResend = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!resendEmail.trim()) return
    setResending(true)
    setResendNotice(null)
    try {
      const coreUrl = getPublicCoreUrl()
      const res = await fetch(`${coreUrl}/auth/resend-verification`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ email: resendEmail.trim() }),
      })
      const raw = (await res.json().catch(() => ({}))) as {
        data?: { message?: string }
        message?: string
      }
      setResendNotice(
        raw?.data?.message ||
          raw?.message ||
          "Verification link sent if your account is still unverified."
      )
    } catch {
      setResendNotice("Failed to resend verification email.")
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="w-full max-w-md border border-border/85 bg-card p-6 sm:p-8">
      <div className="flex flex-col gap-5 text-center">
        <div className="mx-auto flex size-12 items-center justify-center border border-border/80 bg-muted/40">
          {status === "verifying" ? (
            <RiLoader4Line className="size-6 animate-spin text-primary" />
          ) : status === "verified" ? (
            <RiMailCheckLine className="size-6 text-emerald-500" />
          ) : (
            <RiAlertLine className="size-6 text-destructive" />
          )}
        </div>

        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
            <RiShieldCheckLine className="size-3.5 text-primary" />
            <span>Email Verification</span>
          </div>
          <h1 className="font-heading text-xl font-bold text-foreground">
            {status === "verifying"
              ? "Verifying Email..."
              : status === "verified"
                ? "Email Verified"
                : "Verification Failed"}
          </h1>
          <p className="font-mono text-xs leading-relaxed text-muted-foreground">
            {message}
          </p>
        </div>

        {status === "verified" && (
          <Button
            className="w-full gap-2 font-mono"
            render={<Link href={loginHref} />}
          >
            <RiLoginBoxLine className="size-4" />
            Continue to Sign In
          </Button>
        )}

        {(status === "error" || status === "missing_token") && (
          <div className="space-y-3 border-t border-border/60 pt-4 text-left">
            <p className="font-mono text-[11px] text-muted-foreground">
              Need a fresh verification link? Enter your email address below:
            </p>
            <form onSubmit={handleResend} className="flex gap-2">
              <Input
                type="email"
                required
                placeholder="you@example.com"
                value={resendEmail}
                onChange={(e) => setResendEmail(e.target.value)}
                className="font-mono text-xs"
              />
              <Button
                type="submit"
                variant="outline"
                disabled={resending}
                className="shrink-0 gap-1.5 font-mono text-xs"
              >
                {resending ? (
                  <RiLoader4Line className="size-3.5 animate-spin" />
                ) : (
                  <RiRefreshLine className="size-3.5" />
                )}
                Resend
              </Button>
            </form>
            {resendNotice && (
              <div className="flex items-center gap-2 border border-border/70 bg-muted/40 p-2.5 font-mono text-[11px] text-foreground">
                <RiCheckDoubleLine className="size-3.5 shrink-0 text-primary" />
                <span>{resendNotice}</span>
              </div>
            )}
            <Button
              variant="ghost"
              className="w-full font-mono text-xs"
              render={<Link href={loginHref} />}
            >
              Back to Sign In
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
