import * as React from "react"
import { cn } from "cn"
import {
  DEFAULT_LOGO_SIZE,
  DEFAULT_SIDEBAR_LOGO_SIZE,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
  SIDEBAR_LOGO_SIZE_MAX,
  SIDEBAR_LOGO_SIZE_MIN,
} from "../types/branding.types"

export const DEFAULT_LOGO_URL = "/logo.jpeg"

export type BrandLogoSurface =
  | "login"
  | "login-lg"
  | "sidebar"
  | "header"
  | "compact"
  | "setup"

export function hasCustomLogoUrl(logoUrl?: string | null): boolean {
  return Boolean(logoUrl && logoUrl.trim().length > 0)
}

export function resolveLogoUrl(logoUrl?: string | null): string {
  return hasCustomLogoUrl(logoUrl) ? logoUrl!.trim() : DEFAULT_LOGO_URL
}

function clampBoundedLogoSize(
  value: number | null | undefined,
  min: number,
  max: number
): number | null {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return null
  }
  return Math.min(max, Math.max(min, Math.round(value)))
}

/**
 * Clamps and rounds the login logo size into the persisted `20..160` px range,
 * returning `null` when unset or non-finite.
 */
export function normalizeLogoSize(logoSize?: number | null): number | null {
  return clampBoundedLogoSize(logoSize, LOGO_SIZE_MIN, LOGO_SIZE_MAX)
}

/**
 * Clamps and rounds the sidebar & header logo size into `16..80` px, returning
 * `null` when unset or non-finite.
 */
export function normalizeSidebarLogoSize(
  sidebarLogoSize?: number | null
): number | null {
  return clampBoundedLogoSize(
    sidebarLogoSize,
    SIDEBAR_LOGO_SIZE_MIN,
    SIDEBAR_LOGO_SIZE_MAX
  )
}

function interpolateRange(
  value: number,
  inMin: number,
  inMax: number,
  outMin: number,
  outMax: number
): number {
  const ratio = (value - inMin) / (inMax - inMin)
  return Math.round(outMin + ratio * (outMax - outMin))
}

/**
 * Computes rendered height in pixels for each UI surface:
 * - `"sidebar"`, `"header"`, `"compact"` follow `sidebarLogoSize` (`16..80` px, default `32px`) independently of login size
 * - `"login"`, `"login-lg"`, `"setup"` follow `logoSize` (`20..160` px, default `40px`)
 */
export function resolveBrandLogoHeight(
  logoSize?: number | null,
  surface: BrandLogoSurface = "login",
  sidebarLogoSize?: number | null
): number {
  const loginPx = normalizeLogoSize(logoSize) ?? DEFAULT_LOGO_SIZE
  const sidebarPx =
    normalizeSidebarLogoSize(sidebarLogoSize) ?? DEFAULT_SIDEBAR_LOGO_SIZE

  switch (surface) {
    case "login":
      return loginPx
    case "login-lg":
      return Math.min(LOGO_SIZE_MAX, Math.round(loginPx * 1.1))
    case "sidebar":
      return sidebarPx
    case "header":
      return Math.min(56, Math.max(16, sidebarPx))
    case "compact":
      return normalizeSidebarLogoSize(sidebarLogoSize) !== null
        ? Math.min(48, Math.max(16, sidebarPx))
        : 28
    case "setup":
      return loginPx <= DEFAULT_LOGO_SIZE
        ? interpolateRange(loginPx, LOGO_SIZE_MIN, DEFAULT_LOGO_SIZE, 24, 48)
        : interpolateRange(loginPx, DEFAULT_LOGO_SIZE, LOGO_SIZE_MAX, 48, 96)
  }
}

export interface BrandLogoProps {
  logoUrl?: string | null
  logoSize?: number | null
  sidebarLogoSize?: number | null
  surface?: BrandLogoSurface
  sizePx?: number
  maxWidth?: number | string
  alt?: string
  className?: string
  customClassName?: string
  defaultClassName?: string
  style?: React.CSSProperties
  onError?: React.ReactEventHandler<HTMLImageElement>
}

/**
 * Renders the CMS-configured logo on a transparent background if present, or
 * falls back to `/logo.jpeg` on fresh installs, sized per surface.
 */
export function BrandLogo({
  logoUrl,
  logoSize,
  sidebarLogoSize,
  surface = "login",
  sizePx,
  maxWidth = "100%",
  alt = "AngkorGate",
  className,
  customClassName,
  defaultClassName,
  style,
  onError,
}: BrandLogoProps) {
  const hasCustomLogo = hasCustomLogoUrl(logoUrl)
  const src = resolveLogoUrl(logoUrl)
  const heightPx =
    sizePx ?? resolveBrandLogoHeight(logoSize, surface, sidebarLogoSize)

  const resolvedStyle: React.CSSProperties = {
    height: `${heightPx}px`,
    width: "auto",
    maxWidth,
    ...style,
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      data-custom-logo={hasCustomLogo ? "true" : "false"}
      data-logo-size={heightPx}
      style={resolvedStyle}
      className={cn(
        "shrink-0 rounded-none bg-transparent object-contain",
        hasCustomLogo ? customClassName : defaultClassName,
        className
      )}
      onError={onError}
    />
  )
}
