"use client"

import { cn } from "cn"
import {
  RiFingerprintLine,
  RiGlobalLine,
  RiKey2Line,
  RiLock2Line,
  RiMagicLine,
  RiPulseLine,
  RiServerLine,
  RiShieldCheckLine,
} from "@remixicon/react"
import {
  LoginAuthSurface,
  LoginBrandMark,
  resolveLoginCopy,
} from "../login-auth-surface"
import type { LoginTemplateComponentProps } from "./types"

export function EnterpriseBentoTemplate({
  controller,
  branding,
  oauthProviders,
  oauthBaseUrl,
  oauthWebUrl,
  authMethods,
  existingOidcSession,
  className,
}: LoginTemplateComponentProps) {
  const {
    appName,
    logoUrl,
    appDescription,
    organizationName,
    supportEmail,
    footerText,
  } = resolveLoginCopy(branding)

  const enabledFactorCount =
    1 +
    (authMethods.passkeyEnabled ? 1 : 0) +
    (controller.anyPasswordlessEnabled ? 1 : 0) +
    (oauthProviders.length > 0 ? 1 : 0)

  return (
    <div
      data-login-template="enterprise-bento"
      className={cn(
        "relative flex min-h-svh w-full flex-col justify-center overflow-hidden bg-background px-4 py-8 sm:px-6 lg:px-10",
        className
      )}
    >
      {/* Subtle architectural background wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,color-mix(in_oklch,var(--primary)_11%,transparent),transparent_70%)]"
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl space-y-4">
        {/* Top Enterprise Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-card/90 px-5 py-3.5 shadow-2xs backdrop-blur-xs">
          <div className="flex items-center gap-3">
            <LoginBrandMark logoUrl={logoUrl} appName={appName} size="sm" />
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-heading text-sm font-bold text-foreground">
                {appName}
              </span>
              {organizationName && (
                <>
                  <span className="text-border">/</span>
                  <span className="font-mono text-xs text-muted-foreground">
                    {organizationName}
                  </span>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Gateway Operational
            </span>
            <span className="hidden rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-muted-foreground sm:inline-flex">
              OIDC 1.0 • OAuth 2.1
            </span>
          </div>
        </header>

        {/* Bento Grid */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Primary Sign-In Bento Tile (First on Mobile, Left on Desktop) */}
          <section className="order-1 rounded-2xl border border-border/85 bg-card p-6 shadow-xs sm:p-7 lg:order-none lg:col-span-5">
            <LoginAuthSurface
              controller={controller}
              branding={branding}
              oauthProviders={oauthProviders}
              oauthBaseUrl={oauthBaseUrl}
              oauthWebUrl={oauthWebUrl}
              authMethods={authMethods}
              existingOidcSession={existingOidcSession}
              headerAlign="left"
              hideLogo
              headingTitle="Sign In"
              headingDescription="Authenticate with your account credentials or an enabled factor."
              surfaceTone="default"
            />
          </section>

          {/* Right Identity & Security Capability Bento Matrix */}
          <aside className="order-2 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:order-none lg:col-span-7">
            {/* Tile 1: Identity & Gateway Overview */}
            <div className="relative overflow-hidden rounded-2xl border border-border/80 bg-card/95 p-6 shadow-2xs sm:col-span-2">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-12 -top-12 size-44 rounded-full bg-[radial-gradient(circle,color-mix(in_oklch,var(--primary)_16%,transparent),transparent_70%)]"
              />
              <div className="relative space-y-3">
                <div className="inline-flex items-center gap-1.5 rounded-md border border-primary/30 bg-primary/10 px-2.5 py-1 font-mono text-[11px] font-medium text-primary">
                  <RiServerLine className="size-3.5" />
                  Enterprise Identity &amp; Policy Plane
                </div>
                <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground sm:text-[26px]">
                  Welcome to {appName}
                </h1>
                <p className="max-w-xl font-mono text-xs leading-relaxed text-muted-foreground">
                  {appDescription}
                </p>
                <div className="flex flex-wrap gap-2 pt-1 font-mono text-[11px] text-muted-foreground">
                  <span className="rounded-md border border-border bg-muted/40 px-2 py-1">
                    PKCE S256
                  </span>
                  <span className="rounded-md border border-border bg-muted/40 px-2 py-1">
                    Scoped RBAC
                  </span>
                  <span className="rounded-md border border-border bg-muted/40 px-2 py-1">
                    Step-Up Auth
                  </span>
                  <span className="rounded-md border border-border bg-muted/40 px-2 py-1">
                    Signed Audit Logs
                  </span>
                </div>
              </div>
            </div>

            {/* Tile 2: Active Authentication Methods */}
            <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card/95 p-5 shadow-2xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Auth Factors
                  </span>
                  <span className="rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-medium text-primary">
                    {enabledFactorCount} Active
                  </span>
                </div>
                <ul className="space-y-2 font-mono text-xs">
                  <li className="flex items-center justify-between text-foreground">
                    <span className="inline-flex items-center gap-2">
                      <RiKey2Line className="size-3.5 text-primary" />
                      Credentials
                    </span>
                    <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                      Enabled
                    </span>
                  </li>
                  <li className="flex items-center justify-between text-foreground">
                    <span className="inline-flex items-center gap-2">
                      <RiFingerprintLine className="size-3.5 text-primary" />
                      WebAuthn Passkeys
                    </span>
                    <span
                      className={cn(
                        "text-[11px]",
                        authMethods.passkeyEnabled
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      )}
                    >
                      {authMethods.passkeyEnabled ? "Enabled" : "Off"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between text-foreground">
                    <span className="inline-flex items-center gap-2">
                      <RiMagicLine className="size-3.5 text-primary" />
                      Magic Link / OTP
                    </span>
                    <span
                      className={cn(
                        "text-[11px]",
                        controller.anyPasswordlessEnabled
                          ? "text-emerald-600 dark:text-emerald-400"
                          : "text-muted-foreground"
                      )}
                    >
                      {controller.anyPasswordlessEnabled ? "Enabled" : "Off"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between text-foreground">
                    <span className="inline-flex items-center gap-2">
                      <RiGlobalLine className="size-3.5 text-primary" />
                      Federated OAuth
                    </span>
                    <span className="text-[11px] text-muted-foreground">
                      {oauthProviders.length > 0
                        ? `${oauthProviders.length} Provider${oauthProviders.length > 1 ? "s" : ""}`
                        : "None"}
                    </span>
                  </li>
                </ul>
              </div>
            </div>

            {/* Tile 3: Security & Trust Posture */}
            <div className="flex flex-col justify-between rounded-2xl border border-border/80 bg-card/95 p-5 shadow-2xs">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Trust Posture
                  </span>
                  <RiShieldCheckLine className="size-4 text-primary" />
                </div>
                <div className="space-y-2.5 font-mono text-xs">
                  <div className="flex items-start gap-2">
                    <RiLock2Line className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <div>
                      <div className="font-medium text-foreground">
                        Zero-Trust Token Issuance
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Short-lived JWTs with strict audience &amp; scope binding.
                      </div>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <RiPulseLine className="mt-0.5 size-3.5 shrink-0 text-primary" />
                    <div>
                      <div className="font-medium text-foreground">
                        Session &amp; Device Guard
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        Real-time session revocation &amp; anomaly telemetry.
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Tile 4: Organization & Support Status */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/80 bg-muted/35 px-5 py-4 font-mono text-xs sm:col-span-2">
              <div className="space-y-0.5">
                <div className="font-medium text-foreground">
                  {organizationName || `${appName} Organization`}
                </div>
                <div className="text-[11px] text-muted-foreground">
                  {footerText ||
                    "Protected by AngkorGate OIDC & Gateway Access Controls"}
                </div>
              </div>
              {supportEmail && (
                <a
                  href={`mailto:${supportEmail}`}
                  className="rounded-lg border border-border bg-background px-3 py-1.5 text-[11px] text-foreground transition-colors hover:border-primary/50 hover:text-primary"
                >
                  Support: {supportEmail}
                </a>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  )
}
