"use client"

import * as React from "react"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  RiArrowRightLine,
  RiCheckboxCircleLine,
  RiCloseCircleLine,
  RiCodeBoxLine,
  RiLoader4Line,
  RiTimeLine,
} from "@remixicon/react"
import type { MyDeveloperRequestStatus } from "../types/developer-requests.types"
import {
  getMyDeveloperRequestStatusAction,
  submitDeveloperRequestAction,
} from "../server/developer-requests-actions"

export function AccountDeveloperRequestCard({
  initialStatus,
  userRoles = [],
  consoleHref = "/dashboard",
}: {
  initialStatus?: MyDeveloperRequestStatus
  userRoles?: string[]
  consoleHref?: string
}) {
  const defaultIsDev = userRoles.some((r) =>
    ["DEVELOPER", "ADMIN", "SUPER_ADMIN"].includes(r.toUpperCase())
  )
  const [status, setStatus] = React.useState<MyDeveloperRequestStatus>(
    initialStatus ?? {
      isDeveloper: defaultIsDev,
      hasPendingRequest: false,
      latestRequest: null,
      requests: [],
    }
  )
  const [loading, setLoading] = React.useState(!initialStatus)
  const [submitting, setSubmitting] = React.useState(false)
  const [reason, setReason] = React.useState("")
  const [organizationName, setOrganizationName] = React.useState("")
  const [intendedApp, setIntendedApp] = React.useState("")
  const [feedback, setFeedback] = React.useState<{
    type: "success" | "error"
    text: string
  } | null>(null)

  const refresh = React.useCallback(async () => {
    const next = await getMyDeveloperRequestStatusAction()
    setStatus(next)
    setLoading(false)
  }, [])

  React.useEffect(() => {
    let active = true
    getMyDeveloperRequestStatusAction()
      .then((next) => {
        if (!active) return
        setStatus(next)
        setLoading(false)
      })
      .catch(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitting(true)
    setFeedback(null)

    const res = await submitDeveloperRequestAction({
      reason,
      organizationName,
      intendedApp,
    })

    if (res.success) {
      setFeedback({
        type: "success",
        text:
          res.message ||
          "Request submitted. Admins have been notified for review.",
      })
      setReason("")
      setOrganizationName("")
      setIntendedApp("")
      await refresh()
      window.dispatchEvent(new Event("angkorgate:notifications-refresh"))
    } else {
      setFeedback({
        type: "error",
        text: res.message || "Could not submit your request.",
      })
    }
    setSubmitting(false)
  }

  if (loading) {
    return (
      <Card className="rounded-none border border-border bg-card shadow-none">
        <CardContent className="flex items-center gap-2 py-8 font-mono text-xs text-muted-foreground">
          <RiLoader4Line className="size-4 animate-spin text-primary" />
          <span>Loading developer access status...</span>
        </CardContent>
      </Card>
    )
  }

  if (status.isDeveloper || defaultIsDev) {
    return (
      <Card className="rounded-none border border-emerald-500/35 bg-card shadow-none">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
              <RiCheckboxCircleLine className="size-5 text-emerald-600 dark:text-emerald-400" />
              Developer Access Active
            </CardTitle>
            <Badge
              variant="outline"
              className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
            >
              APPROVED
            </Badge>
          </div>
          <CardDescription className="font-mono text-xs">
            Your account can manage OIDC clients, API keys, webhooks, and developer tools.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            className="gap-1.5 rounded-none font-mono text-xs"
            render={<Link href={consoleHref} />}
          >
            <span>Open Admin / Developer Console</span>
            <RiArrowRightLine className="size-3.5" />
          </Button>
        </CardContent>
      </Card>
    )
  }

  const latest = status.latestRequest

  return (
    <div className="space-y-4">
      {feedback && (
        <div
          className={`flex items-center gap-2 rounded-none border p-3 font-mono text-xs ${
            feedback.type === "success"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/40 bg-destructive/10 text-destructive"
          }`}
        >
          {feedback.type === "success" ? (
            <RiCheckboxCircleLine className="size-4 shrink-0" />
          ) : (
            <RiCloseCircleLine className="size-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {status.hasPendingRequest && latest ? (
        <Card className="rounded-none border border-amber-500/40 bg-amber-500/5 shadow-none">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
                <RiTimeLine className="size-5 text-amber-600 dark:text-amber-400" />
                Developer Request Pending Review
              </CardTitle>
              <Badge
                variant="outline"
                className="border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-700 dark:text-amber-300"
              >
                PENDING
              </Badge>
            </div>
            <CardDescription className="font-mono text-xs">
              Submitted on {new Date(latest.createdAt).toLocaleString()}. Administrators have been notified and you will receive a bell alert once reviewed.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 border-t border-amber-500/20 pt-4 font-mono text-xs">
            {latest.organizationName && (
              <p>
                <span className="text-muted-foreground">Organization:</span>{" "}
                <span className="text-foreground">{latest.organizationName}</span>
              </p>
            )}
            {latest.intendedApp && (
              <p>
                <span className="text-muted-foreground">Target App / API:</span>{" "}
                <span className="text-foreground">{latest.intendedApp}</span>
              </p>
            )}
            <p className="leading-relaxed">
              <span className="text-muted-foreground">Reason:</span>{" "}
              <span className="text-foreground">{latest.reason}</span>
            </p>
          </CardContent>
        </Card>
      ) : (
        <Card className="rounded-none border border-border bg-card shadow-none">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 font-heading text-base font-semibold">
              <RiCodeBoxLine className="size-5 text-primary" />
              Request Developer Account
            </CardTitle>
            <CardDescription className="font-mono text-xs">
              Upgrade your account to the DEVELOPER role to create API keys, inspect OIDC discovery, and manage integrations. An administrator will review your request.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {latest?.status === "REJECTED" && (
              <div className="space-y-1 rounded-none border border-destructive/35 bg-destructive/10 p-3 font-mono text-xs text-destructive">
                <div className="font-semibold">Previous Request Declined</div>
                <p className="text-foreground/90">
                  {latest.reviewNote || "No reason provided by administrator."}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  You may update your details and submit a new request below.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="dev-req-org"
                    className="font-mono text-xs font-medium"
                  >
                    Organization / Team
                  </Label>
                  <Input
                    id="dev-req-org"
                    value={organizationName}
                    onChange={(e) => setOrganizationName(e.target.value)}
                    placeholder="e.g. KrongDevs"
                    maxLength={120}
                    className="h-9 rounded-none font-mono text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label
                    htmlFor="dev-req-app"
                    className="font-mono text-xs font-medium"
                  >
                    Target App or Integration
                  </Label>
                  <Input
                    id="dev-req-app"
                    value={intendedApp}
                    onChange={(e) => setIntendedApp(e.target.value)}
                    placeholder="e.g. clinic-app, Mobile API"
                    maxLength={120}
                    className="h-9 rounded-none font-mono text-xs"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label
                  htmlFor="dev-req-reason"
                  className="font-mono text-xs font-medium"
                >
                  Why do you need Developer access? *
                </Label>
                <Textarea
                  id="dev-req-reason"
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={3}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Describe the application, OAuth/OIDC integration, or API keys you need to build..."
                  className="rounded-none font-mono text-xs"
                />
              </div>

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={submitting || reason.trim().length < 10}
                  className="gap-2 rounded-none font-mono text-xs"
                >
                  {submitting ? (
                    <RiLoader4Line className="size-4 animate-spin" />
                  ) : (
                    <RiCodeBoxLine className="size-4" />
                  )}
                  <span>
                    {submitting ? "Submitting..." : "Request Developer Account"}
                  </span>
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
