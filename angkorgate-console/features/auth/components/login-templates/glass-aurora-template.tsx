"use client"

import { cn } from "cn"
import { RiSparklingLine } from "@remixicon/react"
import {
  LoginAuthSurface,
  resolveLoginCopy,
} from "../login-auth-surface"
import type { LoginTemplateComponentProps } from "./types"

export function GlassAuroraTemplate({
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
      data-login-template="glass-aurora"
      className={cn(
        "relative flex min-h-svh w-full flex-col items-center justify-center overflow-hidden bg-[#eef0fb] px-4 py-10 sm:px-6 dark:bg-[#191b24]",
        className
      )}
    >
      {/* Adaptive Light / Dark Aurora Mesh Backdrop */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Primary Blurple aurora plume */}
        <div className="absolute -left-24 -top-28 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,oklch(0.5774_0.2091_273.8504_/_0.42),transparent_68%)] blur-3xl dark:bg-[radial-gradient(circle,oklch(0.5774_0.2091_273.8504_/_0.48),transparent_68%)]" />
        {/* Cyan / Sky aurora plume */}
        <div className="absolute -right-24 top-1/4 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,oklch(0.76_0.13_225_/_0.38),transparent_68%)] blur-3xl dark:bg-[radial-gradient(circle,oklch(0.68_0.15_225_/_0.30),transparent_68%)]" />
        {/* Violet / Rose lower aurora plume */}
        <div className="absolute -bottom-32 left-1/3 h-[32rem] w-[32rem] rounded-full bg-[radial-gradient(circle,oklch(0.72_0.16_315_/_0.30),transparent_70%)] blur-3xl dark:bg-[radial-gradient(circle,oklch(0.62_0.18_310_/_0.32),transparent_70%)]" />
        {/* Subtle fine mesh grid overlay */}
        <div className="absolute inset-0 bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_7%,transparent)_1px,transparent_1px)] bg-[size:24px_24px] opacity-55" />
      </div>

      <div className="relative z-10 flex w-full max-w-[436px] flex-col items-center gap-4">
        {/* Luminous Aurora Pill */}
        <div className="inline-flex items-center gap-2 rounded-full border border-white/60 bg-white/55 px-3.5 py-1 font-mono text-[11px] font-medium text-foreground shadow-xs backdrop-blur-md dark:border-white/15 dark:bg-white/10">
          <RiSparklingLine className="size-3.5 text-primary" />
          <span>{organizationName || appName}</span>
          <span className="text-muted-foreground">•</span>
          <span className="text-primary">
            {controller.interactionParam ? "OIDC SSO" : "Aurora Portal"}
          </span>
        </div>

        {/* Frosted Glassmorphism Card */}
        <div className="relative w-full overflow-hidden rounded-2xl border border-white/65 bg-white/75 p-6 shadow-xl backdrop-blur-xl sm:p-8 dark:border-white/15 dark:bg-card/65 dark:shadow-2xl">
          {/* Luminous top rim highlight */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/80 to-transparent"
          />

          <LoginAuthSurface
            controller={controller}
            branding={branding}
            oauthProviders={oauthProviders}
            oauthBaseUrl={oauthBaseUrl}
            oauthWebUrl={oauthWebUrl}
            authMethods={authMethods}
            existingOidcSession={existingOidcSession}
            headerAlign="center"
            surfaceTone="glass"
          />
        </div>
      </div>
    </div>
  )
}
