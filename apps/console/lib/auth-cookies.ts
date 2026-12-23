import { getCookieDomain, shouldUseSecureCookies } from "./env"

export interface CookieSerializeOptions {
  httpOnly?: boolean
  secure?: boolean
  sameSite?: "lax" | "strict" | "none"
  path?: string
  maxAge?: number
  domain?: string
}

/**
 * Builds consistent cookie attributes across middleware, Route Handlers, and Server Actions,
 * automatically attaching `domain` when `COOKIE_DOMAIN` is configured for multi-subdomain deployments.
 */
export function buildAuthCookieOptions(options: {
  httpOnly?: boolean
  maxAge?: number
  secure?: boolean
} = {}): CookieSerializeOptions {
  const domain = getCookieDomain()
  return {
    httpOnly: options.httpOnly ?? true,
    secure: options.secure ?? shouldUseSecureCookies(),
    sameSite: "lax",
    path: "/",
    ...(options.maxAge !== undefined ? { maxAge: options.maxAge } : {}),
    ...(domain ? { domain } : {}),
  }
}

/**
 * Builds cookie deletion options matching the configured `path` and optional `COOKIE_DOMAIN`.
 */
export function buildClearCookieOptions(): { path: string; domain?: string } {
  const domain = getCookieDomain()
  return {
    path: "/",
    ...(domain ? { domain } : {}),
  }
}

export const AUTH_COOKIE_NAMES = [
  "angkorgate_token",
  "angkorgate_refresh_token",
  "angkorgate_user",
  "angkorgate_session",
  "angkorgate_tenant",
  "angkorgate_app",
  "angkorgate_accounts",
  "angkorgate_account_count",
] as const
