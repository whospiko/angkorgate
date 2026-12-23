"use client"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { UserAvatar } from "@/components/user-avatar"
import {
  RiArrowRightSLine,
  RiErrorWarningLine,
  RiLoader4Line,
  RiShieldUserLine,
  RiUserAddLine,
} from "@remixicon/react"
import type { SignedInAccountSummary } from "../lib/account-vault"

interface OidcAccountChooserProps {
  appName: string
  targetAppName?: string | null
  targetAppCode?: string | null
  logo?: React.ReactNode
  accounts: SignedInAccountSummary[]
  selectedAccountId: string | null
  loading: boolean
  errorMessage?: string | null
  isAppAccessDenied?: boolean
  deniedAccountEmail?: string | null
  onSelectAccount: (accountId: string) => void
  onUseAnotherAccount: () => void
}

export function OidcAccountChooser({
  appName,
  targetAppName,
  targetAppCode,
  logo,
  accounts,
  selectedAccountId,
  loading,
  errorMessage,
  isAppAccessDenied = false,
  deniedAccountEmail,
  onSelectAccount,
  onUseAnotherAccount,
}: OidcAccountChooserProps) {
  const destinationLabel = targetAppName || targetAppCode || appName

  return (
    <div className="flex flex-col gap-5">
      {/* Header matching Google's "Choose an account" OAuth screen */}
      <div className="flex flex-col items-center gap-2 text-center">
        {logo}
        <h1 className="font-heading text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
          Choose an account
        </h1>
        <p className="font-mono text-xs text-muted-foreground">
          to continue to{" "}
          <span className="font-semibold text-foreground">
            {destinationLabel}
          </span>
        </p>
        {targetAppCode ? (
          <Badge
            variant="outline"
            className="rounded-none border-primary/30 bg-primary/10 font-mono text-[10px] text-primary"
          >
            OIDC · {targetAppCode}
          </Badge>
        ) : null}
      </div>

      {errorMessage ? (
        <div
          role="alert"
          className={
            isAppAccessDenied
              ? "flex items-start gap-2.5 rounded-none border border-amber-500/50 bg-amber-500/10 p-3.5 font-mono text-xs text-amber-900 dark:text-amber-200"
              : "flex items-start gap-2.5 rounded-none border border-destructive/50 bg-destructive/10 p-3.5 font-mono text-xs text-destructive"
          }
        >
          {isAppAccessDenied ? (
            <RiShieldUserLine className="mt-0.5 size-4 shrink-0 text-amber-500" />
          ) : (
            <RiErrorWarningLine className="mt-0.5 size-4 shrink-0" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="font-semibold uppercase tracking-wide">
              {isAppAccessDenied
                ? "Application Access Restricted"
                : "Authorization Notice"}
            </div>
            <p className="leading-relaxed text-foreground/90">{errorMessage}</p>
            {isAppAccessDenied && deniedAccountEmail ? (
              <p className="text-[11px] opacity-85">
                {deniedAccountEmail} is not assigned to this application. Pick another authorized account below.
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Signed-in Accounts List */}
      <div className="divide-y divide-border border border-border bg-card">
        {accounts.map((account) => {
          const displayName =
            account.fullName?.trim() || account.email || "Signed-in User"
          const isSelecting = selectedAccountId === account.id
          return (
            <button
              key={account.id}
              type="button"
              disabled={loading}
              onClick={() => onSelectAccount(account.id)}
              className="flex w-full cursor-pointer items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/60 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <UserAvatar
                src={account.avatarUrl}
                fallbackSeed={account.id || account.email}
                name={displayName}
                email={account.email}
                className="size-10 shrink-0 border border-border bg-muted"
                fallbackClassName="font-mono text-xs font-bold text-primary"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-2">
                  <p className="truncate text-sm font-medium text-foreground">
                    {displayName}
                  </p>
                  {account.isDefault ? (
                    <Badge
                      variant="outline"
                      className="shrink-0 rounded-none border-primary/40 bg-primary/10 px-1.5 py-0 font-mono text-[9px] text-primary"
                    >
                      Default
                    </Badge>
                  ) : null}
                </div>
                {account.email ? (
                  <p className="truncate font-mono text-xs text-muted-foreground">
                    {account.email}
                  </p>
                ) : null}
                {account.roles.length > 0 ? (
                  <p className="truncate font-mono text-[10px] uppercase tracking-wide text-muted-foreground/80">
                    {account.roles.join(" · ")}
                  </p>
                ) : null}
              </div>
              {isSelecting ? (
                <RiLoader4Line className="size-4 shrink-0 animate-spin text-primary" />
              ) : (
                <RiArrowRightSLine className="size-4 shrink-0 text-muted-foreground" />
              )}
            </button>
          )
        })}

        <Button
          type="button"
          variant="ghost"
          disabled={loading}
          onClick={onUseAnotherAccount}
          className="h-auto w-full justify-start gap-3 rounded-none px-4 py-3 text-left font-normal text-foreground hover:bg-muted/60"
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-none border border-dashed border-border bg-muted/40">
            <RiUserAddLine className="size-4 text-primary" />
          </span>
          <span className="text-sm font-medium">Use another account</span>
        </Button>
      </div>
    </div>
  )
}
