"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { apiClient, ApiError } from "@/lib/api-client"
import {
  AddTenantMemberSchema,
  CreateTenantSchema,
  TENANT_COOKIE_NAME,
  UpdateTenantSchema,
  type AddTenantMemberInput,
  type CreateTenantInput,
  type TenantMemberItem,
  type TenantMemberRole,
  type TenantWorkspace,
  type UpdateTenantInput,
} from "../types/tenants.types"

import { buildAuthCookieOptions, buildClearCookieOptions } from "@/lib/auth-cookies"
import { APP_COOKIE_NAME } from "@/features/apps/types/apps.types"

export async function getActiveTenantCookie(): Promise<string | null> {
  try {
    const cookieStore = await cookies()
    const val = cookieStore.get(TENANT_COOKIE_NAME)?.value?.trim()
    return val || null
  } catch {
    return null
  }
}

export async function setActiveTenantCookieAction(
  tenantId: string | null
): Promise<{ success: boolean; activeTenantId: string | null }> {
  const cookieStore = await cookies()
  const normalized = tenantId?.trim() || null
  if (!normalized || normalized === "all") {
    cookieStore.delete({ name: TENANT_COOKIE_NAME, ...buildClearCookieOptions() })
    cookieStore.delete({ name: APP_COOKIE_NAME, ...buildClearCookieOptions() })
    revalidatePath("/", "layout")
    return { success: true, activeTenantId: null }
  }

  cookieStore.set(
    TENANT_COOKIE_NAME,
    normalized,
    buildAuthCookieOptions({
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 30,
    })
  )
  cookieStore.delete({ name: APP_COOKIE_NAME, ...buildClearCookieOptions() })
  revalidatePath("/", "layout")
  return { success: true, activeTenantId: normalized }
}

export async function getTenants(): Promise<TenantWorkspace[]> {
  try {
    return await apiClient.get<TenantWorkspace[]>("/tenants")
  } catch {
    return []
  }
}

export async function getTenantMembers(tenantId: string): Promise<TenantMemberItem[]> {
  try {
    return await apiClient.get<TenantMemberItem[]>(
      `/tenants/${encodeURIComponent(tenantId)}/members`
    )
  } catch {
    return []
  }
}

export async function createTenantAction(
  input: CreateTenantInput
): Promise<{ success: boolean; tenant?: TenantWorkspace; error?: string }> {
  const parsed = CreateTenantSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid input" }
  }
  try {
    const tenant = await apiClient.post<TenantWorkspace>("/tenants", parsed.data)
    revalidatePath("/", "layout")
    revalidatePath("/tenants")
    return { success: true, tenant }
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : "Failed to create workspace"
    return { success: false, error: msg }
  }
}

export async function updateTenantAction(
  idOrSlug: string,
  input: UpdateTenantInput
): Promise<{ success: boolean; tenant?: TenantWorkspace; error?: string }> {
  const parsed = UpdateTenantSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid input" }
  }
  try {
    const tenant = await apiClient.patch<TenantWorkspace>(
      `/tenants/${encodeURIComponent(idOrSlug)}`,
      parsed.data
    )
    revalidatePath("/", "layout")
    revalidatePath("/tenants")
    return { success: true, tenant }
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : "Failed to update workspace"
    return { success: false, error: msg }
  }
}

export async function deleteTenantAction(
  idOrSlug: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await apiClient.delete(`/tenants/${encodeURIComponent(idOrSlug)}`)
    const active = await getActiveTenantCookie()
    if (active === idOrSlug) {
      await setActiveTenantCookieAction(null)
    } else {
      revalidatePath("/", "layout")
    }
    revalidatePath("/tenants")
    return { success: true }
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : "Failed to delete workspace"
    return { success: false, error: msg }
  }
}

export async function addTenantMemberAction(
  tenantId: string,
  input: AddTenantMemberInput
): Promise<{ success: boolean; member?: TenantMemberItem; error?: string }> {
  const parsed = AddTenantMemberSchema.safeParse(input)
  if (!parsed.success) {
    return { success: false, error: parsed.error.issues[0]?.message || "Invalid member input" }
  }
  try {
    const payload = {
      ...(parsed.data.email?.trim() ? { email: parsed.data.email.trim() } : {}),
      ...(parsed.data.userId?.trim() ? { userId: parsed.data.userId.trim() } : {}),
      role: parsed.data.role,
    }
    const member = await apiClient.post<TenantMemberItem>(
      `/tenants/${encodeURIComponent(tenantId)}/members`,
      payload
    )
    revalidatePath("/tenants")
    return { success: true, member }
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : "Failed to add workspace member"
    return { success: false, error: msg }
  }
}

export async function updateTenantMemberRoleAction(
  tenantId: string,
  userId: string,
  role: TenantMemberRole
): Promise<{ success: boolean; member?: TenantMemberItem; error?: string }> {
  try {
    const member = await apiClient.patch<TenantMemberItem>(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(userId)}`,
      { role }
    )
    revalidatePath("/tenants")
    return { success: true, member }
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : "Failed to update member role"
    return { success: false, error: msg }
  }
}

export async function removeTenantMemberAction(
  tenantId: string,
  userId: string
): Promise<{ success: boolean; error?: string }> {
  try {
    await apiClient.delete(
      `/tenants/${encodeURIComponent(tenantId)}/members/${encodeURIComponent(userId)}`
    )
    revalidatePath("/tenants")
    return { success: true }
  } catch (err) {
    const msg = err instanceof ApiError ? err.message : "Failed to remove workspace member"
    return { success: false, error: msg }
  }
}
