const SAME_ORIGIN_SENTINEL = "__SAME_ORIGIN__"

function stripTrailingSlash(url: string): string {
  return url.trim().replace(/\/+$/, "")
}

function readConfiguredPublicUrl(
  nextPublicEnv: string | undefined,
  serverEnv: string | undefined,
  fallbackUrl: string
): string {
  const configured = nextPublicEnv?.trim()
  if (configured && configured !== SAME_ORIGIN_SENTINEL) {
    return stripTrailingSlash(configured)
  }
  const runtime = serverEnv?.trim()
  if (runtime && runtime !== SAME_ORIGIN_SENTINEL) {
    return stripTrailingSlash(runtime)
  }
  return stripTrailingSlash(fallbackUrl)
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
 * Browser-facing URL for angkorgate-console admin dashboard (e.g. https://auth.example.com).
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
 * Hosted Sign-In / Sign-Up origin (e.g. https://signin.example.com).
 * Falls back to getConsoleUrl() when no dedicated sign-in subdomain is configured.
 */
export function getSigninUrl(): string {
  const configured = readConfiguredPublicUrl(
    process.env.NEXT_PUBLIC_SIGNIN_URL,
    process.env.SIGNIN_URL,
    ""
  )
  return configured || getConsoleUrl()
}

/**
 * Self-Service Account Portal origin (e.g. https://profile.example.com).
 * Falls back to getConsoleUrl() when no dedicated profile subdomain is configured.
 */
export function getProfileUrl(): string {
  const configured = readConfiguredPublicUrl(
    process.env.NEXT_PUBLIC_PROFILE_URL,
    process.env.PROFILE_URL,
    ""
  )
  return configured || getConsoleUrl()
}

/**
 * Returns a cross-subdomain URL (`https://profile.example.com/account`) when a dedicated
 * PROFILE_URL is configured, or the relative path (`/account`) in single-domain setups.
 */
export function getProfilePortalHref(path = "/account"): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  const rawProfile =
    process.env.PROFILE_URL?.trim() || process.env.NEXT_PUBLIC_PROFILE_URL?.trim()
  if (!rawProfile || rawProfile === SAME_ORIGIN_SENTINEL) {
    return normalizedPath
  }
  const profileUrl = getProfileUrl()
  const consoleHost = extractHostname(getConsoleUrl())
  const profileHost = extractHostname(profileUrl)
  if (profileHost && profileHost !== consoleHost) {
    return `${profileUrl}${normalizedPath}`
  }
  return normalizedPath
}

/**
 * Returns a cross-subdomain URL (`https://auth.example.com/dashboard`) when a dedicated
 * PROFILE_URL or SIGNIN_URL separates portals from CONSOLE_URL, or relative path otherwise.
 */
export function getConsolePortalHref(path = "/dashboard"): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  const rawConsole =
    process.env.CONSOLE_URL?.trim() || process.env.NEXT_PUBLIC_CONSOLE_URL?.trim()
  if (!rawConsole || rawConsole === SAME_ORIGIN_SENTINEL) {
    return normalizedPath
  }
  const consoleUrl = getConsoleUrl()
  const consoleHost = extractHostname(consoleUrl)
  const profileHost = extractHostname(getProfileUrl())
  const signinHost = extractHostname(getSigninUrl())
  if (
    consoleHost &&
    ((profileHost && profileHost !== consoleHost) ||
      (signinHost && signinHost !== consoleHost))
  ) {
    return `${consoleUrl}${normalizedPath}`
  }
  return normalizedPath
}

/**
 * Returns a cross-subdomain Sign-In URL (`https://signin.example.com/login`) when a
 * dedicated SIGNIN_URL is configured, or a relative path otherwise.
 */
export function getSigninPortalHref(path = "/login"): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`
  const rawSignin =
    process.env.SIGNIN_URL?.trim() || process.env.NEXT_PUBLIC_SIGNIN_URL?.trim()
  if (!rawSignin || rawSignin === SAME_ORIGIN_SENTINEL) {
    return normalizedPath
  }
  const signinUrl = getSigninUrl()
  const consoleHost = extractHostname(getConsoleUrl())
  const signinHost = extractHostname(signinUrl)
  if (signinHost && signinHost !== consoleHost) {
    return `${signinUrl}${normalizedPath}`
  }
  return normalizedPath
}

/**
 * Optional shared cookie domain (e.g. `.example.com`) for sharing session cookies across subdomains.
 * Rejects localhost/IP literals so local development remains host-only.
 */
export function getCookieDomain(): string | undefined {
  const raw =
    process.env.COOKIE_DOMAIN?.trim() ||
    process.env.NEXT_PUBLIC_COOKIE_DOMAIN?.trim()
  if (!raw) return undefined
  const clean = raw.replace(/:\d+$/, "").trim()
  if (!clean || clean === "localhost" || /^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) {
    return undefined
  }
  return clean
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

/**
 * Extracts normalized hostname (without port) from a URL or Host header value.
 */
export function extractHostname(urlOrHost?: string | null): string {
  if (!urlOrHost) return ""
  const raw = urlOrHost.split(",")[0]?.trim() || ""
  if (!raw) return ""
  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      return new URL(raw).hostname.toLowerCase()
    }
    return new URL(`http://${raw}`).hostname.toLowerCase()
  } catch {
    return raw.split(":")[0]?.toLowerCase() || ""
  }
}

/**
 * Extracts scheme://host origin from a full URL string, returning null when invalid.
 */
export function tryExtractUrlOrigin(value?: string | null): string | null {
  if (!value) return null
  try {
    const parsed = new URL(value.trim())
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.origin
    }
    return null
  } catch {
    return null
  }
}

/**
 * Returns normalized allowed portal origins from environment configuration and optional extras.
 */
export function getAllowedPortalOrigins(
  extraAllowedUrls: Array<string | null | undefined> = []
): Set<string> {
  return new Set(
    [
      process.env.CONSOLE_URL,
      process.env.NEXT_PUBLIC_CONSOLE_URL,
      process.env.SIGNIN_URL,
      process.env.NEXT_PUBLIC_SIGNIN_URL,
      process.env.PROFILE_URL,
      process.env.NEXT_PUBLIC_PROFILE_URL,
      process.env.PUBLIC_CORE_URL,
      process.env.AG_PUBLIC_URL,
      ...extraAllowedUrls,
    ]
      .filter((v): v is string => Boolean(v && v !== SAME_ORIGIN_SENTINEL))
      .map((v) => tryExtractUrlOrigin(v))
      .filter((v): v is string => Boolean(v))
  )
}

/**
 * Validates that a forwarded protocol header is strictly "http" or "https".
 */
export function normalizeForwardedProto(
  rawProto?: string | null,
  fallbackProto: "http" | "https" = "http"
): "http" | "https" {
  const first = rawProto?.split(",")[0]?.trim().toLowerCase()
  if (first === "https") return "https"
  if (first === "http") return "http"
  return fallbackProto
}

function hasUnsafeRedirectSequence(value: string): boolean {
  const check = (s: string): boolean =>
    /[\x00-\x1f\x7f\\]/.test(s) || s.startsWith("//") || s.startsWith("/\\")
  if (check(value)) return true
  let current = value
  for (let i = 0; i < 2; i++) {
    try {
      const decoded = decodeURIComponent(current)
      if (decoded === current) break
      if (check(decoded)) return true
      current = decoded
    } catch {
      return true
    }
  }
  return false
}

/**
 * Resolves a trusted public request origin, preferring configured portal origins and
 * rejecting untrusted `x-forwarded-host` values outside the configured allowlist.
 */
export function resolveTrustedRequestOrigin(params: {
  forwardedHost?: string | null
  forwardedProto?: string | null
  host?: string | null
  requestUrl?: string
  fallbackOrigin?: string
  extraAllowedUrls?: Array<string | null | undefined>
}): string {
  const allowedOrigins = getAllowedPortalOrigins(params.extraAllowedUrls)
  const allowedHosts = new Set(
    Array.from(allowedOrigins)
      .map((origin) => {
        try {
          return new URL(origin).host.toLowerCase()
        } catch {
          return ""
        }
      })
      .filter(Boolean)
  )

  const parsedRequest = params.requestUrl ? tryExtractUrlOrigin(params.requestUrl) : null
  const fallbackProto: "http" | "https" =
    parsedRequest?.startsWith("https://") ? "https" : "http"
  const proto = normalizeForwardedProto(params.forwardedProto, fallbackProto)

  const hasValidHostSyntax = (value: string): boolean => {
    if (!value || /[\x00-\x1f\x7f\\/@?#\s]/.test(value)) return false
    try {
      const parsed = new URL(`${proto}://${value}`)
      return Boolean(parsed.hostname) && parsed.host.toLowerCase() === value.toLowerCase()
    } catch {
      return false
    }
  }

  const isLocalHost = (hostname: string): boolean =>
    hostname === "localhost" || hostname === "127.0.0.1"

  const isTrustedHost = (candidateHost: string): boolean => {
    if (!hasValidHostSyntax(candidateHost)) return false
    let parsed: URL
    try {
      parsed = new URL(`${proto}://${candidateHost}`)
    } catch {
      return false
    }
    const normalizedHost = parsed.host.toLowerCase()
    if (allowedHosts.has(normalizedHost)) return true
    if (process.env.NODE_ENV === "production") {
      return false
    }
    if (allowedHosts.size === 0) {
      return true
    }
    return isLocalHost(parsed.hostname.toLowerCase())
  }

  const forwardedHost = params.forwardedHost?.split(",")[0]?.trim()
  if (forwardedHost && isTrustedHost(forwardedHost)) {
    return `${proto}://${forwardedHost}`
  }

  const directHost = params.host?.split(",")[0]?.trim()
  if (directHost && isTrustedHost(directHost)) {
    return `${proto}://${directHost}`
  }

  if (params.fallbackOrigin) {
    const safeFallback = tryExtractUrlOrigin(params.fallbackOrigin)
    if (safeFallback && (allowedOrigins.size === 0 || allowedOrigins.has(safeFallback))) {
      return safeFallback
    }
  }

  const configured =
    tryExtractUrlOrigin(process.env.CONSOLE_URL) ||
    tryExtractUrlOrigin(process.env.NEXT_PUBLIC_CONSOLE_URL) ||
    tryExtractUrlOrigin(process.env.AG_PUBLIC_URL) ||
    tryExtractUrlOrigin(process.env.PUBLIC_CORE_URL) ||
    tryExtractUrlOrigin(process.env.SIGNIN_URL) ||
    tryExtractUrlOrigin(process.env.PROFILE_URL)
  if (configured) {
    return configured
  }

  return parsedRequest || getConsoleUrl()
}

/**
 * Validates that a post-auth redirect target is either a relative path (`/foo`) or an absolute URL
 * matching one of AngkorGate's configured portal origins (Console, Sign-In, Profile, Public Core).
 */
export function resolveSafePortalRedirect(
  rawTarget: string | null | undefined,
  fallbackPath: string,
  extraAllowedUrls: Array<string | undefined> = []
): string {
  if (!rawTarget || typeof rawTarget !== "string") {
    return fallbackPath
  }
  const trimmed = rawTarget.trim()
  if (!trimmed || hasUnsafeRedirectSequence(trimmed)) {
    return fallbackPath
  }
  if (trimmed.startsWith("/")) {
    try {
      const parsed = new URL(trimmed, "http://angkorgate.local")
      if (parsed.origin !== "http://angkorgate.local") {
        return fallbackPath
      }
      return `${parsed.pathname}${parsed.search}${parsed.hash}`
    } catch {
      return fallbackPath
    }
  }

  const targetOrigin = tryExtractUrlOrigin(trimmed)
  if (!targetOrigin) return fallbackPath

  const allowedOrigins = getAllowedPortalOrigins(extraAllowedUrls)
  return allowedOrigins.has(targetOrigin) ? trimmed : fallbackPath
}
