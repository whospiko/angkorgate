"use server"

import { revalidatePath } from "next/cache"
import { cookies } from "next/headers"
import { apiClient, ApiError } from "@/lib/api-client"
import type {
  UserProfile,
  UpdateProfileInput,
  AccountSession,
  AccountActionResult,
  MyWorkspaceData,
  MyLeaveBalanceSummary,
  SubmitMyLeaveInput,
  MfaStatus,
  MfaSetupResult,
  PendingEmailChangeStatus,
  MyLinkedOAuthAccount,
  AvailableOAuthProvider,
  MyLinkedOAuthOverview,
} from "../types/account.types"
import type {
  AttendanceLog,
  Employee,
  EmployeeSchedule,
  LeaveRequest,
  ScheduleOverride,
} from "@/features/employees"

/**
 * Fetch authenticated user's self profile
 */
export async function getMyProfile(): Promise<UserProfile | null> {
  try {
    const profile = await apiClient.get<UserProfile>("/auth/me")
    return profile
  } catch (error) {
    console.error("Failed to fetch self profile:", error)
    return null
  }
}

/**
 * Update authenticated user's profile (name, phone)
 */
export async function updateMyProfile(
  input: UpdateProfileInput
): Promise<AccountActionResult<UserProfile>> {
  try {
    const updated = await apiClient.patch<UserProfile>("/auth/me", input)
    revalidatePath("/account")
    revalidatePath("/dashboard")
    return {
      success: true,
      message: "Profile updated successfully.",
      data: updated,
    }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to update profile. Please try again."
    return { success: false, message }
  }
}

/**
 * Change current user's password
 */
export async function changeMyPasswordAction(
  oldPassword: string,
  newPassword: string
): Promise<AccountActionResult> {
  if (!oldPassword || !newPassword) {
    return {
      success: false,
      message: "Both current password and new password are required.",
    }
  }

  if (newPassword.length < 8) {
    return {
      success: false,
      message: "New password must be at least 8 characters long.",
    }
  }

  try {
    await apiClient.post("/auth/change-password", {
      oldPassword,
      newPassword,
    })
    return {
      success: true,
      message: "Password changed successfully. Your other active sessions have been invalidated.",
    }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to change password. Please check your current password."
    return { success: false, message }
  }
}

/**
 * List all active sessions for current user
 */
export async function getMySessionsAction(): Promise<AccountSession[]> {
  try {
    let currentRefreshToken: string | undefined
    try {
      const cookieStore = await cookies()
      currentRefreshToken = cookieStore.get("angkorgate_refresh_token")?.value
    } catch {
      // In non-cookie context
    }

    const queryStr = currentRefreshToken
      ? `?currentRefreshToken=${encodeURIComponent(currentRefreshToken)}`
      : ""

    const sessions = await apiClient.get<AccountSession[]>(`/auth/sessions${queryStr}`)
    return Array.isArray(sessions) ? sessions : []
  } catch (error) {
    console.error("Failed to fetch sessions:", error)
    return []
  }
}

/**
 * Revoke a specific active session
 */
export async function revokeSessionAction(
  sessionId: string
): Promise<AccountActionResult> {
  try {
    await apiClient.delete(`/auth/sessions/${sessionId}`)
    revalidatePath("/account")
    return {
      success: true,
      message: "Session terminated successfully.",
    }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to revoke session."
    return { success: false, message }
  }
}

/**
 * Revoke all other active sessions while preserving the current session
 */
export async function revokeOtherSessionsAction(): Promise<AccountActionResult<{ revokedCount: number }>> {
  try {
    let currentRefreshToken: string | undefined
    try {
      const cookieStore = await cookies()
      currentRefreshToken = cookieStore.get("angkorgate_refresh_token")?.value
    } catch {
      // In non-cookie context
    }

    if (!currentRefreshToken) {
      return {
        success: false,
        message: "Unable to identify your current session token. Please sign in again.",
      }
    }

    const result = await apiClient.post<{ revokedCount: number }>(
      "/auth/sessions/revoke-others",
      { currentRefreshToken }
    )
    revalidatePath("/account")
    const count = result?.revokedCount ?? 0
    return {
      success: true,
      message:
        count > 0
          ? `Revoked ${count} other active ${count === 1 ? "session" : "sessions"}.`
          : "No other active sessions to revoke.",
      data: result,
    }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to revoke other sessions."
    return { success: false, message }
  }
}

/**
 * Log out from all active devices and sessions
 */
export async function logoutAllSessionsAction(): Promise<AccountActionResult> {
  try {
    await apiClient.post("/auth/logout-all", {})
    revalidatePath("/account")
    return {
      success: true,
      message: "Successfully logged out from all sessions.",
    }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to log out of all sessions."
    return { success: false, message }
  }
}

export async function getMyWorkspaceAction(): Promise<MyWorkspaceData> {
  try {
    const employee = await apiClient.get<Employee | null>("/employees/me")
    if (!employee) {
      return {
        employee: null,
        schedules: [],
        overrides: [],
        leaveRequests: [],
        teamApprovals: [],
        attendance: [],
        balances: null,
      }
    }

    const [schedRes, leaveRes, approvalsRes, attendanceRes] = await Promise.all([
      apiClient
        .get<{ schedules: EmployeeSchedule[]; overrides: ScheduleOverride[] }>(
          "/employees/me/schedules"
        )
        .catch(() => ({ schedules: [], overrides: [] })),
      apiClient
        .get<{ requests: LeaveRequest[]; balances: MyLeaveBalanceSummary | null }>(
          "/employees/me/leave-requests"
        )
        .catch(() => ({ requests: [], balances: null })),
      apiClient.get<LeaveRequest[]>("/employees/me/approvals").catch(() => []),
      apiClient.get<AttendanceLog[]>("/employees/me/attendance").catch(() => []),
    ])

    return {
      employee,
      schedules: Array.isArray(schedRes?.schedules) ? schedRes.schedules : [],
      overrides: Array.isArray(schedRes?.overrides) ? schedRes.overrides : [],
      leaveRequests: Array.isArray(leaveRes?.requests) ? leaveRes.requests : [],
      teamApprovals: Array.isArray(approvalsRes) ? approvalsRes : [],
      attendance: Array.isArray(attendanceRes) ? attendanceRes : [],
      balances: leaveRes?.balances ?? null,
    }
  } catch {
    return {
      employee: null,
      schedules: [],
      overrides: [],
      leaveRequests: [],
      teamApprovals: [],
      attendance: [],
      balances: null,
    }
  }
}

export async function submitMyLeaveRequestAction(
  input: SubmitMyLeaveInput
): Promise<AccountActionResult<LeaveRequest>> {
  try {
    const created = await apiClient.post<LeaveRequest>("/employees/me/leave-requests", input)
    revalidatePath("/account")
    revalidatePath("/employees")
    return {
      success: true,
      message: "Leave request submitted successfully.",
      data: created,
    }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Failed to submit leave request."
    return { success: false, message }
  }
}

export async function cancelMyLeaveRequestAction(
  id: string
): Promise<AccountActionResult> {
  try {
    await apiClient.patch(`/employees/me/leave-requests/${encodeURIComponent(id)}/cancel`, {})
    revalidatePath("/account")
    revalidatePath("/employees")
    return { success: true, message: "Leave request cancelled." }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Failed to cancel leave request."
    return { success: false, message }
  }
}

export async function reviewMyTeamLeaveAction(
  id: string,
  decision: "APPROVED" | "REJECTED",
  reviewNote?: string
): Promise<AccountActionResult> {
  try {
    await apiClient.patch(`/employees/me/approvals/${encodeURIComponent(id)}/review`, {
      decision,
      reviewNote: reviewNote || undefined,
    })
    revalidatePath("/account")
    revalidatePath("/employees")
    return { success: true, message: `Leave request ${decision.toLowerCase()}.` }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Failed to review team leave request."
    return { success: false, message }
  }
}

export async function clockInMeAction(
  notes?: string,
  coords?: { latitude: number; longitude: number }
): Promise<AccountActionResult> {
  try {
    await apiClient.post("/employees/me/attendance/clock-in", {
      notes: notes || undefined,
      latitude: coords?.latitude,
      longitude: coords?.longitude,
    })
    revalidatePath("/account")
    revalidatePath("/employees")
    revalidatePath("/attendance")
    return { success: true, message: "Clocked in successfully." }
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Failed to clock in."
    return { success: false, message }
  }
}

export async function clockOutMeAction(notes?: string): Promise<AccountActionResult> {
  try {
    await apiClient.post("/employees/me/attendance/clock-out", { notes: notes || undefined })
    revalidatePath("/account")
    revalidatePath("/employees")
    return { success: true, message: "Clocked out successfully." }
  } catch (error) {
    const message = error instanceof ApiError ? error.message : "Failed to clock out."
    return { success: false, message }
  }
}

/**
 * Fetch current user's TOTP MFA status
 */
export async function getMyMfaStatusAction(): Promise<MfaStatus> {
  try {
    const status = await apiClient.get<MfaStatus>("/auth/mfa/status")
    return (
      status ?? {
        isEnabled: false,
        enabledAt: null,
        lastUsedAt: null,
        remainingBackupCodes: 0,
      }
    )
  } catch {
    return {
      isEnabled: false,
      enabledAt: null,
      lastUsedAt: null,
      remainingBackupCodes: 0,
    }
  }
}

/**
 * Initialize TOTP MFA setup (verifies password and returns QR + backup codes)
 */
export async function setupMyMfaAction(
  password: string
): Promise<AccountActionResult<MfaSetupResult>> {
  if (!password) {
    return { success: false, message: "Current password is required." }
  }
  try {
    const data = await apiClient.post<MfaSetupResult>("/auth/mfa/setup", { password })
    return { success: true, data }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to initialize two-factor setup."
    return { success: false, message }
  }
}

/**
 * Verify initial 6-digit TOTP code to enable MFA
 */
export async function verifyMyMfaSetupAction(
  code: string
): Promise<AccountActionResult> {
  if (!code.trim()) {
    return { success: false, message: "Please enter the 6-digit verification code." }
  }
  try {
    const res = await apiClient.post<{ message?: string }>("/auth/mfa/verify", {
      code: code.trim(),
    })
    revalidatePath("/account")
    return {
      success: true,
      message: res?.message || "Two-factor authentication is now enabled.",
    }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Invalid verification code."
    return { success: false, message }
  }
}

/**
 * Disable TOTP MFA (requires password + TOTP or backup code)
 */
export async function disableMyMfaAction(
  password: string,
  code: string
): Promise<AccountActionResult> {
  if (!password || !code.trim()) {
    return {
      success: false,
      message: "Current password and a verification code are required.",
    }
  }
  try {
    await apiClient.post("/auth/mfa/disable", { password, code: code.trim() })
    revalidatePath("/account")
    return { success: true, message: "Two-factor authentication disabled." }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to disable two-factor authentication."
    return { success: false, message }
  }
}

/**
 * Regenerate emergency backup codes (requires password + TOTP/backup code)
 */
export async function regenerateMyBackupCodesAction(
  password: string,
  code: string
): Promise<AccountActionResult<{ backupCodes: string[] }>> {
  if (!password || !code.trim()) {
    return {
      success: false,
      message: "Current password and verification code are required.",
    }
  }
  try {
    const res = await apiClient.post<{ backupCodes: string[] }>(
      "/auth/mfa/backup-codes/regenerate",
      { password, code: code.trim() }
    )
    revalidatePath("/account")
    return {
      success: true,
      message: "New backup codes generated. Store them in a safe place.",
      data: res,
    }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Failed to regenerate backup codes."
    return { success: false, message }
  }
}

/**
 * Check pending email change status
 */
export async function getPendingEmailChangeAction(): Promise<PendingEmailChangeStatus> {
  try {
    const status = await apiClient.get<PendingEmailChangeStatus>("/auth/email/change-status")
    return status ?? { pending: false }
  } catch {
    return { pending: false }
  }
}

/**
 * Request a primary email address change
 */
export async function requestEmailChangeAction(
  newEmail: string,
  mfaCode?: string
): Promise<AccountActionResult> {
  const trimmed = newEmail.trim()
  if (!trimmed) {
    return { success: false, message: "New email address is required." }
  }
  try {
    const res = await apiClient.post<{ message?: string }>("/auth/email/change-request", {
      newEmail: trimmed,
      mfaCode: mfaCode?.trim() || undefined,
    })
    revalidatePath("/account")
    return {
      success: true,
      message:
        res?.message ||
        "Confirmation email dispatched. Check the new inbox to confirm your change.",
    }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Failed to request email change."
    return { success: false, message }
  }
}

/**
 * Resend verification email for a pending email change
 */
export async function resendEmailChangeAction(): Promise<AccountActionResult> {
  try {
    const res = await apiClient.post<{ message?: string }>("/auth/email/resend", {})
    return {
      success: true,
      message: res?.message || "Verification email resent.",
    }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Failed to resend confirmation email."
    return { success: false, message }
  }
}

/**
 * Fetch linked social accounts and available OAuth providers for self-service linking
 */
export async function getMyLinkedOAuthAccountsAction(): Promise<MyLinkedOAuthOverview> {
  try {
    const [linkedRes, providersRes] = await Promise.all([
      apiClient
        .get<{ accounts?: MyLinkedOAuthAccount[] }>("/auth/oauth/me/accounts")
        .catch(() => ({ accounts: [] })),
      apiClient
        .get<{ providers?: AvailableOAuthProvider[] }>("/auth/oauth/providers")
        .catch(() => ({ providers: [] })),
    ])
    return {
      accounts: Array.isArray(linkedRes?.accounts) ? linkedRes.accounts : [],
      availableProviders: Array.isArray(providersRes?.providers)
        ? providersRes.providers
        : [],
    }
  } catch {
    return { accounts: [], availableProviders: [] }
  }
}

/**
 * Unlink a social OAuth provider from the current account
 */
export async function unlinkMyOAuthAccountAction(
  provider: string
): Promise<AccountActionResult> {
  try {
    await apiClient.delete(`/auth/oauth/me/accounts/${encodeURIComponent(provider)}`)
    revalidatePath("/account")
    return { success: true, message: `${provider} account unlinked.` }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : `Failed to unlink ${provider}.`
    return { success: false, message }
  }
}

/**
 * Start OAuth provider linking and return the Core authorization URL path
 */
export async function startMyOAuthLinkAction(
  provider: string,
  redirectUrl?: string
): Promise<AccountActionResult<{ authorizeUrl: string }>> {
  try {
    const res = await apiClient.post<{ state: string; authorizeUrl: string }>(
      `/auth/oauth/${encodeURIComponent(provider)}/link/start`,
      redirectUrl ? { redirect: redirectUrl } : {}
    )
    return { success: true, data: { authorizeUrl: res.authorizeUrl } }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : `Failed to start ${provider} linking.`
    return { success: false, message }
  }
}
