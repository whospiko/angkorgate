import type { AppSetting } from "@/features/apps/types/apps.types"
import type { User } from "../types/users.types"

export type UserStatusFilter = "all" | "active" | "inactive" | "unverified"

export interface UserAppScopeItem {
  code: string
  label: string
  setting?: AppSetting
  userCount: number
}

export function buildUsersUrl(appCode?: string | null): string {
  const normalized = appCode?.trim()
  if (!normalized || normalized === "all") {
    return "/users"
  }
  const params = new URLSearchParams()
  params.set("app", normalized)
  return `/users?${params.toString()}`
}

export function buildUserScopeItems(apps: AppSetting[], users: User[]): UserAppScopeItem[] {
  const appMap = new Map<string, AppSetting>()
  for (const app of apps) {
    if (app.appCode) {
      appMap.set(app.appCode, app)
    }
  }

  const countByApp = new Map<string, number>()
  const extraCodes = new Set<string>()

  for (const u of users) {
    for (const code of u.appCodes || []) {
      if (!code) continue
      countByApp.set(code, (countByApp.get(code) ?? 0) + 1)
      if (!appMap.has(code)) {
        extraCodes.add(code)
      }
    }
  }

  return [
    ...apps.map((a) => ({
      code: a.appCode,
      label: a.name || a.appCode,
      setting: a,
      userCount: countByApp.get(a.appCode) ?? 0,
    })),
    ...Array.from(extraCodes)
      .sort()
      .map((code) => ({
        code,
        label: code,
        setting: undefined,
        userCount: countByApp.get(code) ?? 0,
      })),
  ]
}

export function collectDistinctUserRoles(users: User[]): string[] {
  const roles = new Set<string>()
  for (const u of users) {
    for (const role of u.roles || []) {
      if (role) roles.add(role)
    }
  }
  return Array.from(roles).sort()
}

export function filterDirectoryUsers(
  users: User[],
  filters: {
    selectedApp?: string
    workspaceFilter?: string
    statusFilter?: UserStatusFilter
    roleFilter?: string
    search?: string
  }
): User[] {
  const selectedApp = filters.selectedApp || "all"
  const workspaceFilter = filters.workspaceFilter || "all"
  const statusFilter = filters.statusFilter || "all"
  const roleFilter = filters.roleFilter || "all"
  const q = (filters.search || "").trim().toLowerCase()

  return users.filter((u) => {
    const userAppCodes = u.appCodes || []
    const matchApp =
      selectedApp === "all"
        ? true
        : selectedApp === "_global"
          ? userAppCodes.length === 0
          : userAppCodes.includes(selectedApp)
    if (!matchApp) return false

    const matchWorkspace =
      workspaceFilter === "all"
        ? true
        : workspaceFilter === "_global"
          ? !u.primaryTenantId
          : u.primaryTenantId === workspaceFilter
    if (!matchWorkspace) return false

    if (statusFilter === "active" && !u.isActive) return false
    if (statusFilter === "inactive" && u.isActive) return false
    if (statusFilter === "unverified" && u.isEmailVerified) return false

    const effectiveRoles = u.roles && u.roles.length > 0 ? u.roles : ["CUSTOMER"]
    if (roleFilter !== "all" && !effectiveRoles.includes(roleFilter)) {
      return false
    }

    if (!q) return true
    return (
      Boolean(u.email && u.email.toLowerCase().includes(q)) ||
      Boolean(u.phone && u.phone.toLowerCase().includes(q)) ||
      Boolean(u.fullName && u.fullName.toLowerCase().includes(q)) ||
      u.id.toLowerCase().includes(q) ||
      effectiveRoles.some((r) => r.toLowerCase().includes(q)) ||
      userAppCodes.some((code) => code.toLowerCase().includes(q))
    )
  })
}

export function getRoleBadgeTone(roleCode: string): "privileged" | "system" | "custom" {
  if (roleCode === "SUPER_ADMIN" || roleCode === "ADMIN") {
    return "privileged"
  }
  if (
    roleCode === "DEVELOPER" ||
    roleCode === "MANAGER" ||
    roleCode === "HR" ||
    roleCode === "ACCOUNTING" ||
    roleCode === "RECEPTIONIST" ||
    roleCode === "CUSTOMER"
  ) {
    return "system"
  }
  return "custom"
}
