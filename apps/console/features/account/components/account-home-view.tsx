"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/user-avatar"
import {
  RiArrowRightLine,
  RiBriefcase4Line,
  RiCheckLine,
  RiCodeBoxLine,
  RiFileCopyLine,
  RiFingerprintLine,
  RiLinksLine,
  RiMacbookLine,
  RiShieldCheckLine,
  RiShieldKeyholeLine,
  RiUserSettingsLine,
} from "@remixicon/react"
import type {
  AccountQuickAction,
  AccountSectionId,
  MfaStatus,
  MyLinkedOAuthOverview,
  MyWorkspaceData,
  UserProfile,
} from "../types/account.types"

interface AccountHomeViewProps {
  profile: UserProfile
  mfaStatus: MfaStatus
  linkedOAuth: MyLinkedOAuthOverview
  workspace?: MyWorkspaceData
  sessionsCount?: number
  onNavigate: (section: AccountSectionId, action?: AccountQuickAction) => void
}

export function AccountHomeView({
  profile,
  mfaStatus,
  linkedOAuth,
  workspace,
  sessionsCount,
  onNavigate,
}: AccountHomeViewProps) {
  const [copiedId, setCopiedId] = useState(false)

  const handleCopyId = () => {
    navigator.clipboard.writeText(profile.id)
    setCopiedId(true)
    setTimeout(() => setCopiedId(false), 2000)
  }

  const displayName = profile.fullName?.trim() || profile.email || "Account User"
  const activeShift = workspace?.attendance?.find((a) => !a.clockOutAt)
  const linkedCount = linkedOAuth.accounts.length
  const isDeveloperOrAdmin = (profile.roles || []).some((role) =>
    ["DEVELOPER", "ADMIN", "SUPER_ADMIN"].includes(role.toUpperCase())
  )

  const summaryCards: Array<{
    id: string
    title: string
    description: string
    icon: React.ReactNode
    accentClass: string
    statusBadge: React.ReactNode
    metaLines: string[]
    ctaLabel: string
    targetSection: AccountSectionId
    targetAction?: AccountQuickAction
  }> = [
    {
      id: "personal-info",
      title: "Personal info & privacy",
      description:
        "Manage your display name, cute AngkorGate avatar, verified email, and recovery phone number.",
      icon: <RiUserSettingsLine className="size-5" />,
      accentClass: "border-primary/25 bg-primary/10 text-primary",
      statusBadge: profile.isEmailVerified ? (
        <Badge
          variant="outline"
          className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
        >
          EMAIL VERIFIED
        </Badge>
      ) : (
        <Badge
          variant="outline"
          className="border-amber-500/40 bg-amber-500/10 font-mono text-[10px] text-amber-600 dark:text-amber-400"
        >
          UNVERIFIED
        </Badge>
      ),
      metaLines: [
        `Name: ${profile.fullName || "Not set"}`,
        `Phone: ${profile.phone || "No recovery phone added"}`,
      ],
      ctaLabel: "Manage personal info",
      targetSection: "profile",
    },
    {
      id: "security",
      title: "Security & sign-in",
      description:
        "Keep your account protected with hardware passkeys, Touch ID, password rotation, and TOTP 2FA.",
      icon: <RiShieldKeyholeLine className="size-5" />,
      accentClass:
        "border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
      statusBadge:
        mfaStatus.isEnabled || profile.mfaEnabled || profile.passkeysCount > 0 ? (
          <Badge
            variant="outline"
            className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
          >
            PROTECTED
          </Badge>
        ) : (
          <Badge variant="outline" className="font-mono text-[10px]">
            PASSWORD ONLY
          </Badge>
        ),
      metaLines: [
        `Passkeys registered: ${profile.passkeysCount}`,
        `Authenticator 2FA: ${mfaStatus.isEnabled || profile.mfaEnabled ? "Enabled" : "Disabled"}`,
      ],
      ctaLabel: "Review security settings",
      targetSection: "security",
    },
    {
      id: "devices",
      title: "Your devices & sessions",
      description:
        "Inspect active browsers, operating systems, and IP addresses, or sign out unrecognized devices.",
      icon: <RiMacbookLine className="size-5" />,
      accentClass:
        "border-violet-500/25 bg-violet-500/10 text-violet-600 dark:text-violet-400",
      statusBadge:
        typeof sessionsCount === "number" ? (
          <Badge variant="secondary" className="font-mono text-[10px]">
            {sessionsCount} ACTIVE
          </Badge>
        ) : (
          <Badge variant="secondary" className="font-mono text-[10px]">
            LIVE CHECK
          </Badge>
        ),
      metaLines: [
        "Monitor current session & device metadata",
        "Revoke individual or all other sessions",
      ],
      ctaLabel: "Manage your devices",
      targetSection: "sessions",
    },
    workspace?.employee
      ? {
          id: "workspace",
          title: "Staff workspace & attendance",
          description:
            "Clock in or out of shifts, view weekly schedules, check leave balances, and submit time-off requests.",
          icon: <RiBriefcase4Line className="size-5" />,
          accentClass:
            "border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400",
          statusBadge: activeShift ? (
            <Badge
              variant="outline"
              className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
            >
              CLOCKED IN
            </Badge>
          ) : (
            <Badge variant="outline" className="font-mono text-[10px]">
              {workspace.employee.employeeCode}
            </Badge>
          ),
          metaLines: [
            `Leave requests: ${workspace.leaveRequests.length}`,
            `Attendance records: ${workspace.attendance.length}`,
          ],
          ctaLabel: "Open my workspace",
          targetSection: "workspace",
        }
      : {
          id: "linked",
          title: "Linked social accounts",
          description:
            "Connect or disconnect external OAuth providers like Google, GitHub, Discord, and Telegram.",
          icon: <RiLinksLine className="size-5" />,
          accentClass:
            "border-cyan-500/25 bg-cyan-500/10 text-cyan-600 dark:text-cyan-400",
          statusBadge: (
            <Badge variant="secondary" className="font-mono text-[10px]">
              {linkedCount} LINKED
            </Badge>
          ),
          metaLines: [
            linkedCount > 0
              ? `Connected: ${linkedOAuth.accounts.map((a) => a.provider).join(", ")}`
              : "No third-party social providers linked",
            `Available providers: ${linkedOAuth.availableProviders.length}`,
          ],
          ctaLabel: "Manage linked accounts",
          targetSection: "linked",
        },
  ]

  return (
    <div className="space-y-6">
      {/* Google Account-style Centered Welcome Banner inside Sharp Fluent 2 Card */}
      <section className="rounded-none border border-border bg-card px-6 py-8 text-center">
        <div className="mx-auto flex max-w-xl flex-col items-center space-y-4">
          <button
            type="button"
            onClick={() => onNavigate("profile", "edit-avatar")}
            title="Change profile picture"
            className="group relative cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserAvatar
              src={profile.avatarUrl}
              fallbackSeed={profile.id || profile.email}
              name={profile.fullName}
              email={profile.email}
              className="size-20 border-2 border-primary/30 bg-muted transition-colors group-hover:border-primary"
              fallbackClassName="text-xl font-bold text-primary font-mono"
            />
            <span className="absolute right-0 bottom-0 border border-border bg-card px-1.5 py-0.5 font-mono text-[10px] text-foreground transition-colors group-hover:border-primary group-hover:text-primary">
              Edit
            </span>
          </button>

          <div className="space-y-1.5">
            <h1 className="font-heading text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              Welcome, {displayName}
            </h1>
            <p className="text-xs leading-relaxed text-muted-foreground sm:text-sm">
              Manage your identity, passkey security, active devices, and linked
              providers across AngkorGate services.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {profile.roles?.map((role) => (
              <Badge
                key={role}
                variant="outline"
                className="border-primary/40 bg-primary/10 font-mono text-[11px] uppercase text-primary"
              >
                {role}
              </Badge>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleCopyId}
              className="h-7 gap-1.5 rounded-none border-border font-mono text-[11px]"
            >
              {copiedId ? (
                <>
                  <RiCheckLine className="size-3.5 text-emerald-500" />
                  Copied Account ID
                </>
              ) : (
                <>
                  <RiFileCopyLine className="size-3.5 text-muted-foreground" />
                  ID: {profile.id.slice(0, 8)}...
                </>
              )}
            </Button>
          </div>

          {/* Quick Jump Pills */}
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onNavigate("security", "manage-mfa")}
              className="h-8 gap-1.5 rounded-none border border-border font-mono text-xs"
            >
              <RiShieldCheckLine className="size-3.5 text-primary" />
              2FA: {mfaStatus.isEnabled || profile.mfaEnabled ? "Active" : "Setup"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onNavigate("security")}
              className="h-8 gap-1.5 rounded-none border border-border font-mono text-xs"
            >
              <RiFingerprintLine className="size-3.5 text-primary" />
              Passkeys ({profile.passkeysCount})
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => onNavigate("profile", "edit-name")}
              className="h-8 gap-1.5 rounded-none border border-border font-mono text-xs"
            >
              Edit name
            </Button>
          </div>
        </div>
      </section>

      {!isDeveloperOrAdmin && (
        <section className="flex flex-col gap-3 rounded-none border border-primary/35 bg-primary/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-none border border-primary/30 bg-primary/10 text-primary">
              <RiCodeBoxLine className="size-4" />
            </div>
            <div className="space-y-0.5">
              <h2 className="font-heading text-sm font-semibold text-foreground">
                Need Developer Access?
              </h2>
              <p className="font-mono text-xs text-muted-foreground">
                Request a Developer account to create your own isolated Workspaces, register OIDC Apps, and manage API keys. Admins are notified instantly.
              </p>
            </div>
          </div>
          <Button
            type="button"
            size="sm"
            onClick={() => onNavigate("developer")}
            className="shrink-0 gap-1.5 rounded-none font-mono text-xs"
          >
            <span>Request Developer Account</span>
            <RiArrowRightLine className="size-3.5" />
          </Button>
        </section>
      )}

      {/* 2x2 Summary Cards */}
      <div className="grid grid-cols-1 gap-4 @xl:grid-cols-2">
        {summaryCards.map((card) => (
          <div
            key={card.id}
            className="flex flex-col justify-between rounded-none border border-border bg-card transition-colors hover:border-primary/40"
          >
            <div className="space-y-4 p-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`flex size-10 shrink-0 items-center justify-center rounded-none border ${card.accentClass}`}
                  >
                    {card.icon}
                  </div>
                  <div className="space-y-1">
                    <h2 className="font-heading text-base font-semibold text-foreground">
                      {card.title}
                    </h2>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {card.description}
                    </p>
                  </div>
                </div>
                <div className="shrink-0">{card.statusBadge}</div>
              </div>

              <div className="space-y-1 border-t border-border/70 pt-3 font-mono text-[11px] text-muted-foreground">
                {card.metaLines.map((line) => (
                  <p key={line} className="truncate">
                    {line}
                  </p>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(card.targetSection, card.targetAction)}
              className="flex w-full cursor-pointer items-center justify-between border-t border-border bg-muted/20 px-5 py-3 text-xs font-medium text-primary transition-colors hover:bg-muted/50"
            >
              <span>{card.ctaLabel}</span>
              <RiArrowRightLine className="size-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  )
}
