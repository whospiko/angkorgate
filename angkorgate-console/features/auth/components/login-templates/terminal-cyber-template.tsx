"use client"

import { cn } from "cn"
import Link from "next/link"
import { RiCommandLine, RiTerminalBoxLine } from "@remixicon/react"
import {
  LoginAuthSurface,
  LoginBrandMark,
  resolveLoginCopy,
} from "../login-auth-surface"
import { DraggableCardFrame } from "./draggable-card-frame"
import {
  LoginBackgroundBackdrop,
  buildCardSurfaceStyle,
  buildLoginThemeStyle,
  getCardBlurClass,
  getCardRadiusClass,
  getCardShadowClass,
  getCardWidthClass,
} from "./style-utils"
import type { LoginTemplateComponentProps } from "./types"

export function TerminalCyberTemplate({
  controller,
  customization,
  editorMode,
  branding,
  oauthProviders,
  oauthBaseUrl,
  oauthWebUrl,
  authMethods,
  existingOidcSession,
  className,
}: LoginTemplateComponentProps) {
  const { appName, logoUrl, logoSize, organizationName, supportEmail, footerText } =
    resolveLoginCopy(branding)
  const { style, copy } = customization
  const themeStyle = buildLoginThemeStyle(style)
  const cardSurfaceStyle = buildCardSurfaceStyle(style)
  const hasCustomBgColor = Boolean(
    style.backgroundColor || style.backgroundSecondaryColor
  )
  const hasCustomGradient = Boolean(
    style.backgroundColor &&
      style.backgroundSecondaryColor &&
      style.backgroundMode !== "solid"
  )
  const useNativeGrid =
    style.backgroundMode === "default" || style.backgroundMode === "grid"
  const isEditor = Boolean(editorMode?.enabled)
  const footerHidden = customization.hiddenBlocks.includes("legal-footer")

  return (
    <div
      data-login-template="terminal-cyber"
      style={themeStyle}
      className={cn(
        "relative flex min-h-svh w-full flex-col justify-between overflow-hidden bg-background text-foreground",
        className
      )}
    >
      {useNativeGrid ? (
        <>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black_55%,transparent_100%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,color-mix(in_oklch,var(--primary)_10%,transparent),transparent_60%)]"
          />
        </>
      ) : (
        <LoginBackgroundBackdrop
          mode={style.backgroundMode}
          hasCustomBgColor={hasCustomBgColor}
        />
      )}

      {/* Top Monospace Telemetry Bar */}
      <header
        className={cn(
          "relative z-10 flex flex-wrap items-center justify-between gap-3 border-b border-border/80 px-4 py-3 font-mono text-[11px] backdrop-blur-xs sm:px-8",
          hasCustomGradient ? "bg-background/45" : "bg-background/85"
        )}
      >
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

      {/* Precision Console Frame */}
      <main className="relative z-10 flex flex-1 flex-col px-4 py-10 sm:px-6">
        <DraggableCardFrame
          cardX={style.cardX}
          cardY={style.cardY}
          editorMode={editorMode}
          cardClassName={getCardWidthClass(style.cardWidth)}
        >
          <div className="relative w-full">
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

            <div
              style={cardSurfaceStyle}
              className={cn(
                "overflow-hidden border border-border bg-card/95",
                getCardRadiusClass(style.cardRadius),
                getCardShadowClass(style.cardShadow),
                getCardBlurClass(style.cardBlur)
              )}
            >
              {/* Console Title Strip */}
              <div className="flex items-center justify-between border-b border-border/80 bg-muted/40 px-5 py-3 font-mono text-[11px]">
                <div className="flex items-center gap-2">
                  <LoginBrandMark
                    logoUrl={logoUrl}
                    logoSize={logoSize}
                    appName={appName}
                    size="sm"
                  />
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
                  customization={customization}
                  editorMode={editorMode}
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
        </DraggableCardFrame>
      </main>

      {/* Bottom Telemetry Status Bar */}
      {!footerHidden && (
        <footer
          className={cn(
            "relative z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border/80 px-4 py-3 font-mono text-[11px] text-muted-foreground backdrop-blur-xs sm:px-8",
            hasCustomGradient ? "bg-background/45" : "bg-background/85"
          )}
        >
          <div className="flex flex-wrap items-center gap-3">
            <span>ORG // {(organizationName || appName).toUpperCase()}</span>
            {(copy.customFooterText || footerText) && (
              <span className="hidden sm:inline">
                • {copy.customFooterText || footerText}
              </span>
            )}
            {supportEmail && (
              <a
                href={`mailto:${supportEmail}`}
                onClick={isEditor ? (e) => e.preventDefault() : undefined}
                className="underline underline-offset-4 hover:text-primary"
              >
                {supportEmail}
              </a>
            )}
          </div>

          <div className="flex items-center gap-4">
            <Link
              href="/terms"
              onClick={isEditor ? (e) => e.preventDefault() : undefined}
              className="hover:text-primary"
            >
              TERMS
            </Link>
            <Link
              href="/privacy"
              onClick={isEditor ? (e) => e.preventDefault() : undefined}
              className="hover:text-primary"
            >
              PRIVACY
            </Link>
          </div>
        </footer>
      )}
    </div>
  )
}
