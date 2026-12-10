"use client"

import type { CSSProperties } from "react"
import { cn } from "cn"
import {
  getContrastingHexForeground,
  sanitizeHexColor,
  type LoginBackgroundMode,
  type LoginButtonStyle,
  type LoginCardBlur,
  type LoginCardRadius,
  type LoginCardShadow,
  type LoginCardWidth,
  type ResolvedLoginTemplateStyle,
} from "../../types/login-customization"

export function buildLoginThemeStyle(
  style: ResolvedLoginTemplateStyle
): CSSProperties | undefined {
  const accent = sanitizeHexColor(style.accentColor)
  const bg = sanitizeHexColor(style.backgroundColor)
  if (!accent && !bg) return undefined

  const cssVars: Record<string, string> = {}
  if (accent) {
    cssVars["--primary"] = accent
    cssVars["--ring"] = accent
    cssVars["--primary-foreground"] = getContrastingHexForeground(accent)
  }
  if (bg) {
    cssVars["backgroundColor"] = bg
  }
  return cssVars as CSSProperties
}

export function getCardRadiusClass(radius: LoginCardRadius): string {
  switch (radius) {
    case "sharp":
      return "rounded-none"
    case "pill":
      return "rounded-3xl"
    case "rounded":
    default:
      return "rounded-2xl"
  }
}

export function getCardShadowClass(shadow: LoginCardShadow): string {
  switch (shadow) {
    case "flat":
      return "shadow-none"
    case "elevated":
      return "shadow-xl"
    case "glow":
      return "shadow-[0_0_44px_-10px_color-mix(in_oklch,var(--primary)_45%,transparent)]"
    case "soft":
    default:
      return "shadow-sm"
  }
}

export function getCardWidthClass(width: LoginCardWidth): string {
  switch (width) {
    case "compact":
      return "max-w-[370px]"
    case "wide":
      return "max-w-[500px]"
    case "default":
    default:
      return "max-w-[430px]"
  }
}

export function getCardBlurClass(blur: LoginCardBlur): string {
  switch (blur) {
    case "frosted":
      return "backdrop-blur-xl"
    case "subtle":
      return "backdrop-blur-sm"
    case "none":
    default:
      return ""
  }
}

export function getButtonStyleClass(buttonStyle: LoginButtonStyle): string {
  switch (buttonStyle) {
    case "gradient":
      return "bg-[linear-gradient(135deg,var(--primary),color-mix(in_oklch,var(--primary)_72%,#a855f7))] text-primary-foreground hover:opacity-95 shadow-sm"
    case "outline":
      return "border-2 border-primary bg-transparent text-primary hover:bg-primary/10"
    case "solid":
    default:
      return ""
  }
}

export function LoginBackgroundBackdrop({
  mode,
  hasCustomBgColor,
}: {
  mode: LoginBackgroundMode
  hasCustomBgColor?: boolean
}) {
  if (mode === "solid" || hasCustomBgColor) {
    if (mode === "solid") return null
  }

  switch (mode) {
    case "aurora":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden"
        >
          <div className="absolute -left-24 -top-28 h-[34rem] w-[34rem] rounded-full bg-[radial-gradient(circle,color-mix(in_oklch,var(--primary)_42%,transparent),transparent_68%)] blur-3xl" />
          <div className="absolute -right-24 top-1/4 h-[30rem] w-[30rem] rounded-full bg-[radial-gradient(circle,oklch(0.74_0.14_225_/_0.32),transparent_68%)] blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 h-[32rem] w-[32rem] rounded-full bg-[radial-gradient(circle,oklch(0.68_0.16_315_/_0.28),transparent_70%)] blur-3xl" />
        </div>
      )
    case "grid":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(to_right,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_oklch,var(--border)_55%,transparent)_1px,transparent_1px)] bg-[size:32px_32px] [mask-image:radial-gradient(ellipse_at_center,black_55%,transparent_100%)]"
        />
      )
    case "dots":
      return (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_14%,transparent)_1px,transparent_1px)] bg-[size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black_50%,transparent_95%)]"
        />
      )
    case "gradient":
      return (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute inset-0",
            "bg-[linear-gradient(135deg,color-mix(in_oklch,var(--primary)_18%,transparent)_0%,transparent_45%,color-mix(in_oklch,var(--primary)_12%,transparent)_100%)]"
          )}
        />
      )
    case "default":
    default:
      return null
  }
}
