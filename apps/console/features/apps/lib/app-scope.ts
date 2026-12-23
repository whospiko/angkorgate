import type { AppSetting } from "../types/apps.types"

/**
 * Resolves the active Application Scope across URL query param override (?app=...)
 * and persistent header cookie (angkorgate_app).
 */
export function resolveEffectiveAppScope(
  urlAppParam?: string | null,
  cookieAppValue?: string | null
): string {
  const fromUrl = urlAppParam?.trim()
  if (fromUrl) {
    return fromUrl
  }
  const fromCookie = cookieAppValue?.trim()
  if (fromCookie) {
    return fromCookie
  }
  return "all"
}

export function sanitizeActiveAppCode(
  candidate: string | null | undefined,
  apps: AppSetting[]
): string {
  const clean = candidate?.trim() || "all"
  if (clean === "all" || clean === "_global") {
    return clean
  }
  return apps.some((a) => a.appCode === clean) ? clean : "all"
}
