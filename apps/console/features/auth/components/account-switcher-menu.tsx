"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { Badge } from "@/components/ui/badge"
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { UserAvatar } from "@/components/user-avatar"
import {
  RiExternalLinkLine,
  RiLoader4Line,
  RiLogoutBoxLine,
  RiUserAddLine,
  RiUserLine,
} from "@remixicon/react"
import type { SignedInAccountSummary } from "../lib/account-vault"
import {
  logoutAllAccountsAction,
  removeAccountAction,
  switchAccountAction,
} from "../server/account-switcher-actions"

export interface AccountSwitcherMenuProps {
  activeUser: {
    id?: string
    fullName?: string | null
    email?: string | null
    avatarUrl?: string | null
    roles?: string[]
  }
  signedInAccounts?: SignedInAccountSummary[]
  currentPortal: "account" | "dashboard"
  manageAccountHref: string
  addAccountHref: string
  onManageAccountClick?: () => void
  middleItems?: React.ReactNode
}

export function AccountSwitcherMenu({
  activeUser,
  signedInAccounts = [],
  currentPortal,
  manageAccountHref,
  addAccountHref,
  onManageAccountClick,
  middleItems,
}: AccountSwitcherMenuProps) {
  const [isPending, startTransition] = useTransition()
  const [switchingUserId, setSwitchingUserId] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const activeEntry = signedInAccounts.find((a) =>
    activeUser.id ? a.id === activeUser.id : a.isActive
  )
  const otherAccounts = signedInAccounts.filter((a) =>
    activeEntry ? a.id !== activeEntry.id : a.id !== activeUser.id
  )

  const displayName =
    activeUser.fullName?.trim() ||
    activeEntry?.fullName?.trim() ||
    activeUser.email ||
    "Account User"
  const displayEmail = activeUser.email || activeEntry?.email || ""
  const displayRoles = activeUser.roles || activeEntry?.roles || []
  const isDefaultActive = activeEntry?.isDefault ?? signedInAccounts.length <= 1
  const preferredDestination =
    currentPortal === "dashboard" ? "/dashboard" : "/account"

  const handleSwitch = (targetId: string) => {
    setErrorMsg(null)
    setSwitchingUserId(targetId)
    startTransition(async () => {
      const res = await switchAccountAction(targetId, preferredDestination)
      if (res.success && res.redirectUrl) {
        window.location.href = res.redirectUrl
        return
      }
      setSwitchingUserId(null)
      if (res.requiresReauth && res.email) {
        const reauthUrl = new URL(addAccountHref, window.location.origin)
        reauthUrl.searchParams.set("login_hint", res.email)
        window.location.href = reauthUrl.toString()
        return
      }
      setErrorMsg(res.message || "Failed to switch account.")
    })
  }

  const handleSignOutCurrent = () => {
    setErrorMsg(null)
    startTransition(async () => {
      const targetId = activeEntry?.id || activeUser.id
      if (!targetId) {
        await logoutAllAccountsAction()
        return
      }
      const res = await removeAccountAction(targetId, preferredDestination)
      window.location.href = res.redirectUrl
    })
  }

  const handleSignOutAll = () => {
    setErrorMsg(null)
    startTransition(async () => {
      await logoutAllAccountsAction()
    })
  }

  const manageTargetIsExternal =
    manageAccountHref.startsWith("http://") ||
    manageAccountHref.startsWith("https://")
  const addTargetIsExternal =
    addAccountHref.startsWith("http://") ||
    addAccountHref.startsWith("https://")

  return (
    <div className="flex flex-col">
      {/* Active Account Hero Card (Google Account Switcher Style) */}
      <div className="space-y-2.5 border-b border-border bg-muted/20 p-3">
        <div className="flex items-start gap-3">
          <UserAvatar
            src={activeUser.avatarUrl}
            fallbackSeed={activeUser.id || displayEmail}
            name={displayName}
            email={displayEmail}
            className="size-10 shrink-0 border border-border bg-background"
            fallbackClassName="font-mono text-xs font-bold text-primary"
          />
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="flex items-center justify-between gap-1.5">
              <p className="truncate text-sm font-semibold leading-tight text-foreground">
                {displayName}
              </p>
              {isDefaultActive ? (
                <Badge
                  variant="outline"
                  className="shrink-0 rounded-none border-primary/40 bg-primary/15 px-1.5 py-0 font-mono text-[9px] text-primary"
                >
                  Default
                </Badge>
              ) : null}
            </div>
            {displayEmail ? (
              <p className="truncate font-mono text-[11px] text-muted-foreground">
                {displayEmail}
              </p>
            ) : null}
            {displayRoles.length > 0 ? (
              <p className="truncate font-mono text-[10px] uppercase tracking-wide text-primary">
                {displayRoles.join(" · ")}
              </p>
            ) : null}
          </div>
        </div>

        {onManageAccountClick ? (
          <DropdownMenuItem
            onClick={onManageAccountClick}
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-none border border-border bg-background px-3 py-1.5 font-mono text-xs font-medium text-foreground hover:bg-muted/70"
          >
            <RiUserLine className="size-3.5 text-primary" />
            <span>Manage your AngkorGate Account</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            render={
              manageTargetIsExternal ? (
                <a href={manageAccountHref} />
              ) : (
                <Link href={manageAccountHref} />
              )
            }
            className="flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-none border border-border bg-background px-3 py-1.5 font-mono text-xs font-medium text-foreground hover:bg-muted/70"
          >
            <RiUserLine className="size-3.5 text-primary" />
            <span>Manage your AngkorGate Account</span>
            {manageTargetIsExternal ? (
              <RiExternalLinkLine className="size-3 text-muted-foreground" />
            ) : null}
          </DropdownMenuItem>
        )}
      </div>

      {/* Portal-specific navigation items */}
      {middleItems ? (
        <>
          <div className="py-1">{middleItems}</div>
          <DropdownMenuSeparator className="my-0 bg-border" />
        </>
      ) : null}

      {/* Other Signed-In Accounts Section */}
      {otherAccounts.length > 0 ? (
        <>
          <div className="border-b border-border/60 px-3 py-1.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            Switch account ({otherAccounts.length})
          </div>
          <div className="max-h-52 divide-y divide-border/50 overflow-y-auto">
            {otherAccounts.map((acc) => {
              const name = acc.fullName?.trim() || acc.email || "Account"
              const isSwitchingThis = switchingUserId === acc.id
              return (
                <DropdownMenuItem
                  key={acc.id}
                  disabled={isPending}
                  onClick={() => handleSwitch(acc.id)}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-none px-3 py-2 text-left hover:bg-muted/60"
                >
                  <UserAvatar
                    src={acc.avatarUrl}
                    fallbackSeed={acc.id || acc.email}
                    name={name}
                    email={acc.email}
                    className="size-8 shrink-0 border border-border bg-muted"
                    fallbackClassName="font-mono text-[11px] font-bold text-primary"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1.5">
                      <p className="truncate text-xs font-medium text-foreground">
                        {name}
                      </p>
                      {acc.isDefault ? (
                        <Badge
                          variant="outline"
                          className="shrink-0 rounded-none border-primary/40 bg-primary/15 px-1.5 py-0 font-mono text-[9px] text-primary"
                        >
                          Default
                        </Badge>
                      ) : null}
                    </div>
                    {acc.email ? (
                      <p className="truncate font-mono text-[11px] text-muted-foreground">
                        {acc.email}
                      </p>
                    ) : null}
                  </div>
                  {isSwitchingThis ? (
                    <RiLoader4Line className="size-4 shrink-0 animate-spin text-primary" />
                  ) : null}
                </DropdownMenuItem>
              )
            })}
          </div>
          <DropdownMenuSeparator className="my-0 bg-border" />
        </>
      ) : null}

      {errorMsg ? (
        <div className="border-b border-destructive/30 bg-destructive/10 px-3 py-2 font-mono text-[11px] text-destructive">
          {errorMsg}
        </div>
      ) : null}

      {/* Add Another Account + Sign Out Controls */}
      <div className="py-1">
        <DropdownMenuItem
          disabled={isPending}
          render={
            addTargetIsExternal ? (
              <a href={addAccountHref} />
            ) : (
              <Link href={addAccountHref} />
            )
          }
          className="cursor-pointer rounded-none px-3 py-2"
        >
          <RiUserAddLine className="mr-2 size-4 text-primary" />
          <span className="font-medium">Add another account</span>
        </DropdownMenuItem>

        {otherAccounts.length > 0 ? (
          <DropdownMenuItem
            disabled={isPending}
            onClick={handleSignOutCurrent}
            className="cursor-pointer rounded-none px-3 py-2 text-muted-foreground hover:text-foreground"
          >
            {isPending && !switchingUserId ? (
              <RiLoader4Line className="mr-2 size-4 animate-spin" />
            ) : (
              <RiLogoutBoxLine className="mr-2 size-4" />
            )}
            <span>Sign out current account</span>
          </DropdownMenuItem>
        ) : null}

        <DropdownMenuItem
          variant="destructive"
          disabled={isPending}
          onClick={handleSignOutAll}
          className="cursor-pointer rounded-none px-3 py-2 text-destructive focus:bg-destructive/10 focus:text-destructive"
        >
          {isPending && !switchingUserId ? (
            <RiLoader4Line className="mr-2 size-4 animate-spin" />
          ) : (
            <RiLogoutBoxLine className="mr-2 size-4" />
          )}
          <span>
            {otherAccounts.length > 0
              ? "Sign out of all accounts"
              : "Log Out"}
          </span>
        </DropdownMenuItem>
      </div>
    </div>
  )
}
