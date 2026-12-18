"use client"

import type { CSSProperties } from "react"
import { cn } from "cn"
import {
  getContrastingHexForeground,
  isLightHexColor,
  sanitizeHexColor,
  type LoginBackgroundMode,
  type LoginButtonStyle,
  type LoginCardBlur,
  type LoginCardRadius,
  type LoginCardShadow,
  type LoginCardWidth,
  type ResolvedLoginTemplateStyle,
} from "../../types/login-customization"

function parseHexRgb(hex: string): [number, number, number] {
  const raw = hex.slice(1)
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : raw
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16),
  ]
}

export function mixHexColors(
  baseHex: string,
  targetHex: string,
  ratio: number
): string {
  const [r1, g1, b1] = parseHexRgb(baseHex)
  const [r2, g2, b2] = parseHexRgb(targetHex)
  const t = Math.min(1, Math.max(0, ratio))
  const ch = (a: number, b: number) =>
    Math.round(a + (b - a) * t)
      .toString(16)
      .padStart(2, "0")
  return `#${ch(r1, r2)}${ch(g1, g2)}${ch(b1, b2)}`.toUpperCase()
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = parseHexRgb(hex)
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

function applySurfaceContrastVars(
  target: Record<string, string>,
  isLight: boolean
) {
  if (isLight) {
    target["--foreground"] = "#0f172a"
    target["--card-foreground"] = "#0f172a"
    target["--muted-foreground"] = "#475569"
    target["--border"] = "rgba(15, 23, 42, 0.14)"
    target["--input"] = "rgba(15, 23, 42, 0.16)"
    target["--muted"] = "rgba(15, 23, 42, 0.05)"
    target["--secondary"] = "rgba(15, 23, 42, 0.06)"
    target["--secondary-foreground"] = "#0f172a"
  } else {
    target["--foreground"] = "#f8fafc"
    target["--card-foreground"] = "#f8fafc"
    target["--muted-foreground"] = "#94a3b8"
    target["--border"] = "rgba(248, 250, 252, 0.15)"
    target["--input"] = "rgba(248, 250, 252, 0.18)"
    target["--muted"] = "rgba(248, 250, 252, 0.07)"
    target["--secondary"] = "rgba(248, 250, 252, 0.09)"
    target["--secondary-foreground"] = "#f8fafc"
  }
}

export function buildLoginThemeStyle(
  style: ResolvedLoginTemplateStyle
): CSSProperties | undefined {
  const accent = sanitizeHexColor(style.accentColor)
  const bg = sanitizeHexColor(style.backgroundColor)
  const bg2 = sanitizeHexColor(style.backgroundSecondaryColor)
  const cardBg = sanitizeHexColor(style.cardBackgroundColor)
  if (!accent && !bg && !bg2 && !cardBg) return undefined

  const cssVars: Record<string, string> = {}
  if (accent) {
    cssVars["--primary"] = accent
    cssVars["--ring"] = accent
    cssVars["--primary-foreground"] = getContrastingHexForeground(accent)
  }

  const baseBg = bg ?? bg2
  if (baseBg) {
    cssVars["--background"] = baseBg
    cssVars["backgroundColor"] = baseBg
    if (bg && bg2 && style.backgroundMode !== "solid") {
      cssVars["backgroundImage"] = `linear-gradient(135deg, ${bg} 0%, ${bg2} 100%)`
    } else if (style.backgroundMode === "gradient") {
      const endColor = mixHexColors(baseBg, accent ?? "#5865F2", 0.24)
      cssVars["backgroundImage"] =
        `linear-gradient(135deg, ${baseBg} 0%, ${endColor} 100%)`
    }

    const bgIsLight = isLightHexColor(baseBg)
    applySurfaceContrastVars(cssVars, bgIsLight)

    // Harmonize auto card surface with custom page background when cardColor is unset
    if (!cardBg) {
      const autoCard = bgIsLight
        ? baseBg.toUpperCase() === "#FFFFFF"
          ? "#F8FAFC"
          : "#FFFFFF"
        : mixHexColors(baseBg, "#FFFFFF", 0.07)
      cssVars["--card"] = autoCard
      cssVars["--popover"] = autoCard
    }
  }

  if (cardBg) {
    cssVars["--card"] = cardBg
    cssVars["--popover"] = cardBg
    cssVars["--card-foreground"] = getContrastingHexForeground(cardBg)
  }

  return cssVars as CSSProperties
}

export function buildCardSurfaceStyle(
  style: ResolvedLoginTemplateStyle
): CSSProperties | undefined {
  const cardBg = sanitizeHexColor(style.cardBackgroundColor)
  if (!cardBg) return undefined

  const cssVars: Record<string, string> = {}
  const isTranslucent = style.cardBlur !== "none"
  cssVars["--card"] = cardBg
  cssVars["backgroundColor"] = isTranslucent ? hexToRgba(cardBg, 0.84) : cardBg
  applySurfaceContrastVars(cssVars, isLightHexColor(cardBg))
  return cssVars as CSSProperties
}

export function buildSplitPanelBackgroundStyle(
  style: ResolvedLoginTemplateStyle
): CSSProperties | undefined {
  const bg = sanitizeHexColor(style.backgroundColor)
  const bg2 = sanitizeHexColor(style.backgroundSecondaryColor)
  const baseBg = bg2 ?? bg
  if (!baseBg) return undefined
  // Keep split showcase architectural dark so light typography stays crisp
  const darkTint = isLightHexColor(baseBg)
    ? mixHexColors(baseBg, "#0B1120", 0.82)
    : mixHexColors(baseBg, "#09090B", 0.35)
  return { backgroundColor: darkTint }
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
