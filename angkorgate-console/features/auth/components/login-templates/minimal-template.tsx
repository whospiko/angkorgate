"use client"

import { cn } from "cn"
import {
  LoginAuthSurface,
} from "../login-auth-surface"
import {
  LoginBackgroundBackdrop,
  buildLoginThemeStyle,
  getCardBlurClass,
  getCardRadiusClass,
  getCardShadowClass,
  getCardWidthClass,
} from "./style-utils"
import type { LoginTemplateComponentProps } from "./types"

export function MinimalTemplate({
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
  const hasCustomBgColor = Boolean(style.backgroundColor)

  return (
    <div
      data-login-template="minimal"
      style={themeStyle}
      className={cn(
        "relative flex min-h-svh w-full flex-col items-center justify-center overflow-hidden bg-background px-4 py-10 sm:px-6",
        className
      )}
    >
      {style.backgroundMode === "default" ? (
        !hasCustomBgColor && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_75%_45%_at_50%_0%,color-mix(in_oklch,var(--primary)_14%,transparent),transparent_70%)]"
          />
        )
      ) : (
        <LoginBackgroundBackdrop
          mode={style.backgroundMode}
          hasCustomBgColor={hasCustomBgColor}
        />
      )}

      <div
        className={cn(
          "relative z-10 w-full",
          getCardWidthClass(style.cardWidth)
        )}
      >
        <div
          className={cn(
            "w-full border border-border/85 bg-card p-6 sm:p-8",
            style.cardBlur !== "none" && "bg-card/85",
            getCardRadiusClass(style.cardRadius),
            getCardShadowClass(style.cardShadow),
            getCardBlurClass(style.cardBlur)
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
            headerAlign="center"
            surfaceTone="default"
          />
        </div>
      </div>
    </div>
  )
}
