"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { apiClient, ApiError } from "@/lib/api-client"
import { buildAuthCookieOptions, buildClearCookieOptions } from "@/lib/auth-cookies"
import {
  extractHostname,
  getConsoleUrl,
  getPublicCoreUrl,
  getSigninUrl,
} from "@/lib/env"
import { resolvePostLoginDestination } from "@/lib/subdomain-routing"
import {
  ACCOUNT_COUNT_COOKIE,
  ACCOUNT_VAULT_COOKIE,
  removeAccountFromVault,
  setDefaultAccountInVault,
  toPublicAccountSummaries,
  upsertAccountInVault,
  type SignedInAccountSummary,
} from "../lib/account-vault"
import type { AuthActionResult, AuthSuccessData } from "../types/auth.schemas"
import {
  readAccountVault,
  upsertSessionIntoVault,
  writeAccountVaultToCookies,
} from "./account-vault-server"

async function resolveAllowedDashboardRoles(): Promise<string[]> {
  try {
    const branding = await apiClient.get<{ allowedDashboardRoles?: string[] }>(
      "/system/branding"
    )
    if (branding?.allowedDashboardRoles && branding.allowedDashboardRoles.length > 0) {
      return branding.allowedDashboardRoles
    }
  } catch {
    // Fallback to ADMIN
  }
  return ["ADMIN"]
}

function userCanAccessDashboard(roles: string[] | undefined, allowedRoles: string[]): boolean {
  return (roles || []).some((r) =>
    allowedRoles.some((allowed) => allowed.toUpperCase() === r.toUpperCase())
  )
}

function resolveDefaultSignOutRedirect(): string {
  const coreUrl = getPublicCoreUrl()
  if (coreUrl && /^https?:\/\//i.test(coreUrl)) {
    return `${coreUrl}/oidc/session/clear`
  }
  const signinUrl = getSigninUrl()
  const hasDedicatedSignin =
    extractHostname(signinUrl) !== extractHostname(getConsoleUrl())
  return hasDedicatedSignin ? `${signinUrl}/login` : "/login"
}

function clearAllAuthAndVaultCookies(
  cookieStore: Awaited<ReturnType<typeof cookies>>
) {
  const clearOpts = buildClearCookieOptions()
  cookieStore.delete({ name: "angkorgate_token", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_refresh_token", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_user", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_session", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_tenant", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_app", ...clearOpts })
  cookieStore.delete({ name: ACCOUNT_VAULT_COOKIE, ...clearOpts })
  cookieStore.delete({ name: ACCOUNT_COUNT_COOKIE, ...clearOpts })
}

export async function switchAccountAction(
  targetUserId: string,
  preferredDestination?: string
): Promise<{
  success: boolean
  redirectUrl?: string
  requiresReauth?: boolean
  email?: string | null
  message?: string
}> {
  const cookieStore = await cookies()
  const vault = await readAccountVault(cookieStore)
  const target = vault.accounts.find((a) => a.id === targetUserId)

  if (!target) {
    return {
      success: false,
      requiresReauth: true,
      message: "Account session was not found. Please sign in again.",
    }
  }

  let refreshed: AuthSuccessData
  try {
    refreshed = await apiClient.post<AuthSuccessData>("/auth/refresh", {
      refreshToken: target.refreshToken,
    })
  } catch (err) {
    // Prune stale/revoked session cleanly while leaving other accounts untouched
    const pruned = removeAccountFromVault(vault, targetUserId)
    await writeAccountVaultToCookies(cookieStore, pruned.vault)
    return {
      success: false,
      requiresReauth: true,
      email: target.email,
      message:
        err instanceof ApiError
          ? err.message
          : "This session has expired. Please sign in again.",
    }
  }

  const nextUser = refreshed.user
  const accessMaxAge = refreshed.accessTokenExpiresIn || 900
  const refreshMaxAge = refreshed.refreshTokenExpiresIn || 7 * 24 * 60 * 60

  cookieStore.set(
    "angkorgate_token",
    refreshed.accessToken,
    buildAuthCookieOptions({ maxAge: accessMaxAge })
  )
  cookieStore.set(
    "angkorgate_refresh_token",
    refreshed.refreshToken,
    buildAuthCookieOptions({ maxAge: refreshMaxAge })
  )
  cookieStore.set(
    "angkorgate_user",
    JSON.stringify(nextUser),
    buildAuthCookieOptions({ maxAge: refreshMaxAge })
  )
  // Reset tenant & app context cookies so switched user doesn't retain stale scope selection
  cookieStore.delete({ name: "angkorgate_tenant", ...buildClearCookieOptions() })
  cookieStore.delete({ name: "angkorgate_app", ...buildClearCookieOptions() })

  const nextVault = upsertAccountInVault(vault, {
    id: nextUser.id,
    email: nextUser.email ?? target.email,
    phone: nextUser.phone ?? target.phone,
    fullName: nextUser.fullName ?? target.fullName,
    avatarUrl: nextUser.avatarUrl ?? target.avatarUrl,
    roles: nextUser.roles || [],
    refreshToken: refreshed.refreshToken,
  })
  await writeAccountVaultToCookies(cookieStore, nextVault, refreshMaxAge)

  const allowedRoles = await resolveAllowedDashboardRoles()
  const hasDashboardAccess = userCanAccessDashboard(nextUser.roles, allowedRoles)
  const redirectUrl = resolvePostLoginDestination(
    hasDashboardAccess,
    preferredDestination || (hasDashboardAccess ? "/dashboard" : "/account")
  )

  return { success: true, redirectUrl }
}

/**
 * Prepares a stored account from the multi-account vault for an OIDC interaction login/selection.
 * Refreshes the account's session token server-side so stale sessions are caught cleanly
 * and rotated refresh tokens are persisted in the vault.
 */
export async function prepareOidcAccountAction(targetUserId: string): Promise<{
  success: boolean
  accessToken?: string
  email?: string | null
  userId?: string
  requiresReauth?: boolean
  message?: string
}> {
  const cookieStore = await cookies()
  const vault = await readAccountVault(cookieStore)
  const target = vault.accounts.find((a) => a.id === targetUserId)

  if (!target) {
    // Fallback to currently active cookie if matching ID without refresh token in vault
    const activeToken = cookieStore.get("angkorgate_token")?.value
    const rawUser = cookieStore.get("angkorgate_user")?.value
    if (activeToken && rawUser) {
      try {
        const parsed = JSON.parse(rawUser) as { id?: string; email?: string | null }
        if (parsed.id === targetUserId) {
          return {
            success: true,
            accessToken: activeToken,
            email: parsed.email ?? null,
            userId: parsed.id,
          }
        }
      } catch {
        // Ignore parse error
      }
    }
    return {
      success: false,
      requiresReauth: true,
      message: "Account session expired. Please sign in with credentials.",
    }
  }

  let refreshed: AuthSuccessData
  try {
    refreshed = await apiClient.post<AuthSuccessData>("/auth/refresh", {
      refreshToken: target.refreshToken,
    })
  } catch (err) {
    const pruned = removeAccountFromVault(vault, targetUserId)
    await writeAccountVaultToCookies(cookieStore, pruned.vault)
    return {
      success: false,
      requiresReauth: true,
      email: target.email,
      message:
        err instanceof ApiError
          ? err.message
          : "This session has expired. Please sign in again.",
    }
  }

  const nextUser = refreshed.user
  const accessMaxAge = refreshed.accessTokenExpiresIn || 900
  const refreshMaxAge = refreshed.refreshTokenExpiresIn || 7 * 24 * 60 * 60

  cookieStore.set(
    "angkorgate_token",
    refreshed.accessToken,
    buildAuthCookieOptions({ maxAge: accessMaxAge })
  )
  cookieStore.set(
    "angkorgate_refresh_token",
    refreshed.refreshToken,
    buildAuthCookieOptions({ maxAge: refreshMaxAge })
  )
  cookieStore.set(
    "angkorgate_user",
    JSON.stringify(nextUser),
    buildAuthCookieOptions({ maxAge: refreshMaxAge })
  )

  const nextVault = upsertAccountInVault(vault, {
    id: nextUser.id,
    email: nextUser.email ?? target.email,
    phone: nextUser.phone ?? target.phone,
    fullName: nextUser.fullName ?? target.fullName,
    avatarUrl: nextUser.avatarUrl ?? target.avatarUrl,
    roles: nextUser.roles || [],
    refreshToken: refreshed.refreshToken,
  })
  await writeAccountVaultToCookies(cookieStore, nextVault, refreshMaxAge)

  return {
    success: true,
    accessToken: refreshed.accessToken,
    email: nextUser.email ?? target.email,
    userId: nextUser.id,
  }
}

/**
 * Authenticates via email/password during an OIDC interaction and adds the account into the
 * multi-account vault before returning an access token for /oidc/interaction/:uid/token-login.
 */
export async function loginAndSaveAccountForOidcAction(
  email: string,
  password: string
): Promise<
  AuthActionResult & {
    accessToken?: string
    mfaRequired?: boolean
    mfaToken?: string
    backupCodesRemaining?: number
  }
> {
  try {
    const authData = await apiClient.post<
      AuthSuccessData & {
        mfaRequired?: boolean
        mfaToken?: string
        backupCodesRemaining?: number
      }
    >("/auth/login", { email, password })

    if (authData?.mfaRequired && authData?.mfaToken) {
      return {
        success: false,
        mfaRequired: true,
        mfaToken: authData.mfaToken,
        backupCodesRemaining: authData.backupCodesRemaining,
        email,
        message: "Additional verification is required.",
      }
    }

    if (!authData?.accessToken) {
      return {
        success: false,
        mfaRequired: Boolean(authData?.mfaRequired),
        message: "Additional verification is required.",
      }
    }

    const cookieStore = await cookies()
    const accessMaxAge = authData.accessTokenExpiresIn || 900
    const refreshMaxAge = authData.refreshTokenExpiresIn || 7 * 24 * 60 * 60

    cookieStore.set(
      "angkorgate_token",
      authData.accessToken,
      buildAuthCookieOptions({ maxAge: accessMaxAge })
    )
    if (authData.refreshToken) {
      cookieStore.set(
        "angkorgate_refresh_token",
        authData.refreshToken,
        buildAuthCookieOptions({ maxAge: refreshMaxAge })
      )
    }
    if (authData.user) {
      cookieStore.set(
        "angkorgate_user",
        JSON.stringify(authData.user),
        buildAuthCookieOptions({ maxAge: refreshMaxAge })
      )
    }

    await upsertSessionIntoVault(cookieStore, cookieStore, authData)

    return {
      success: true,
      accessToken: authData.accessToken,
    }
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof ApiError
          ? err.message
          : "Authentication failed. Please check credentials.",
    }
  }
}

export async function verifyMfaAndSaveAccountForOidcAction(
  mfaToken: string,
  rawCode: string
): Promise<
  AuthActionResult & {
    accessToken?: string
  }
> {
  const cleanCode = rawCode.trim()
  if (!mfaToken || !mfaToken.trim()) {
    return {
      success: false,
      message: "Your 2FA verification session expired. Please sign in again.",
    }
  }
  if (cleanCode.length < 6) {
    return {
      success: false,
      message: "Enter your 6-digit authenticator code or emergency backup code.",
    }
  }

  try {
    const authData = await apiClient.post<AuthSuccessData>(
      "/auth/login/mfa",
      { code: cleanCode },
      { token: mfaToken.trim() }
    )

    if (!authData?.accessToken) {
      return {
        success: false,
        message: "Verification succeeded without returning an access token.",
      }
    }

    const cookieStore = await cookies()
    const accessMaxAge = authData.accessTokenExpiresIn || 900
    const refreshMaxAge = authData.refreshTokenExpiresIn || 7 * 24 * 60 * 60

    cookieStore.set(
      "angkorgate_token",
      authData.accessToken,
      buildAuthCookieOptions({ maxAge: accessMaxAge })
    )
    if (authData.refreshToken) {
      cookieStore.set(
        "angkorgate_refresh_token",
        authData.refreshToken,
        buildAuthCookieOptions({ maxAge: refreshMaxAge })
      )
    }
    if (authData.user) {
      cookieStore.set(
        "angkorgate_user",
        JSON.stringify(authData.user),
        buildAuthCookieOptions({ maxAge: refreshMaxAge })
      )
    }

    await upsertSessionIntoVault(cookieStore, cookieStore, authData)

    return {
      success: true,
      accessToken: authData.accessToken,
    }
  } catch (err) {
    return {
      success: false,
      message:
        err instanceof ApiError
          ? err.message
          : "Invalid verification code. Please try again.",
    }
  }
}

export async function setDefaultAccountAction(
  targetUserId: string
): Promise<{ success: boolean; accounts: SignedInAccountSummary[] }> {
  const cookieStore = await cookies()
  const vault = await readAccountVault(cookieStore)
  const updated = setDefaultAccountInVault(vault, targetUserId)
  await writeAccountVaultToCookies(cookieStore, updated)
  return {
    success: true,
    accounts: toPublicAccountSummaries(updated),
  }
}

export async function removeAccountAction(
  targetUserId: string,
  preferredDestination?: string
): Promise<{
  signedOutAll: boolean
  redirectUrl: string
}> {
  const cookieStore = await cookies()
  const vault = await readAccountVault(cookieStore)
  const { vault: nextVault, removed, nextActiveAccount } = removeAccountFromVault(
    vault,
    targetUserId
  )

  if (removed?.refreshToken) {
    try {
      await apiClient.post("/auth/logout", { refreshToken: removed.refreshToken })
    } catch {
      // Non-blocking logout call
    }
  }

  if (nextVault.accounts.length === 0 || !nextActiveAccount) {
    clearAllAuthAndVaultCookies(cookieStore)
    return {
      signedOutAll: true,
      redirectUrl: resolveDefaultSignOutRedirect(),
    }
  }

  await writeAccountVaultToCookies(cookieStore, nextVault)

  // If the removed account was the active one, switch to nextActiveAccount
  if (vault.activeUserId === targetUserId) {
    const switched = await switchAccountAction(
      nextActiveAccount.id,
      preferredDestination
    )
    if (switched.success && switched.redirectUrl) {
      return {
        signedOutAll: false,
        redirectUrl: switched.redirectUrl,
      }
    }
    clearAllAuthAndVaultCookies(cookieStore)
    return {
      signedOutAll: true,
      redirectUrl: resolveDefaultSignOutRedirect(),
    }
  }

  return {
    signedOutAll: false,
    redirectUrl: preferredDestination || "/account",
  }
}

export async function logoutAllAccountsAction(): Promise<never> {
  const cookieStore = await cookies()
  const vault = await readAccountVault(cookieStore)

  const refreshTokens = new Set<string>()
  const currentRefresh = cookieStore.get("angkorgate_refresh_token")?.value
  if (currentRefresh) refreshTokens.add(currentRefresh)
  for (const acc of vault.accounts) {
    if (acc.refreshToken) refreshTokens.add(acc.refreshToken)
  }

  await Promise.allSettled(
    Array.from(refreshTokens).map((rt) =>
      apiClient.post("/auth/logout", { refreshToken: rt })
    )
  )

  clearAllAuthAndVaultCookies(cookieStore)
  redirect(resolveDefaultSignOutRedirect())
}
