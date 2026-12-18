"use client"

import { cn } from "cn"
import {
  LoginAuthSurface,
  LoginBrandMark,
  resolveLoginCopy,
} from "../login-auth-surface"
import { DraggableCardFrame } from "./draggable-card-frame"
import { ShowcaseBlockList } from "./showcase-blocks"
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

export function EnterpriseBentoTemplate({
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
  const { appName, logoUrl, logoSize, organizationName } = resolveLoginCopy(branding)
  const { style, splitDirection } = customization
  const themeStyle = buildLoginThemeStyle(style)
  const cardSurfaceStyle = buildCardSurfaceStyle(style)
  const hasCustomBgColor = Boolean(
    style.backgroundColor || style.backgroundSecondaryColor
  )
  const isShowcaseLeft = splitDirection === "showcase-left"

  const cardRadius = getCardRadiusClass(style.cardRadius)
  const cardShadow = getCardShadowClass(style.cardShadow)
  const cardBlur = getCardBlurClass(style.cardBlur)

  return (
    <div
      data-login-template="enterprise-bento"
      style={themeStyle}
      className={cn(
        "relative flex min-h-svh w-full flex-col justify-center overflow-hidden bg-background px-4 py-8 sm:px-6 lg:px-10",
        className
      )}
    >
      {style.backgroundMode === "default" ? (
        !hasCustomBgColor && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_80%_50%_at_50%_-10%,color-mix(in_oklch,var(--primary)_11%,transparent),transparent_70%)]"
          />
        )
      ) : (
        <LoginBackgroundBackdrop
          mode={style.backgroundMode}
          hasCustomBgColor={hasCustomBgColor}
        />
      )}

      <div className="relative z-10 mx-auto w-full max-w-6xl space-y-4">
        {/* Top Enterprise Header Bar */}
        <header
          className={cn(
            "flex flex-wrap items-center justify-between gap-3 border border-border/80 bg-card px-5 py-3.5 shadow-none",
            cardRadius
          )}
        >
          <div className="flex items-center gap-3">
            <LoginBrandMark
              logoUrl={logoUrl}
              logoSize={logoSize}
              appName={appName}
              size="sm"
            />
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
            <span className="inline-flex items-center gap-1.5 rounded-none border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-emerald-700 dark:text-emerald-300">
              <span className="size-1.5 rounded-full bg-emerald-500" />
              Gateway Operational
            </span>
            <span className="hidden rounded-none border border-border bg-muted/50 px-2.5 py-0.5 text-muted-foreground sm:inline-flex">
              OIDC 1.0 • OAuth 2.1
            </span>
          </div>
        </header>

        {/* Bento Grid */}
        <main className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Primary Sign-In Bento Tile (First on Mobile) */}
          <div
            className={cn(
              "order-1 flex flex-col lg:col-span-5",
              isShowcaseLeft ? "lg:order-2" : "lg:order-1"
            )}
          >
            <DraggableCardFrame
              cardX={style.cardX}
              cardY={style.cardY}
              editorMode={editorMode}
              cardClassName={getCardWidthClass(style.cardWidth)}
            >
              <section
                style={cardSurfaceStyle}
                className={cn(
                  "w-full border border-border/85 bg-card p-6 sm:p-7",
                  cardRadius,
                  cardShadow,
                  cardBlur
                )}
              >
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
                  headingTitle="Sign In"
                  headingDescription="Authenticate with your account credentials or an enabled factor."
                  surfaceTone="default"
                />
              </section>
            </DraggableCardFrame>
          </div>

          {/* Identity & Security Capability Bento Matrix */}
          <aside
            className={cn(
              "order-2 lg:col-span-7",
              isShowcaseLeft ? "lg:order-1" : "lg:order-2"
            )}
          >
            <ShowcaseBlockList
              customization={customization}
              editorMode={editorMode}
              branding={branding}
              authMethods={authMethods}
              oauthProviders={oauthProviders}
              anyPasswordlessEnabled={controller.anyPasswordlessEnabled}
              tone="bento-card"
              layout="bento-grid"
            />
          </aside>
        </main>
      </div>
    </div>
  )
}
