"use server"

import { redirect } from "next/navigation"
import { cookies } from "next/headers"
import { apiClient, ApiError } from "@/lib/api-client"
import { buildAuthCookieOptions, buildClearCookieOptions } from "@/lib/auth-cookies"
import { extractHostname, getConsoleUrl, getSigninUrl } from "@/lib/env"
import { resolvePostLoginDestination } from "@/lib/subdomain-routing"
import { getBranding } from "@/features/system/server/system-actions"
import { getPublicAuthMethods } from "@/features/system/server/runtime-config-actions"
import {
  ACCOUNT_COUNT_COOKIE,
  ACCOUNT_VAULT_COOKIE,
} from "../lib/account-vault"
import { upsertSessionIntoVault } from "./account-vault-server"
import {
  LoginSchema,
  RegisterSchema,
  type AuthActionResult,
  type AuthSuccessData,
  type MfaChallengeData,
  type RegisterActionResult,
  type UserSummary,
} from "../types/auth.schemas"

async function establishSessionAndRedirect(
  authData: AuthSuccessData,
  rawRedirect: FormDataEntryValue | null,
  externalRedirectUrl?: string | null
): Promise<never> {
  // Authorize dashboard access based on configured allowed roles (default: ADMIN)
  let branding = null
  try {
    branding = await getBranding()
  } catch {
    // Backend fallback
  }

  const allowedRoles =
    branding?.allowedDashboardRoles && branding.allowedDashboardRoles.length > 0
      ? branding.allowedDashboardRoles
      : ["ADMIN"]

  const userRoles = authData.user?.roles || []
  const hasAccess = userRoles.some((r) =>
    allowedRoles.some((allowed) => allowed.toUpperCase() === r.toUpperCase())
  )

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
      buildAuthCookieOptions({ maxAge: authData.refreshTokenExpiresIn || 604800 })
    )
  }

  cookieStore.set(
    "angkorgate_user",
    JSON.stringify(authData.user),
    buildAuthCookieOptions({ maxAge: authData.refreshTokenExpiresIn || 604800 })
  )

  await upsertSessionIntoVault(cookieStore, cookieStore, authData)

  if (
    externalRedirectUrl &&
    /^https?:\/\//i.test(externalRedirectUrl.trim())
  ) {
    redirect(externalRedirectUrl.trim())
  }

  const targetPath = resolvePostLoginDestination(
    hasAccess,
    typeof rawRedirect === "string" ? rawRedirect : null
  )

  redirect(targetPath)
}

export async function loginAction(
  _prevState: AuthActionResult | null,
  formData: FormData
): Promise<AuthActionResult> {
  const rawEmail = formData.get("email")
  const rawPassword = formData.get("password")
  const rawRedirect = formData.get("redirect")

  const result = LoginSchema.safeParse({
    email: rawEmail,
    password: rawPassword,
  })

  if (!result.success) {
    const flattened = result.error.flatten()
    return {
      success: false,
      message: "Please fill in all required fields properly.",
      errors: {
        email: flattened.fieldErrors.email,
        password: flattened.fieldErrors.password,
      },
    }
  }

  let authData: AuthSuccessData | MfaChallengeData
  try {
    authData = await apiClient.post<AuthSuccessData | MfaChallengeData>("/auth/login", {
      email: result.data.email,
      password: result.data.password,
    })
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.statusCode === 401
          ? "Invalid email or password. Please verify your credentials."
          : error.message
        : "An unexpected error occurred while contacting the authentication service."

    return {
      success: false,
      message,
    }
  }

  if (
    authData &&
    "mfaRequired" in authData &&
    authData.mfaRequired === true &&
    typeof authData.mfaToken === "string" &&
    authData.mfaToken.length > 0
  ) {
    return {
      success: false,
      mfaRequired: true,
      mfaToken: authData.mfaToken,
      backupCodesRemaining: authData.backupCodesRemaining,
      email: result.data.email,
    }
  }

  if (!authData || !("accessToken" in authData) || !authData.accessToken) {
    return {
      success: false,
      message: "Authentication response did not contain an access token.",
    }
  }

  return await establishSessionAndRedirect(authData, rawRedirect)
}

export async function verifyMfaLoginAction(
  mfaToken: string,
  rawCode: string,
  rawRedirect?: string | null
): Promise<AuthActionResult> {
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
      errors: { code: ["Enter a valid verification code."] },
    }
  }

  let authData: AuthSuccessData
  try {
    authData = await apiClient.post<AuthSuccessData>(
      "/auth/login/mfa",
      { code: cleanCode },
      { token: mfaToken.trim() }
    )
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.statusCode === 401
          ? error.message || "Invalid verification code or expired MFA session."
          : error.message
        : "Unable to verify two-factor code. Please try again."

    return {
      success: false,
      mfaRequired: true,
      mfaToken,
      message,
    }
  }

  if (!authData || !authData.accessToken) {
    return {
      success: false,
      mfaRequired: true,
      mfaToken,
      message: "Verification succeeded without returning a session token.",
    }
  }

  return await establishSessionAndRedirect(authData, rawRedirect ?? null)
}

export async function registerAction(
  _prevState: RegisterActionResult | null,
  formData: FormData
): Promise<RegisterActionResult> {
  const rawFullName = formData.get("fullName")
  const rawEmail = formData.get("email")
  const rawPassword = formData.get("password")
  const rawConfirmPassword = formData.get("confirmPassword")
  const rawAppCode = formData.get("appCode")
  const rawRedirect = formData.get("redirect")

  const result = RegisterSchema.safeParse({
    fullName: rawFullName,
    email: rawEmail,
    password: rawPassword,
    confirmPassword: rawConfirmPassword,
    appCode: typeof rawAppCode === "string" && rawAppCode.trim() ? rawAppCode.trim() : undefined,
  })

  if (!result.success) {
    const flattened = result.error.flatten()
    return {
      success: false,
      message: "Please correct the highlighted fields.",
      errors: {
        fullName: flattened.fieldErrors.fullName,
        email: flattened.fieldErrors.email,
        password: flattened.fieldErrors.password,
        confirmPassword: flattened.fieldErrors.confirmPassword,
      },
    }
  }

  interface RegisterBackendResponse extends Partial<AuthSuccessData> {
    message: string
    userId: string
    verificationRequired?: boolean
    appCode?: string | null
    assignedRoles?: string[]
  }

  let regData: RegisterBackendResponse
  try {
    regData = await apiClient.post<RegisterBackendResponse>("/auth/register", {
      fullName: result.data.fullName,
      email: result.data.email,
      password: result.data.password,
      ...(result.data.appCode ? { appCode: result.data.appCode } : {}),
    })
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "An unexpected error occurred while creating your account."
    return {
      success: false,
      message,
    }
  }

  // If email verification is disabled for this app/workspace and tokens were issued,
  // establish the user session immediately and route to the trusted app homeUrl or portal.
  if (!regData.verificationRequired && regData.accessToken && regData.user) {
    let trustedAppHomeUrl: string | null = null
    const targetAppCode = regData.appCode ?? result.data.appCode
    if (targetAppCode) {
      try {
        const methods = await getPublicAuthMethods(targetAppCode)
        trustedAppHomeUrl = methods.app?.homeUrl ?? null
      } catch {
        trustedAppHomeUrl = null
      }
    }

    await establishSessionAndRedirect(
      {
        accessToken: regData.accessToken,
        refreshToken: regData.refreshToken || "",
        accessTokenExpiresIn: regData.accessTokenExpiresIn || 900,
        refreshTokenExpiresIn: regData.refreshTokenExpiresIn || 604800,
        user: regData.user,
      },
      rawRedirect,
      trustedAppHomeUrl
    )
  }

  return {
    success: true,
    verificationRequired: regData.verificationRequired ?? true,
    message:
      regData.message ||
      "Account created! Please check your email to verify your address.",
    userId: regData.userId,
    appCode: regData.appCode ?? result.data.appCode ?? null,
    assignedRoles: regData.assignedRoles,
  }
}

export async function logoutAction(): Promise<void> {
  const cookieStore = await cookies()
  const refreshToken = cookieStore.get("angkorgate_refresh_token")?.value

  if (refreshToken) {
    try {
      await apiClient.post("/auth/logout", { refreshToken })
    } catch {
      // Backend logout failures should not block client logout
    }
  }

  const clearOpts = buildClearCookieOptions()
  cookieStore.delete({ name: "angkorgate_token", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_refresh_token", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_user", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_session", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_tenant", ...clearOpts })
  cookieStore.delete({ name: "angkorgate_app", ...clearOpts })
  cookieStore.delete({ name: ACCOUNT_VAULT_COOKIE, ...clearOpts })
  cookieStore.delete({ name: ACCOUNT_COUNT_COOKIE, ...clearOpts })

  const signinUrl = getSigninUrl()
  const hasDedicatedSignin =
    extractHostname(signinUrl) !== extractHostname(getConsoleUrl())
  redirect(hasDedicatedSignin ? `${signinUrl}/login` : "/login")
}

export async function getCurrentUser(): Promise<UserSummary | null> {
  const cookieStore = await cookies()
  const token = cookieStore.get("angkorgate_token")?.value
  if (!token) return null

  // Authoritatively verify with backend /auth/me to guarantee account is active
  try {
    const user = await apiClient.get<UserSummary>("/auth/me", { token })
    if (user && user.id && user.email) {
      return user
    }
  } catch {
    return null
  }

  return null
}

/**
 * Enforces that the caller is an authenticated platform administrator (SUPER_ADMIN or ADMIN).
 * Redirects unauthenticated visitors to /login and non-admin console users to /forbidden.
 */
export async function requirePlatformAdmin(): Promise<UserSummary> {
  const user = await getCurrentUser()
  if (!user) {
    redirect("/login?unauthorized=1")
  }
  const roles = (user.roles || []).map((r) => r.trim().toUpperCase())
  if (!roles.includes("SUPER_ADMIN") && !roles.includes("ADMIN")) {
    redirect("/forbidden")
  }
  return user
}

/**
 * Fetches the effective RBAC permission codes for the currently authenticated user.
 */
export async function getCurrentUserPermissions(): Promise<string[]> {
  const cookieStore = await cookies()
  const token = cookieStore.get("angkorgate_token")?.value
  if (!token) return []

  try {
    const perms = await apiClient.get<string[]>("/auth/me/permissions", { token })
    return Array.isArray(perms) ? perms : []
  } catch {
    return []
  }
}
