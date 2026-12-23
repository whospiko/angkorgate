import "server-only"

import { apiClient } from "@/lib/api-client"
import { buildAuthCookieOptions } from "@/lib/auth-cookies"
import { resolvePostLoginDestination } from "@/lib/subdomain-routing"
import type { AuthSuccessData } from "../types/auth.schemas"
import { upsertSessionIntoVault } from "./account-vault-server"

/**
 * Resolves the safe post-login redirect path and persists HttpOnly session cookies.
 */
export async function establishAuthSession(
  authData: AuthSuccessData,
  redirectUrl = "/dashboard"
): Promise<string> {
  let branding: { allowedDashboardRoles?: string[] } | null = null
  try {
    branding = await apiClient.get<{ allowedDashboardRoles?: string[] }>(
      "/system/branding"
    )
  } catch {
    // Fallback to default ADMIN role if branding lookup fails
  }

  const allowedRoles =
    branding?.allowedDashboardRoles && branding.allowedDashboardRoles.length > 0
      ? branding.allowedDashboardRoles
      : ["ADMIN"]

  const userRoles = authData.user?.roles || []
  const hasAccess = userRoles.some((r) =>
    allowedRoles.some((allowed) => allowed.toUpperCase() === r.toUpperCase())
  )

  const targetPath = resolvePostLoginDestination(hasAccess, redirectUrl)

  try {
    const { cookies } = await import("next/headers")
    const cookieStore = await cookies()

    cookieStore.set(
      "angkorgate_token",
      authData.accessToken,
      buildAuthCookieOptions({ maxAge: authData.accessTokenExpiresIn || 900 })
    )

    if (authData.refreshToken) {
      cookieStore.set(
        "angkorgate_refresh_token",
        authData.refreshToken,
        buildAuthCookieOptions({ maxAge: authData.refreshTokenExpiresIn || 7 * 24 * 60 * 60 })
      )
    }

    if (authData.user) {
      cookieStore.set(
        "angkorgate_user",
        JSON.stringify(authData.user),
        buildAuthCookieOptions({ maxAge: authData.refreshTokenExpiresIn || 7 * 24 * 60 * 60 })
      )
    }

    await upsertSessionIntoVault(cookieStore, cookieStore, authData)
  } catch {
    // Non-request context (e.g. unit testing)
  }

  return targetPath
}
