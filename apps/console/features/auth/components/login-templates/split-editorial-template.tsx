"use client"

import { cn } from "cn"
import {
  LoginAuthSurface,
  LoginBrandMark,
  LoginLegalFooter,
  resolveLoginCopy,
} from "../login-auth-surface"
import { DraggableCardFrame } from "./draggable-card-frame"
import { ShowcaseBlockList } from "./showcase-blocks"
import {
  LoginBackgroundBackdrop,
  buildCardSurfaceStyle,
  buildLoginThemeStyle,
  buildSplitPanelBackgroundStyle,
  getCardBlurClass,
  getCardRadiusClass,
  getCardShadowClass,
  getCardWidthClass,
} from "./style-utils"
import type { LoginTemplateComponentProps } from "./types"

export function SplitEditorialTemplate({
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
  const { style, copy, splitDirection } = customization
  const themeStyle = buildLoginThemeStyle(style)
  const cardSurfaceStyle = buildCardSurfaceStyle(style)
  const splitPanelStyle = buildSplitPanelBackgroundStyle(style)
  const isShowcaseRight = splitDirection === "showcase-right"
  const isEditor = Boolean(editorMode?.enabled)
  const hasCustomBgColor = Boolean(
    style.backgroundColor || style.backgroundSecondaryColor
  )
  const showCardChrome =
    style.cardShadow !== "flat" || Boolean(style.cardBackgroundColor)
  const footerHidden = customization.hiddenBlocks.includes("legal-footer")

  return (
    <div
      data-login-template="split-editorial"
      style={themeStyle}
      className={cn(
        "grid min-h-svh w-full bg-background lg:grid-cols-2",
        className
      )}
    >
      {/* Architectural Showcase Panel (Desktop) */}
      <aside
        style={splitPanelStyle}
        className={cn(
          "relative hidden flex-col justify-between overflow-hidden bg-[#171921] p-10 text-zinc-100 lg:flex xl:p-14 dark:bg-[#1d1f28]",
          isShowcaseRight
            ? "lg:order-2 lg:border-l lg:border-border/80"
            : "lg:order-1 lg:border-r lg:border-border/80"
        )}
      >
        {/* Architectural grid & Blurple atmospheric wash */}
        {style.backgroundMode === "default" || style.backgroundMode === "grid" ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_18%_18%,color-mix(in_oklch,var(--primary)_28%,transparent),transparent_52%),radial-gradient(circle_at_85%_82%,color-mix(in_oklch,var(--primary)_18%,transparent),transparent_50%)]"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.04)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.04)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black_45%,transparent_90%)]"
            />
          </>
        ) : (
          <LoginBackgroundBackdrop
            mode={style.backgroundMode}
            hasCustomBgColor={hasCustomBgColor}
          />
        )}

        {/* Top Identity Header */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <LoginBrandMark
              logoUrl={logoUrl}
              logoSize={logoSize}
              appName={appName}
              size="md"
            />
            <div>
              <div className="font-heading text-base font-semibold tracking-tight text-white">
                {appName}
              </div>
              <div className="font-mono text-[11px] text-zinc-400">
                {organizationName || "Identity & Gateway Plane"}
              </div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 rounded-none border border-white/15 bg-white/5 px-3 py-1 font-mono text-[11px] text-zinc-200">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            OIDC Core Active
          </span>
        </div>

        {/* Center Draggable Showcase Blocks */}
        <div className="relative z-10 my-auto max-w-lg py-10">
          <ShowcaseBlockList
            customization={customization}
            editorMode={editorMode}
            branding={branding}
            authMethods={authMethods}
            oauthProviders={oauthProviders}
            anyPasswordlessEnabled={controller.anyPasswordlessEnabled}
            tone="editorial-dark"
            layout="stack"
          />
        </div>

        {/* Bottom Org Footer */}
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-5 font-mono text-[11px] text-zinc-400">
          <span>
            {copy.customFooterText ||
              footerText ||
              organizationName ||
              `${appName} Identity Platform`}
          </span>
          {supportEmail && (
            <a
              href={`mailto:${supportEmail}`}
              onClick={isEditor ? (e) => e.preventDefault() : undefined}
              className="text-zinc-300 underline underline-offset-4 hover:text-white"
            >
              {supportEmail}
            </a>
          )}
        </div>
      </aside>

      {/* Sign-In Column */}
      <main
        className={cn(
          "flex flex-col justify-between px-5 py-8 sm:px-10 lg:px-14",
          isShowcaseRight ? "lg:order-1" : "lg:order-2"
        )}
      >
        {/* Compact Mobile Brand Header */}
        <div className="flex items-center justify-between border-b border-border/70 pb-4 lg:hidden">
          <div className="flex items-center gap-2.5">
            <LoginBrandMark
              logoUrl={logoUrl}
              logoSize={logoSize}
              appName={appName}
              size="sm"
            />
            <div className="font-heading text-sm font-semibold text-foreground">
              {appName}
            </div>
          </div>
          {organizationName && (
            <span className="rounded-none border border-border bg-muted/50 px-2.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              {organizationName}
            </span>
          )}
        </div>

        {/* Positioned Form Container */}
        <DraggableCardFrame
          cardX={style.cardX}
          cardY={style.cardY}
          editorMode={editorMode}
          cardClassName={getCardWidthClass(style.cardWidth)}
          className="py-8 lg:py-0"
        >
          <div
            style={cardSurfaceStyle}
            className={cn(
              "w-full",
              showCardChrome &&
                cn(
                  "border border-border/75 bg-card/90 p-6 sm:p-7",
                  getCardRadiusClass(style.cardRadius),
                  getCardShadowClass(style.cardShadow),
                  getCardBlurClass(style.cardBlur)
                )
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
              hideFooter
              headingTitle={`Sign in to ${appName}`}
            />
          </div>
        </DraggableCardFrame>

        {/* Clean Right Footer */}
        {!footerHidden && (
          <div className="mx-auto w-full max-w-[430px] pt-4">
            <LoginLegalFooter
              footerText={copy.customFooterText || footerText}
              supportEmail={supportEmail}
              align="left"
            />
          </div>
        )}
      </main>
    </div>
  )
}
