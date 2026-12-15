import * as React from "react"
import { cn } from "cn"
import {
  DEFAULT_LOGO_SIZE,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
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

/**
 * Clamps and rounds a custom logo size into the persisted `20..160` px range,
 * returning `null` when unset or non-finite.
 */
export function normalizeLogoSize(logoSize?: number | null): number | null {
  if (typeof logoSize !== "number" || !Number.isFinite(logoSize)) {
    return null
  }
  return Math.min(LOGO_SIZE_MAX, Math.max(LOGO_SIZE_MIN, Math.round(logoSize)))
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
 * Computes the rendered height in pixels for a given UI surface so that the
 * user's chosen `logoSize` (`20..160` px) scales proportionally without
 * clipping compact headers or sidebars.
 */
export function resolveBrandLogoHeight(
  logoSize?: number | null,
  surface: BrandLogoSurface = "login"
): number {
  const size = normalizeLogoSize(logoSize) ?? DEFAULT_LOGO_SIZE

  switch (surface) {
    case "login":
      return size
    case "login-lg":
      return Math.min(LOGO_SIZE_MAX, Math.round(size * 1.1))
    case "sidebar":
      return size <= DEFAULT_LOGO_SIZE
        ? interpolateRange(size, LOGO_SIZE_MIN, DEFAULT_LOGO_SIZE, 20, 32)
        : interpolateRange(size, DEFAULT_LOGO_SIZE, LOGO_SIZE_MAX, 32, 72)
    case "header":
      return size <= DEFAULT_LOGO_SIZE
        ? interpolateRange(size, LOGO_SIZE_MIN, DEFAULT_LOGO_SIZE, 20, 32)
        : interpolateRange(size, DEFAULT_LOGO_SIZE, LOGO_SIZE_MAX, 32, 56)
    case "compact":
      return size <= DEFAULT_LOGO_SIZE
        ? interpolateRange(size, LOGO_SIZE_MIN, DEFAULT_LOGO_SIZE, 20, 28)
        : interpolateRange(size, DEFAULT_LOGO_SIZE, LOGO_SIZE_MAX, 28, 48)
    case "setup":
      return size <= DEFAULT_LOGO_SIZE
        ? interpolateRange(size, LOGO_SIZE_MIN, DEFAULT_LOGO_SIZE, 24, 48)
        : interpolateRange(size, DEFAULT_LOGO_SIZE, LOGO_SIZE_MAX, 48, 96)
  }
}

export interface BrandLogoProps {
  logoUrl?: string | null
  logoSize?: number | null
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
 * falls back to `/logo.jpeg` on fresh installs, scaled cleanly to `logoSize`.
 */
export function BrandLogo({
  logoUrl,
  logoSize,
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
  const heightPx = sizePx ?? resolveBrandLogoHeight(logoSize, surface)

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
