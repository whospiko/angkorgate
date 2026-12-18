"use client"

import { cn } from "cn"
import { LoginAuthSurface } from "../login-auth-surface"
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

export function GlassAuroraTemplate({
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
  const { style } = customization
  const themeStyle = buildLoginThemeStyle(style)
  const cardSurfaceStyle = buildCardSurfaceStyle(style)
  const hasCustomBgColor = Boolean(
    style.backgroundColor || style.backgroundSecondaryColor
  )
  const useNativeAurora =
    style.backgroundMode === "default" || style.backgroundMode === "aurora"

  return (
    <div
      data-login-template="glass-aurora"
      style={themeStyle}
      className={cn(
        "relative flex min-h-svh w-full flex-col overflow-hidden bg-[#eef0fb] dark:bg-[#191b24]",
        className
      )}
    >
      {useNativeAurora ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -left-24 -top-28 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,color-mix(in_oklch,var(--primary)_42%,transparent),transparent_68%)] blur-3xl dark:bg-[radial-gradient(circle,color-mix(in_oklch,var(--primary)_48%,transparent),transparent_68%)]" />
          <div className="absolute -right-24 top-1/4 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,oklch(0.76_0.13_225_/_0.38),transparent_68%)] blur-3xl dark:bg-[radial-gradient(circle,oklch(0.68_0.15_225_/_0.30),transparent_68%)]" />
          <div className="absolute -bottom-32 left-1/3 h-[32rem] w-[32rem] rounded-full bg-[radial-gradient(circle,oklch(0.72_0.16_315_/_0.30),transparent_70%)] blur-3xl dark:bg-[radial-gradient(circle,oklch(0.62_0.18_310_/_0.32),transparent_70%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_7%,transparent)_1px,transparent_1px)] bg-[size:24px_24px] opacity-55" />
        </div>
      ) : (
        <LoginBackgroundBackdrop
          mode={style.backgroundMode}
          hasCustomBgColor={hasCustomBgColor}
        />
      )}

      <main className="relative z-10 flex w-full flex-1 flex-col px-4 py-10 sm:px-6">
        <DraggableCardFrame
          cardX={style.cardX}
          cardY={style.cardY}
          editorMode={editorMode}
          cardClassName={getCardWidthClass(style.cardWidth)}
        >
          <div
            style={cardSurfaceStyle}
            className={cn(
              "relative w-full overflow-hidden border border-white/65 bg-white/75 p-6 sm:p-8 dark:border-white/15 dark:bg-card/65",
              getCardRadiusClass(style.cardRadius),
              getCardShadowClass(style.cardShadow),
              getCardBlurClass(style.cardBlur)
            )}
          >
            {/* Luminous top rim highlight */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/80 to-transparent"
            />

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
              headerAlign="center"
              surfaceTone="glass"
            />
          </div>
        </DraggableCardFrame>
      </main>
    </div>
  )
}
