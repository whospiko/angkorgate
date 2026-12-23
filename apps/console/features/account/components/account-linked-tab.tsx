"use client"

import { useState } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { OAuthProviderIcon } from "@/components/oauth-provider-icon"
import { getPublicCoreUrl } from "@/lib/env"
import {
  RiCheckLine,
  RiCloseLine,
  RiLink,
  RiLinkUnlink,
  RiLoader4Line,
  RiRefreshLine,
} from "@remixicon/react"
import type { MyLinkedOAuthOverview } from "../types/account.types"
import {
  getMyLinkedOAuthAccountsAction,
  startMyOAuthLinkAction,
  unlinkMyOAuthAccountAction,
} from "../server/account-actions"
import { AccountSettingGroup, AccountSettingRow } from "./account-setting-row"
import { ConfirmDeleteDialog } from "@/components/confirm-delete-dialog"

interface AccountLinkedTabProps {
  initialData: MyLinkedOAuthOverview
}

function formatProviderName(code: string): string {
  const lower = code.toLowerCase()
  switch (lower) {
    case "google":
      return "Google"
    case "github":
      return "GitHub"
    case "discord":
      return "Discord"
    case "microsoft":
      return "Microsoft"
    case "telegram":
      return "Telegram"
    case "apple":
      return "Apple"
    default:
      return code.charAt(0).toUpperCase() + code.slice(1)
  }
}

export function AccountLinkedTab({ initialData }: AccountLinkedTabProps) {
  const [data, setData] = useState<MyLinkedOAuthOverview>(initialData)
  const [refreshing, setRefreshing] = useState(false)
  const [busyProvider, setBusyProvider] = useState<string | null>(null)
  const [unlinkTarget, setUnlinkTarget] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  const refresh = async () => {
    setRefreshing(true)
    const fresh = await getMyLinkedOAuthAccountsAction()
    setData(fresh)
    setRefreshing(false)
  }

  const handleLink = async (providerCode: string) => {
    setBusyProvider(providerCode)
    setFeedback(null)
    const redirectBack =
      typeof window !== "undefined"
        ? `${window.location.origin}/account?tab=linked`
        : undefined
    const res = await startMyOAuthLinkAction(providerCode, redirectBack)
    if (res.success && res.data?.authorizeUrl) {
      const coreBase = getPublicCoreUrl()
      window.location.assign(`${coreBase}${res.data.authorizeUrl}`)
      return
    }
    setBusyProvider(null)
    setFeedback({
      type: "error",
      message: res.message || `Failed to start ${formatProviderName(providerCode)} linking.`,
    })
  }

  const handleConfirmUnlink = async () => {
    if (!unlinkTarget) return { success: false, message: "No provider selected." }
    const providerCode = unlinkTarget
    setBusyProvider(providerCode)
    setFeedback(null)
    const res = await unlinkMyOAuthAccountAction(providerCode)
    setBusyProvider(null)
    if (res.success) {
      setFeedback({
        type: "success",
        message: res.message || `${formatProviderName(providerCode)} unlinked.`,
      })
      await refresh()
      return { success: true }
    }
    return {
      success: false,
      message: res.message || `Failed to unlink ${formatProviderName(providerCode)}.`,
    }
  }

  const linkedMap = new Map(
    data.accounts.map((acc) => [acc.provider.toLowerCase(), acc])
  )

  const availableUnlinked = data.availableProviders.filter(
    (p) => !linkedMap.has(p.code.toLowerCase())
  )

  return (
    <div className="space-y-6">
      {feedback ? (
        <div
          className={`flex items-center justify-between gap-3 rounded-none border px-4 py-3 font-mono text-xs ${
            feedback.type === "success"
              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
              : "border-destructive/30 bg-destructive/10 text-destructive"
          }`}
        >
          <span className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <RiCheckLine className="size-4 shrink-0" />
            ) : (
              <RiCloseLine className="size-4 shrink-0" />
            )}
            {feedback.message}
          </span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            aria-label="Dismiss notification"
          >
            <RiCloseLine className="size-4" />
          </button>
        </div>
      ) : null}

      <AccountSettingGroup
        title="Connected Social Identities"
        description="External OAuth providers currently linked to your AngkorGate account for one-click sign-in."
        action={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refresh}
            disabled={refreshing}
            className="h-8 gap-1.5 rounded-none font-mono text-xs"
          >
            <RiRefreshLine
              className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </Button>
        }
      >
        {data.accounts.length === 0 ? (
          <div className="px-5 py-8 text-center font-mono text-xs text-muted-foreground">
            No third-party identity providers are currently linked to your account.
          </div>
        ) : (
          data.accounts.map((acc) => {
            const isBusy = busyProvider === acc.provider
            return (
              <AccountSettingRow
                key={acc.provider}
                icon={<OAuthProviderIcon code={acc.provider} />}
                label={formatProviderName(acc.provider)}
                value={acc.email || "Connected identity"}
                helper={`Linked ${new Date(acc.linkedAt).toLocaleDateString()}${
                  acc.lastLoginAt
                    ? ` · Last used ${new Date(acc.lastLoginAt).toLocaleDateString()}`
                    : ""
                }`}
                trailing={
                  <div className="flex items-center gap-2">
                    <Badge
                      variant="outline"
                      className="border-emerald-500/40 bg-emerald-500/10 font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                    >
                      CONNECTED
                    </Badge>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={isBusy}
                      onClick={() => setUnlinkTarget(acc.provider)}
                      className="h-8 gap-1.5 rounded-none border-destructive/40 font-mono text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                    >
                      {isBusy ? (
                        <RiLoader4Line className="size-3.5 animate-spin" />
                      ) : (
                        <RiLinkUnlink className="size-3.5" />
                      )}
                      Unlink
                    </Button>
                  </div>
                }
              />
            )
          })
        )}
      </AccountSettingGroup>

      {availableUnlinked.length > 0 ? (
        <AccountSettingGroup
          title="Available Providers to Link"
          description="Link another provider enabled by your administrator to sign in with it seamlessly."
        >
          {availableUnlinked.map((provider) => {
            const isBusy = busyProvider === provider.code
            return (
              <AccountSettingRow
                key={provider.code}
                icon={<OAuthProviderIcon code={provider.code} />}
                label={provider.name || formatProviderName(provider.code)}
                value="Not linked"
                helper="Connect this provider to use it as an alternate sign-in method."
                trailing={
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={isBusy}
                    onClick={() => handleLink(provider.code)}
                    className="h-8 gap-1.5 rounded-none font-mono text-xs"
                  >
                    {isBusy ? (
                      <RiLoader4Line className="size-3.5 animate-spin" />
                    ) : (
                      <RiLink className="size-3.5 text-primary" />
                    )}
                    Link {provider.name || formatProviderName(provider.code)}
                  </Button>
                }
              />
            )
          })}
        </AccountSettingGroup>
      ) : null}

      <ConfirmDeleteDialog
        open={Boolean(unlinkTarget)}
        onOpenChange={(next) => {
          if (!next) setUnlinkTarget(null)
        }}
        title="Unlink Social Identity"
        description={
          <>
            Unlink{" "}
            <strong className="text-foreground">
              {unlinkTarget ? formatProviderName(unlinkTarget) : ""}
            </strong>{" "}
            from your account? You will no longer be able to sign in with this external provider
            unless you re-link it later.
          </>
        }
        confirmText={unlinkTarget || "UNLINK"}
        confirmLabel="provider code"
        confirmButtonLabel="Unlink Provider"
        onConfirm={handleConfirmUnlink}
      />
    </div>
  )
}
