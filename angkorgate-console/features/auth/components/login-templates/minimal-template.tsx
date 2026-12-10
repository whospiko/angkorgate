"use client"

import { cn } from "cn"
import { RiShieldCheckLine } from "@remixicon/react"
import {
  LoginAuthSurface,
  resolveLoginCopy,
} from "../login-auth-surface"
import type { LoginTemplateComponentProps } from "./types"

export function MinimalTemplate({
  controller,
  branding,
  oauthProviders,
  oauthBaseUrl,
  oauthWebUrl,
  authMethods,
  existingOidcSession,
  className,
}: LoginTemplateComponentProps) {
  const { appName, organizationName } = resolveLoginCopy(branding)

  return (
    <div
      data-login-template="minimal"
      className={cn(
        "relative flex min-h-svh w-full flex-col items-center justify-center overflow-hidden bg-background px-4 py-10 sm:px-6",
        className
      )}
    >
      {/* Subtle ambient Blurple top radial glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent_70%)]"
      />

      <div className="relative z-10 flex w-full max-w-[420px] flex-col items-center gap-5">
        {/* Top brand badge */}
        <div className="inline-flex items-center gap-2 rounded-full border border-border/80 bg-card/85 px-3 py-1 font-mono text-[11px] text-muted-foreground shadow-2xs backdrop-blur-xs">
          <RiShieldCheckLine className="size-3.5 text-primary" />
          <span className="font-medium text-foreground">
            {organizationName || appName}
          </span>
          <span className="text-border">•</span>
          <span>
            {controller.interactionParam ? "OIDC Consent" : "Identity Gateway"}
          </span>
        </div>

        {/* Crisp centered card */}
        <div className="w-full rounded-2xl border border-border/85 bg-card p-6 shadow-sm sm:p-8">
          <LoginAuthSurface
            controller={controller}
            branding={branding}
            oauthProviders={oauthProviders}
            oauthBaseUrl={oauthBaseUrl}
            oauthWebUrl={oauthWebUrl}
            authMethods={authMethods}
            existingOidcSession={existingOidcSession}
            headerAlign="center"
            surfaceTone="default"
          />
        </div>
      </div>
    </div>
  )
}
