const SAME_ORIGIN_SENTINEL = "__SAME_ORIGIN__"

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, "")
}

/**
 * Server-side URL for angkorgate-core (falls back to NEXT_PUBLIC_CORE_API_URL).
 */
export function getCoreApiUrl(): string {
  const publicCore = process.env.NEXT_PUBLIC_CORE_API_URL?.trim()
  return stripTrailingSlash(
    process.env.CORE_API_URL ||
      (publicCore && publicCore !== SAME_ORIGIN_SENTINEL ? publicCore : "") ||
      "http://localhost:8080"
  )
}

/**
 * Browser-facing URL for angkorgate-core (OAuth initiation, Swagger, OIDC links).
 * When built with NEXT_PUBLIC_CORE_API_URL=__SAME_ORIGIN__ (single-container gateway),
 * resolves dynamically to window.location.origin in the browser.
 */
export function getPublicCoreUrl(): string {
  const configured = process.env.NEXT_PUBLIC_CORE_API_URL?.trim()
  if (configured && configured !== SAME_ORIGIN_SENTINEL) {
    return stripTrailingSlash(configured)
  }
  if (typeof window !== "undefined") {
    return stripTrailingSlash(window.location.origin)
  }
  const runtimePublic =
    process.env.PUBLIC_CORE_URL?.trim() ||
    process.env.AG_PUBLIC_URL?.trim() ||
    process.env.CONSOLE_URL?.trim()
  if (runtimePublic) {
    return stripTrailingSlash(runtimePublic)
  }
  return "http://localhost:8080"
}

/**
 * Browser-facing URL for angkorgate-console (OAuth callback & redirect base).
 */
export function getConsoleUrl(): string {
  const configured = process.env.NEXT_PUBLIC_CONSOLE_URL?.trim()
  if (configured && configured !== SAME_ORIGIN_SENTINEL) {
    return stripTrailingSlash(configured)
  }
  if (typeof window !== "undefined") {
    return stripTrailingSlash(window.location.origin)
  }
  const runtimeConsole =
    process.env.CONSOLE_URL?.trim() ||
    process.env.AG_PUBLIC_URL?.trim()
  if (runtimeConsole) {
    return stripTrailingSlash(runtimeConsole)
  }
  return "http://localhost:4000"
}

/**
 * Determines whether auth cookies should include the `Secure` attribute.
 * Set COOKIE_SECURE=false for local HTTP production/container runs (e.g. start-dev).
 */
export function shouldUseSecureCookies(): boolean {
  const explicit = process.env.COOKIE_SECURE?.trim().toLowerCase()
  if (explicit === "false" || explicit === "0") {
    return false
  }
  if (explicit === "true" || explicit === "1") {
    return true
  }
  return process.env.NODE_ENV === "production"
}
