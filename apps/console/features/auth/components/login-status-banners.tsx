"use client"

import Link from "next/link"
import { Button } from "@/components/ui/button"
import {
  RiAlertLine,
  RiShieldKeyholeLine,
  RiTimerLine,
  RiUserAddLine,
} from "@remixicon/react"
import type { LoginController } from "../hooks/use-login-controller"

export interface LoginStatusBannersProps {
  controller: Pick<
    LoginController,
    | "interactionParam"
    | "isUnauthorized"
    | "isExpired"
    | "redirectParam"
    | "state"
    | "activeErrorMessage"
    | "isAppAccessDenied"
    | "deniedAccountEmail"
    | "handleSwitchAccount"
    | "setUseDifferentAccount"
  > & {
    addAccountMode?: boolean
    activeApp?: LoginController["activeApp"]
  }
}

export function LoginStatusBanners({ controller }: LoginStatusBannersProps) {
  return (
    <div className="space-y-3">
      {controller.addAccountMode && !controller.interactionParam && (
        <div className="flex items-start gap-2.5 rounded-none border border-primary/40 bg-primary/10 p-3 font-mono text-xs text-primary shadow-none">
          <RiUserAddLine className="mt-0.5 size-4 shrink-0" />
          <div className="flex-1 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider">
              Add Another Account
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              Your existing signed-in accounts will remain active so you can switch between them at any time.
            </div>
            <Link
              href={controller.redirectParam || "/account"}
              className="inline-block pt-0.5 text-[11px] font-semibold text-primary underline underline-offset-4"
            >
              Cancel &amp; return
            </Link>
          </div>
        </div>
      )}

      {controller.interactionParam && (
        <div className="flex items-start gap-2.5 rounded-none border border-primary/40 bg-primary/10 p-3 font-mono text-xs text-primary shadow-none">
          <RiShieldKeyholeLine className="mt-0.5 size-4 shrink-0" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
              <span className="inline-block size-1.5 animate-pulse rounded-full bg-primary" />
              OpenID Connect Authorization
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              {controller.activeApp ? (
                <>
                  <span className="font-semibold text-foreground">
                    {controller.activeApp.name}
                  </span>{" "}
                  <span className="text-muted-foreground">
                    ({controller.activeApp.appCode})
                  </span>{" "}
                  is requesting authorization. Sign in or create an account to
                  continue.
                </>
              ) : (
                <>
                  An external application is requesting authorization. Sign in to
                  grant access.
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {controller.isUnauthorized && !controller.state?.message && (
        <div className="flex items-start gap-2.5 rounded-none border border-amber-500/40 bg-amber-500/10 p-3 font-mono text-xs text-amber-900 shadow-none dark:text-amber-300">
          <RiShieldKeyholeLine className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              <span className="inline-block size-1.5 animate-pulse rounded-full bg-amber-500" />
              401 Unauthorized
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              You are unauthorized to access{" "}
              <span className="font-semibold underline decoration-amber-500/50">
                {controller.redirectParam}
              </span>
              . Please sign in with an authorized account to continue.
            </div>
          </div>
        </div>
      )}

      {controller.isExpired && !controller.state?.message && (
        <div className="flex items-start gap-2.5 rounded-none border border-amber-500/40 bg-amber-500/10 p-3 font-mono text-xs text-amber-900 shadow-none dark:text-amber-300">
          <RiTimerLine className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 space-y-1">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
              Session Expired
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              Your session has expired. Please sign in again to restore access.
            </div>
          </div>
        </div>
      )}

      {controller.activeErrorMessage && controller.isAppAccessDenied && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-none border border-amber-500/50 bg-amber-500/10 p-3.5 font-mono text-xs text-amber-900 shadow-none dark:border-amber-500/40 dark:bg-amber-950/40 dark:text-amber-200"
        >
          <RiShieldKeyholeLine className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div className="flex-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                <span className="inline-block size-1.5 rounded-full bg-amber-500" />
                Application Access Denied
              </span>
              <span className="border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                403
              </span>
            </div>
            <div className="text-xs leading-relaxed text-foreground/90">
              {controller.activeErrorMessage}
            </div>
            {controller.deniedAccountEmail && (
              <div className="text-[11px] text-muted-foreground">
                Account:{" "}
                <span className="font-semibold text-foreground">
                  {controller.deniedAccountEmail}
                </span>
              </div>
            )}
            <div className="pt-0.5">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  controller.handleSwitchAccount
                    ? controller.handleSwitchAccount()
                    : controller.setUseDifferentAccount(true)
                }
                className="h-7 px-2.5 font-mono text-[11px] border-amber-500/40 bg-background/80 hover:bg-background text-foreground"
              >
                Switch account
              </Button>
            </div>
          </div>
        </div>
      )}

      {controller.activeErrorMessage && !controller.isAppAccessDenied && (
        <div className="flex items-start gap-2.5 rounded-none border border-destructive/40 bg-destructive/10 p-3 font-mono text-xs text-destructive shadow-none">
          <RiAlertLine className="mt-0.5 size-4 shrink-0" />
          <div className="flex-1 space-y-1">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
              <span className="inline-block size-1.5 rounded-full bg-destructive" />
              Authentication Failed
            </div>
            <div className="text-xs leading-relaxed">
              {controller.activeErrorMessage}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
