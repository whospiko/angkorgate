import { NextResponse, type NextRequest } from "next/server"
import { buildAuthCookieOptions, buildClearCookieOptions } from "@/lib/auth-cookies"
import { getConsoleUrl, getCoreApiUrl, getProfileUrl, getSigninUrl } from "@/lib/env"
import { resolveSubdomainRouteDecision } from "@/lib/subdomain-routing"
import {
  ACCOUNT_COUNT_COOKIE,
  ACCOUNT_VAULT_COOKIE,
  parseAccountVault,
  serializeAccountVault,
  upsertAccountInVault,
} from "@/features/auth/lib/account-vault"
import type { UserSummary } from "@/features/auth/types/auth.schemas"

const PROTECTED_PREFIXES = [
  "/dashboard",
  "/tenants",
  "/apps",
  "/users",
  "/rbac",
  "/oauth-providers",
  "/audit",
  "/api-keys",
  "/webhooks",
  "/api-explorer",
  "/oidc",
  "/settings",
  "/system",
]

function isAccessTokenValid(token?: string): boolean {
  if (!token) return false
  const parts = token.split(".")
  if (parts.length !== 3) return false
  try {
    const payloadJson = Buffer.from(parts[1], "base64url").toString("utf-8")
    const payload = JSON.parse(payloadJson) as { exp?: number }
    const now = Math.floor(Date.now() / 1000)
    return typeof payload.exp === "number" && Number.isFinite(payload.exp) && payload.exp > now
  } catch {
    return false
  }
}

interface RefreshedAuthData {
  accessToken: string
  refreshToken: string
  accessTokenExpiresIn?: number
  refreshTokenExpiresIn?: number
  user?: unknown
}

async function tryRefreshSession(
  request: NextRequest,
  refreshToken: string
): Promise<RefreshedAuthData | null> {
  try {
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json",
    }
    const ua = request.headers.get("user-agent")
    if (ua) headers["User-Agent"] = ua
    const forwardedFor =
      request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip")
    if (forwardedFor) headers["X-Forwarded-For"] = forwardedFor

    const res = await fetch(`${getCoreApiUrl()}/auth/refresh`, {
      method: "POST",
      headers,
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    })
    if (!res.ok) return null

    const json = (await res.json()) as { data?: RefreshedAuthData } | RefreshedAuthData
    const data =
      json && typeof json === "object" && "data" in json && json.data
        ? json.data
        : (json as RefreshedAuthData)
    if (!data?.accessToken || !data?.refreshToken) return null
    return data
  } catch {
    return null
  }
}

function buildCookieHeaderWithUpdates(
  request: NextRequest,
  updates: Record<string, string>
): string {
  const map = new Map<string, string>()
  for (const c of request.cookies.getAll()) {
    map.set(c.name, c.value)
  }
  for (const [k, v] of Object.entries(updates)) {
    map.set(k, v)
  }
  return Array.from(map.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join("; ")
}

function applyRefreshedCookies(
  response: NextResponse,
  data: RefreshedAuthData
) {
  response.cookies.set(
    "angkorgate_token",
    data.accessToken,
    buildAuthCookieOptions({ maxAge: data.accessTokenExpiresIn || 900 })
  )
  response.cookies.set(
    "angkorgate_refresh_token",
    data.refreshToken,
    buildAuthCookieOptions({ maxAge: data.refreshTokenExpiresIn || 7 * 24 * 60 * 60 })
  )
  if (data.user) {
    response.cookies.set(
      "angkorgate_user",
      JSON.stringify(data.user),
      buildAuthCookieOptions({ maxAge: data.refreshTokenExpiresIn || 7 * 24 * 60 * 60 })
    )
  }
}

function clearAuthCookies(response: NextResponse) {
  const clearOpts = buildClearCookieOptions()
  response.cookies.delete({ name: "angkorgate_token", ...clearOpts })
  response.cookies.delete({ name: "angkorgate_refresh_token", ...clearOpts })
  response.cookies.delete({ name: "angkorgate_user", ...clearOpts })
  response.cookies.delete({ name: "angkorgate_session", ...clearOpts })
  response.cookies.delete({ name: ACCOUNT_VAULT_COOKIE, ...clearOpts })
  response.cookies.delete({ name: ACCOUNT_COUNT_COOKIE, ...clearOpts })
}

async function applyRefreshedVaultUpdate(
  request: NextRequest,
  response: NextResponse,
  data: RefreshedAuthData
): Promise<Record<string, string>> {
  const updates: Record<string, string> = {}
  const user = data.user as Partial<UserSummary> | undefined
  if (!user?.id || !data.refreshToken) {
    return updates
  }
  const existingVault = await parseAccountVault(
    request.cookies.get(ACCOUNT_VAULT_COOKIE)?.value
  )
  const nextVault = upsertAccountInVault(existingVault, {
    id: user.id,
    email: user.email ?? null,
    phone: user.phone ?? null,
    fullName: user.fullName ?? null,
    avatarUrl: user.avatarUrl ?? null,
    roles: Array.isArray(user.roles) ? user.roles : [],
    refreshToken: data.refreshToken,
  })
  const encoded = await serializeAccountVault(nextVault)
  const maxAge = data.refreshTokenExpiresIn || 7 * 24 * 60 * 60
  const countStr = String(nextVault.accounts.length)
  response.cookies.set(
    ACCOUNT_VAULT_COOKIE,
    encoded,
    buildAuthCookieOptions({ maxAge })
  )
  response.cookies.set(
    ACCOUNT_COUNT_COOKIE,
    countStr,
    buildAuthCookieOptions({ maxAge })
  )
  updates[ACCOUNT_VAULT_COOKIE] = encoded
  updates[ACCOUNT_COUNT_COOKIE] = countStr
  return updates
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const token = request.cookies.get("angkorgate_token")?.value
  const refreshToken = request.cookies.get("angkorgate_refresh_token")?.value

  const isProtected = PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )

  let isValidToken = isAccessTokenValid(token)
  let refreshedData: RefreshedAuthData | null = null

  const hasInteraction = request.nextUrl.searchParams.has("interaction")
  const hasOidcError = request.nextUrl.searchParams.has("error")
  const hasAccountAction =
    request.nextUrl.searchParams.get("add_account") === "1" ||
    request.nextUrl.searchParams.get("switch") === "1" ||
    request.nextUrl.searchParams.get("prompt") === "select_account"

  // If landing on /login with unauthorized query param (and not an OIDC interaction), clear stale cookies
  if (
    pathname === "/login" &&
    request.nextUrl.searchParams.has("unauthorized") &&
    !hasInteraction
  ) {
    const response = NextResponse.next()
    clearAuthCookies(response)
    return response
  }

  const needsAuthCheck =
    isProtected ||
    pathname === "/login" ||
    pathname === "/" ||
    pathname === "/account" ||
    pathname.startsWith("/account/")

  // Attempt transparent refresh if access token is missing/expired and refresh token exists
  if (!isValidToken && refreshToken && needsAuthCheck) {
    refreshedData = await tryRefreshSession(request, refreshToken)
    if (refreshedData) {
      isValidToken = true
    }
  }

  // Host-aware multi-subdomain routing (`auth.`, `signin.`, `profile.`) when configured
  const subdomainDecision = resolveSubdomainRouteDecision({
    requestUrl: request.url,
    requestHost: request.headers.get("x-forwarded-host") || request.headers.get("host"),
    requestProto: request.headers.get("x-forwarded-proto"),
    pathname,
    search,
    isValidToken,
    isProtected,
    hasInteraction,
    hasOidcError,
    hasAccountAction,
    consoleUrl: getConsoleUrl(),
    signinUrl: getSigninUrl(),
    profileUrl: getProfileUrl(),
  })

  if (subdomainDecision) {
    const response = NextResponse.redirect(subdomainDecision.redirectTo)
    if (!isValidToken) {
      clearAuthCookies(response)
    } else if (refreshedData) {
      applyRefreshedCookies(response, refreshedData)
    }
    return response
  }

  // Redirect unauthenticated requests targeting protected routes to /login with unauthorized signal
  if (isProtected && !isValidToken) {
    const loginUrl = new URL("/login", request.url)
    const redirectTarget = `${pathname}${search}`
    loginUrl.searchParams.set("redirect", redirectTarget)
    loginUrl.searchParams.set("unauthorized", "1")
    const response = NextResponse.redirect(loginUrl)
    clearAuthCookies(response)
    return response
  }

  // Redirect authenticated requests away from /login to /dashboard unless completing an OIDC interaction, adding/switching accounts, or displaying an OIDC error
  if (pathname === "/login" && isValidToken && !hasInteraction && !hasOidcError && !hasAccountAction) {
    const response = NextResponse.redirect(new URL("/dashboard", request.url))
    if (refreshedData) {
      applyRefreshedCookies(response, refreshedData)
      await applyRefreshedVaultUpdate(request, response, refreshedData)
    }
    return response
  }

  // Root route redirection based on session status
  if (pathname === "/") {
    if (isValidToken) {
      const response = NextResponse.redirect(new URL("/dashboard", request.url))
      if (refreshedData) {
        applyRefreshedCookies(response, refreshedData)
        await applyRefreshedVaultUpdate(request, response, refreshedData)
      }
      return response
    }
    return NextResponse.redirect(new URL("/login", request.url))
  }

  if (refreshedData) {
    const requestHeaders = new Headers(request.headers)
    const cookieUpdates: Record<string, string> = {
      angkorgate_token: refreshedData.accessToken,
      angkorgate_refresh_token: refreshedData.refreshToken,
    }
    if (refreshedData.user) {
      cookieUpdates.angkorgate_user = JSON.stringify(refreshedData.user)
    }
    const preResponse = NextResponse.next()
    const vaultUpdates = await applyRefreshedVaultUpdate(
      request,
      preResponse,
      refreshedData
    )
    Object.assign(cookieUpdates, vaultUpdates)
    requestHeaders.set(
      "cookie",
      buildCookieHeaderWithUpdates(request, cookieUpdates)
    )
    const response = NextResponse.next({
      request: { headers: requestHeaders },
    })
    applyRefreshedCookies(response, refreshedData)
    for (const [k, v] of Object.entries(vaultUpdates)) {
      response.cookies.set(
        k,
        v,
        buildAuthCookieOptions({
          maxAge: refreshedData.refreshTokenExpiresIn || 7 * 24 * 60 * 60,
        })
      )
    }
    return response
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    /*
     * Match all request paths except:
     * - _next/static (static chunks and styles)
     * - _next/image (image optimization files)
     * - favicon.ico (browser icon)
     * - static file assets with common extensions (.svg, .png, .jpg, .css, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
}
