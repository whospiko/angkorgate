"use client"

import { cn } from "cn"
import {
  RiExchangeLine,
  RiKey2Line,
  RiLock2Line,
  RiRouterLine,
  RiShieldCheckLine,
} from "@remixicon/react"
import {
  LoginAuthSurface,
  LoginBrandMark,
  LoginLegalFooter,
  resolveLoginCopy,
} from "../login-auth-surface"
import type { LoginTemplateComponentProps } from "./types"

export function SplitEditorialTemplate({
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

  return (
    <div
      data-login-template="split-editorial"
      className={cn(
        "grid min-h-svh w-full bg-background lg:grid-cols-2",
        className
      )}
    >
      {/* Left Architectural Showcase Panel (Desktop) */}
      <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-border/80 bg-[#171921] p-10 text-zinc-100 lg:flex xl:p-14 dark:bg-[#1d1f28]">
        {/* Architectural grid & Blurple atmospheric wash */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_18%,color-mix(in_oklch,var(--primary)_28%,transparent),transparent_52%),radial-gradient(circle_at_85%_82%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_50%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_90%)]"
        />

        {/* Top Identity Header */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LoginBrandMark logoUrl={logoUrl} appName={appName} size="md" />
            <div>
              <div className="font-heading text-base font-semibold tracking-tight text-white">
                {appName}
              </div>
              <div className="font-mono text-[11px] text-zinc-400">
                {organizationName || "Identity & Gateway Plane"}
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-200">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            OIDC Core Active
          </span>
        </div>

        {/* Center Editorial Showcase & OIDC Motif */}
        <div className="relative z-10 my-auto max-w-lg space-y-8 py-10">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-2 rounded-md border border-primary/40 bg-primary/15 px-2.5 py-1 font-mono text-[11px] uppercase tracking-wider text-indigo-200">
              <RiShieldCheckLine className="size-3.5 text-primary" />
              Zero-Trust Access Gateway
            </div>
            <h2 className="font-heading text-3xl leading-tight font-bold tracking-tight text-white xl:text-4xl">
              Unified Identity &amp; API Gateway Control.
            </h2>
            <p className="font-mono text-xs leading-relaxed text-zinc-300/90 sm:text-sm">
              {appDescription}
            </p>
          </div>

          {/* OIDC / Gateway Architectural Flow Motif */}
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-5 backdrop-blur-xs">
            <div className="mb-4 flex items-center justify-between font-mono text-[11px] text-zinc-400">
              <span>AUTHENTICATION PIPELINE</span>
              <span className="text-indigo-300">OAUTH 2.1 / PKCE S256</span>
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                <RiKey2Line className="mb-2 size-4 text-primary" />
                <div className="font-mono text-xs font-medium text-white">
                  Verify
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-zinc-400">
                  Passkey / MFA
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                <RiExchangeLine className="mb-2 size-4 text-primary" />
                <div className="font-mono text-xs font-medium text-white">
                  Authorize
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-zinc-400">
                  OIDC Token Mint
                </div>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/25 p-3">
                <RiRouterLine className="mb-2 size-4 text-primary" />
                <div className="font-mono text-xs font-medium text-white">
                  Route
                </div>
                <div className="mt-0.5 font-mono text-[10px] text-zinc-400">
                  Gateway Policy
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-3 font-mono text-[10px] text-zinc-300">
              <span className="inline-flex items-center gap-1 rounded bg-white/5 px-2 py-0.5">
                <RiLock2Line className="size-3 text-primary" />
                RS256 / EdDSA JWKS
              </span>
              {authMethods.passkeyEnabled && (
                <span className="rounded bg-white/5 px-2 py-0.5">
                  WebAuthn FIDO2
                </span>
              )}
              {oauthProviders.length > 0 && (
                <span className="rounded bg-white/5 px-2 py-0.5">
                  {oauthProviders.length} Federated Provider
                  {oauthProviders.length > 1 ? "s" : ""}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Bottom Org Footer */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 font-mono text-[11px] text-zinc-400">
          <span>
            {footerText || organizationName || `${appName} Identity Platform`}
          </span>
          {supportEmail && (
            <a
              href={`mailto:${supportEmail}`}
              className="text-zinc-300 underline underline-offset-4 hover:text-white"
            >
              {supportEmail}
            </a>
          )}
        </div>
      </aside>

      {/* Right Sign-In Column */}
      <main className="flex flex-col justify-between px-5 py-8 sm:px-10 lg:px-14">
        {/* Compact Mobile Brand Header */}
        <div className="flex items-center justify-between border-b border-border/70 pb-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <LoginBrandMark logoUrl={logoUrl} appName={appName} size="sm" />
            <div className="font-heading text-sm font-semibold text-foreground">
              {appName}
            </div>
          </div>
          {organizationName && (
            <span className="rounded-full border border-border bg-muted/50 px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {organizationName}
            </span>
          )}
        </div>

        {/* Centered Form Container */}
        <div className="mx-auto my-auto w-full max-w-[400px] py-8 lg:py-0">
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
            hideFooter
            headingTitle={`Sign in to ${appName}`}
          />
        </div>

        {/* Clean Right Footer */}
        <div className="mx-auto w-full max-w-[400px] pt-4">
          <LoginLegalFooter
            footerText={footerText}
            supportEmail={supportEmail}
            align="left"
          />
        </div>
      </main>
    </div>
  )
}
