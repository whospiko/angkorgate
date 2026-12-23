"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { apiClient, ApiError } from "@/lib/api-client"
import { buildAuthCookieOptions, buildClearCookieOptions } from "@/lib/auth-cookies"
import {
  APP_COOKIE_NAME,
  type AppSetting,
  type AppUsersResponse,
  type AssignAppUserResponse,
  type CreateAppInput,
  type UpdateAppInput,
} from "../types/apps.types"

export async function getActiveAppCookie(): Promise<string> {
  try {
    const cookieStore = await cookies()
    const val = cookieStore.get(APP_COOKIE_NAME)?.value?.trim()
    return val || "all"
  } catch {
    return "all"
  }
}

export async function setActiveAppCookieAction(
  appCode: string | null
): Promise<{ success: boolean; activeAppCode: string }> {
  const cookieStore = await cookies()
  const normalized = appCode?.trim() || "all"
  if (normalized === "all") {
    cookieStore.delete({ name: APP_COOKIE_NAME, ...buildClearCookieOptions() })
    revalidatePath("/", "layout")
    return { success: true, activeAppCode: "all" }
  }

  cookieStore.set(
    APP_COOKIE_NAME,
    normalized,
    buildAuthCookieOptions({
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 30,
    })
  )
  revalidatePath("/", "layout")
  return { success: true, activeAppCode: normalized }
}

export async function getApps(): Promise<AppSetting[]> {
  try {
    return await apiClient.get<AppSetting[]>("/admin/apps")
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) {
      redirect("/login?unauthorized=1&redirect=/apps")
    }
    console.error("Failed to fetch apps:", error)
    return []
  }
}

export async function getAppByCode(code: string): Promise<AppSetting | null> {
  try {
    return await apiClient.get<AppSetting>(`/admin/apps/${encodeURIComponent(code)}`)
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 401) {
      redirect(`/login?unauthorized=1&redirect=/apps/${encodeURIComponent(code)}`)
    }
    return null
  }
}

export async function createAppAction(
  input: CreateAppInput
): Promise<{ success: boolean; message?: string; data?: AppSetting }> {
  try {
    const created = await apiClient.post<AppSetting>("/admin/apps", input)
    revalidatePath("/apps")
    revalidatePath("/dashboard")
    return { success: true, data: created }
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to create application" }
  }
}

export async function updateAppAction(
  code: string,
  input: UpdateAppInput
): Promise<{ success: boolean; message?: string; data?: AppSetting }> {
  try {
    const updated = await apiClient.patch<AppSetting>(`/admin/apps/${encodeURIComponent(code)}`, input)
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(code)}`)
    return { success: true, data: updated }
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to update application" }
  }
}

export async function deleteAppAction(
  code: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await apiClient.delete(`/admin/apps/${encodeURIComponent(code)}`)
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(code)}`)
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to delete application" }
  }
}

export async function toggleAppFeatureAction(
  code: string,
  field: "passwordLogin" | "oauth" | "registration",
  value: boolean
): Promise<{ success: boolean; message?: string }> {
  try {
    await apiClient.patch(`/admin/apps/${encodeURIComponent(code)}/toggle`, {
      field,
      value,
    })
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(code)}`)
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to toggle feature" }
  }
}

export async function regenerateSecretAction(
  code: string,
  gracePeriodHours: number = 24
): Promise<{
  success: boolean
  clientSecret?: string
  secondaryClientSecret?: string | null
  secondarySecretExpiresAt?: string | null
  message?: string
}> {
  try {
    const res = await apiClient.post<{
      clientSecret: string
      secondaryClientSecret?: string | null
      secondarySecretExpiresAt?: string | null
    }>(`/admin/apps/${encodeURIComponent(code)}/regenerate-secret?gracePeriodHours=${gracePeriodHours}`)
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(code)}`)
    return {
      success: true,
      clientSecret: res.clientSecret,
      secondaryClientSecret: res.secondaryClientSecret,
      secondarySecretExpiresAt: res.secondarySecretExpiresAt,
    }
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to regenerate secret" }
  }
}

export async function updateAppScopesAction(
  code: string,
  scopeIds: string[]
): Promise<{ success: boolean; message?: string }> {
  try {
    await apiClient.put(`/admin/apps/${encodeURIComponent(code)}/scopes`, { scopeIds })
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(code)}`)
    return { success: true }
  } catch (error: any) {
    return { success: false, message: error.message || "Failed to update scopes" }
  }
}

export async function revealAppSecretAction(code: string): Promise<{
  success: boolean
  clientSecret?: string | null
  secondaryClientSecret?: string | null
  secondarySecretExpiresAt?: string | null
  stepUpRequired?: boolean
  message?: string
}> {
  try {
    const res = await apiClient.get<{
      clientSecret: string | null
      secondaryClientSecret: string | null
      secondarySecretExpiresAt: string | null
    }>(`/admin/apps/${encodeURIComponent(code)}/reveal-secret`)
    return {
      success: true,
      clientSecret: res.clientSecret,
      secondaryClientSecret: res.secondaryClientSecret,
      secondarySecretExpiresAt: res.secondarySecretExpiresAt,
    }
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 403) {
      return { success: false, stepUpRequired: true, message: error.message }
    }
    return {
      success: false,
      message: error instanceof Error ? error.message : "Failed to reveal app secret",
    }
  }
}

export async function getAppUsersAction(appCode: string): Promise<{
  success: boolean
  data?: AppUsersResponse
  message?: string
}> {
  try {
    const data = await apiClient.get<AppUsersResponse>(
      `/admin/apps/${encodeURIComponent(appCode)}/users`
    )
    return {
      success: true,
      data: {
        appCode: data?.appCode ?? appCode,
        requireAppAssignment: Boolean(data?.requireAppAssignment),
        users: Array.isArray(data?.users) ? data.users : [],
      },
    }
  } catch (error: unknown) {
    if (error instanceof ApiError && error.statusCode === 401) {
      redirect("/login?unauthorized=1&redirect=/apps")
    }
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to load application assigned users",
    }
  }
}

export async function setAppUsersAction(
  appCode: string,
  userIds: string[]
): Promise<{
  success: boolean
  data?: AppUsersResponse
  message?: string
}> {
  try {
    const data = await apiClient.put<AppUsersResponse>(
      `/admin/apps/${encodeURIComponent(appCode)}/users`,
      { userIds }
    )
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(appCode)}`)
    revalidatePath("/users")
    return {
      success: true,
      data: {
        appCode: data?.appCode ?? appCode,
        requireAppAssignment: Boolean(data?.requireAppAssignment),
        users: Array.isArray(data?.users) ? data.users : [],
      },
    }
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to update application user access",
    }
  }
}

export async function assignAppUserAction(
  appCode: string,
  userId: string
): Promise<{
  success: boolean
  data?: AssignAppUserResponse
  message?: string
}> {
  try {
    const data = await apiClient.post<AssignAppUserResponse>(
      `/admin/apps/${encodeURIComponent(appCode)}/users/${encodeURIComponent(userId)}`
    )
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(appCode)}`)
    revalidatePath("/users")
    revalidatePath(`/users/${encodeURIComponent(userId)}`)
    return { success: true, data }
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to assign user to application",
    }
  }
}

export async function removeAppUserAction(
  appCode: string,
  userId: string
): Promise<{ success: boolean; message?: string }> {
  try {
    await apiClient.delete(
      `/admin/apps/${encodeURIComponent(appCode)}/users/${encodeURIComponent(userId)}`
    )
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(appCode)}`)
    revalidatePath("/users")
    revalidatePath(`/users/${encodeURIComponent(userId)}`)
    return { success: true }
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to remove user from application",
    }
  }
}

export async function transferAppWorkspaceAction(
  code: string,
  targetTenantId: string
): Promise<{ success: boolean; message?: string; data?: AppSetting }> {
  try {
    const res = await apiClient.post<{ app?: AppSetting }>(
      `/admin/apps/${encodeURIComponent(code)}/transfer-workspace`,
      { targetTenantId }
    )
    revalidatePath("/apps")
    revalidatePath(`/apps/${encodeURIComponent(code)}`)
    revalidatePath("/tenants")
    revalidatePath("/dashboard")
    return { success: true, data: res?.app }
  } catch (error: unknown) {
    return {
      success: false,
      message:
        error instanceof Error
          ? error.message
          : "Failed to transfer application workspace",
    }
  }
}
