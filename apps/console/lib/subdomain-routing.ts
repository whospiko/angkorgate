import {
  extractHostname,
  getConsoleUrl,
  getProfileUrl,
  getSigninUrl,
  normalizeForwardedProto,
  resolveSafePortalRedirect,
  resolveTrustedRequestOrigin,
} from "./env"

export interface SubdomainRouteDecision {
  redirectTo: string
}

export interface SubdomainRoutingInput {
  requestUrl: string
  requestHost?: string | null
  requestProto?: string | null
  pathname: string
  search: string
  isValidToken: boolean
  isProtected: boolean
  hasInteraction: boolean
  hasOidcError: boolean
  hasAccountAction?: boolean
  consoleUrl?: string | null
  signinUrl?: string | null
  profileUrl?: string | null
}

const SIGNIN_PUBLIC_PREFIXES = [
  "/login",
  "/register",
  "/verify-email",
  "/auth",
  "/terms",
  "/privacy",
  "/unauthorized",
  "/forbidden",
]

function isPrefixMatch(pathname: string, prefixes: string[]): boolean {
  return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`))
}

function normalizeBaseOrigin(rawUrl: string | null | undefined, fallbackProto: string, fallbackHost: string): string {
  const trimmed = rawUrl?.trim().replace(/\/+$/, "")
  if (trimmed && (trimmed.startsWith("http://") || trimmed.startsWith("https://"))) {
    return trimmed
  }
  return `${fallbackProto}://${fallbackHost}`
}

/**
 * Resolves host-aware redirects when separate `auth.`, `signin.`, and `profile.`
 * subdomains are configured (`CONSOLE_URL`, `SIGNIN_URL`, `PROFILE_URL`).
 * Returns `null` in single-domain or localhost setups so default routing runs untouched.
 */
export function resolveSubdomainRouteDecision(
  input: SubdomainRoutingInput
): SubdomainRouteDecision | null {
  const parsedReq = new URL(input.requestUrl)
  const fallbackProto: "http" | "https" = parsedReq.protocol === "https:" ? "https" : "http"
  const reqProto = normalizeForwardedProto(input.requestProto, fallbackProto)
  const trustedOrigin = resolveTrustedRequestOrigin({
    forwardedHost: input.requestHost,
    forwardedProto: reqProto,
    host: parsedReq.host,
    requestUrl: input.requestUrl,
    extraAllowedUrls: [input.consoleUrl, input.signinUrl, input.profileUrl],
  })
  const reqHost = extractHostname(trustedOrigin) || parsedReq.hostname.toLowerCase()

  const consoleHost = extractHostname(input.consoleUrl)
  const signinHost = extractHostname(input.signinUrl)
  const profileHost = extractHostname(input.profileUrl)

  const hasDedicatedSignin = Boolean(signinHost && signinHost !== consoleHost)
  const hasDedicatedProfile = Boolean(profileHost && profileHost !== consoleHost)

  if (!hasDedicatedSignin && !hasDedicatedProfile) {
    return null
  }

  const consoleOrigin = normalizeBaseOrigin(input.consoleUrl, reqProto, consoleHost || reqHost)
  const signinOrigin = hasDedicatedSignin
    ? normalizeBaseOrigin(input.signinUrl, reqProto, signinHost)
    : consoleOrigin
  const profileOrigin = hasDedicatedProfile
    ? normalizeBaseOrigin(input.profileUrl, reqProto, profileHost)
    : consoleOrigin

  const currentOrigin = trustedOrigin
  const { pathname, search, isValidToken, isProtected, hasInteraction, hasOidcError, hasAccountAction } = input

  // 1. Dedicated Sign-In host (`signin.example.com`)
  if (hasDedicatedSignin && reqHost === signinHost) {
    if (pathname === "/") {
      if (isValidToken) {
        return { redirectTo: `${consoleOrigin}/dashboard` }
      }
      return { redirectTo: `${signinOrigin}/login` }
    }
    if (pathname === "/login" && isValidToken && !hasInteraction && !hasOidcError && !hasAccountAction) {
      return { redirectTo: `${consoleOrigin}/dashboard` }
    }
    if (pathname === "/account" || pathname.startsWith("/account/")) {
      return { redirectTo: `${profileOrigin}${pathname}${search}` }
    }
    if (isProtected && !isPrefixMatch(pathname, SIGNIN_PUBLIC_PREFIXES)) {
      return { redirectTo: `${consoleOrigin}${pathname}${search}` }
    }
    return null
  }

  // 2. Dedicated Self-Service Profile host (`profile.example.com`)
  if (hasDedicatedProfile && reqHost === profileHost) {
    if (pathname === "/") {
      if (isValidToken) {
        return { redirectTo: `${profileOrigin}/account` }
      }
      const target = `${profileOrigin}/account`
      return { redirectTo: `${signinOrigin}/login?redirect=${encodeURIComponent(target)}` }
    }
    if (pathname === "/account" || pathname.startsWith("/account/")) {
      if (!isValidToken) {
        const target = `${currentOrigin}${pathname}${search}`
        return {
          redirectTo: `${signinOrigin}/login?redirect=${encodeURIComponent(target)}&unauthorized=1`,
        }
      }
      return null
    }
    if (pathname === "/login" || pathname === "/register" || pathname === "/verify-email") {
      return { redirectTo: `${signinOrigin}${pathname}${search}` }
    }
    if (isProtected) {
      return { redirectTo: `${consoleOrigin}${pathname}${search}` }
    }
    return null
  }

  // 3. Console / Dashboard host (`auth.example.com`) when dedicated Sign-In / Profile subdomains exist
  if ((hasDedicatedSignin || hasDedicatedProfile) && reqHost === consoleHost) {
    if (hasDedicatedProfile && (pathname === "/account" || pathname.startsWith("/account/"))) {
      return { redirectTo: `${profileOrigin}${pathname}${search}` }
    }
    if (isProtected && !isValidToken) {
      const target = `${currentOrigin}${pathname}${search}`
      return {
        redirectTo: `${signinOrigin}/login?redirect=${encodeURIComponent(target)}&unauthorized=1`,
      }
    }
    if (pathname === "/login" && !hasInteraction && !hasAccountAction) {
      if (isValidToken && !hasOidcError) {
        return { redirectTo: `${consoleOrigin}/dashboard` }
      }
      return { redirectTo: `${signinOrigin}/login${search}` }
    }
    if (pathname === "/register" || pathname === "/verify-email") {
      return { redirectTo: `${signinOrigin}${pathname}${search}` }
    }
    if (pathname === "/") {
      if (isValidToken) {
        return { redirectTo: `${consoleOrigin}/dashboard` }
      }
      const target = `${consoleOrigin}/dashboard`
      return { redirectTo: `${signinOrigin}/login?redirect=${encodeURIComponent(target)}` }
    }
  }

  return null
}

/**
 * Resolves post-login destination across single-domain and multi-subdomain deployments.
 * Preserves relative `/dashboard` and `/account` paths when dedicated subdomains are not configured.
 */
export function resolvePostLoginDestination(
  hasDashboardAccess: boolean,
  rawRedirect?: string | null
): string {
  const consoleUrl = getConsoleUrl()
  const signinUrl = getSigninUrl()
  const profileUrl = getProfileUrl()

  const consoleHost = extractHostname(consoleUrl)
  const hasDedicatedSignin =
    Boolean(process.env.SIGNIN_URL?.trim() || process.env.NEXT_PUBLIC_SIGNIN_URL?.trim()) &&
    extractHostname(signinUrl) !== consoleHost
  const hasDedicatedProfile =
    Boolean(process.env.PROFILE_URL?.trim() || process.env.NEXT_PUBLIC_PROFILE_URL?.trim()) &&
    extractHostname(profileUrl) !== consoleHost

  const defaultDashboard = hasDedicatedSignin ? `${consoleUrl}/dashboard` : "/dashboard"
  const defaultAccount = hasDedicatedProfile ? `${profileUrl}/account` : "/account"
  const fallbackDest = hasDashboardAccess ? defaultDashboard : defaultAccount

  const safeTarget = resolveSafePortalRedirect(rawRedirect, fallbackDest, [
    consoleUrl,
    signinUrl,
    profileUrl,
  ])

  if (!hasDashboardAccess) {
    if (safeTarget.startsWith("/account")) return safeTarget
    if (safeTarget.startsWith("http://") || safeTarget.startsWith("https://")) {
      try {
        const parsed = new URL(safeTarget)
        if (parsed.pathname.startsWith("/account")) {
          return safeTarget
        }
      } catch {
        // fallback below
      }
    }
    return defaultAccount
  }

  return safeTarget
}
