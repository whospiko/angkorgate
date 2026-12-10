"use client"

import { cn } from "cn"
import Link from "next/link"
import { RiCommandLine, RiTerminalBoxLine } from "@remixicon/react"
import {
  LoginAuthSurface,
  LoginBrandMark,
  resolveLoginCopy,
} from "../login-auth-surface"
import type { LoginTemplateComponentProps } from "./types"

export function TerminalCyberTemplate({
  controller,
  branding,
  oauthProviders,
  oauthBaseUrl,
  oauthWebUrl,
  authMethods,
  existingOidcSession,
  className,
}: LoginTemplateComponentProps) {
  const { appName, logoUrl, organizationName, supportEmail, footerText } =
    resolveLoginCopy(branding)

  return (
    <div
      data-login-template="terminal-cyber"
      className={cn(
        "relative flex min-h-svh w-full flex-col justify-between overflow-hidden bg-background text-foreground",
        className
      )}
    >
      {/* 1px Architectural Engineering Grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black_55%,transparent_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent_60%)]"
      />

      {/* Top Monospace Telemetry Bar */}
      <header className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-border/80 bg-background/85 px-4 py-3 font-mono text-[11px] backdrop-blur-xs sm:px-8">
        <div className="flex items-center gap-2.5">
          <RiTerminalBoxLine className="size-4 text-primary" />
          <span className="font-semibold tracking-wider text-foreground">
            OIDC // GATEWAY AUTH
          </span>
          <span className="hidden text-muted-foreground sm:inline">
            [{appName.toUpperCase()}]
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span className="size-1.5 rounded-full bg-emerald-500" />
            SYS:ONLINE
          </span>
          <span className="hidden sm:inline">
            PASSKEY:{authMethods.passkeyEnabled ? "ON" : "OFF"}
          </span>
          <span className="hidden md:inline">
            PWL:{controller.anyPasswordlessEnabled ? "ON" : "OFF"}
          </span>
          <span>SSO:{oauthProviders.length}</span>
        </div>
      </header>

      {/* Centered Precision Console Frame */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-10 sm:px-6">
        <div className="relative w-full max-w-[448px]">
          {/* Precision Corner Crosshairs */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -left-1.5 -top-1.5 size-3 border-l-2 border-t-2 border-primary"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-1.5 -top-1.5 size-3 border-r-2 border-t-2 border-primary"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 -left-1.5 size-3 border-b-2 border-l-2 border-primary"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-1.5 -right-1.5 size-3 border-b-2 border-r-2 border-primary"
          />

          <div className="border border-border bg-card/95 shadow-sm backdrop-blur-xs">
            {/* Console Title Strip */}
            <div className="flex items-center justify-between border-b border-border/80 bg-muted/40 px-5 py-3 font-mono text-[11px]">
              <div className="flex items-center gap-2">
                <LoginBrandMark logoUrl={logoUrl} appName={appName} size="sm" />
                <span className="font-medium text-foreground">
                  auth.session.init
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-primary">
                <RiCommandLine className="size-3.5" />
                {controller.interactionParam ? "INTERACTION" : "DIRECT"}
              </span>
            </div>

            <div className="p-6 sm:p-7">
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
                surfaceTone="terminal"
                headingTitle={`${appName} Gate`}
              />
            </div>
          </div>
        </div>
      </main>

      {/* Bottom Telemetry Status Bar */}
      <footer className="relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border/80 bg-background/85 px-4 py-3 font-mono text-[11px] text-muted-foreground backdrop-blur-xs sm:px-8">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            ORG // {(organizationName || appName).toUpperCase()}
          </span>
          {footerText && <span className="hidden sm:inline">• {footerText}</span>}
          {supportEmail && (
            <a
              href={`mailto:${supportEmail}`}
              className="underline underline-offset-4 hover:text-primary"
            >
              {supportEmail}
            </a>
          )}
        </div>

        <div className="flex items-center gap-4">
          <Link href="/terms" className="hover:text-primary">
            TERMS
          </Link>
          <Link href="/privacy" className="hover:text-primary">
            PRIVACY
          </Link>
        </div>
      </footer>
    </div>
  )
}
