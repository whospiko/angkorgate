import type { AppSetting } from "@/features/apps/types/apps.types"
import type { Role } from "@/features/rbac/types/rbac.types"
import type { UserAppAssignment } from "../types/users.types"

export const GLOBAL_ROLE_SCOPE = "_global"

export interface RoleScopeGroup {
  scopeKey: string
  appCode: string | null
  label: string
  roles: Role[]
  selectedCount: number
  userHasAppAccess: boolean
}

export interface AppTokenClaimPreview {
  appCode: string
  appName: string
  appRoles: string[]
  effectiveRoles: string[]
  userHasAppAccess: boolean
}

export function groupRolesByAppScope(
  allRoles: Role[],
  selectedRoleCodes: string[],
  allApps: AppSetting[] = [],
  assignedApps: UserAppAssignment[] = []
): RoleScopeGroup[] {
  const appNameMap = new Map<string, string>()
  for (const app of allApps) {
    if (app.appCode) appNameMap.set(app.appCode, app.name || app.appCode)
  }
  const assignedSet = new Set(assignedApps.map((a) => a.appCode))
  const selectedSet = new Set(selectedRoleCodes)

  const buckets = new Map<string, Role[]>()
  for (const role of allRoles) {
    const key = role.appCode?.trim() || GLOBAL_ROLE_SCOPE
    const list = buckets.get(key) ?? []
    list.push(role)
    buckets.set(key, list)
  }

  const groups: RoleScopeGroup[] = []
  const sortedKeys = Array.from(buckets.keys()).sort((a, b) => {
    if (a === GLOBAL_ROLE_SCOPE) return -1
    if (b === GLOBAL_ROLE_SCOPE) return 1
    return a.localeCompare(b)
  })

  for (const key of sortedKeys) {
    const roles = buckets.get(key) ?? []
    const isGlobal = key === GLOBAL_ROLE_SCOPE
    groups.push({
      scopeKey: key,
      appCode: isGlobal ? null : key,
      label: isGlobal ? "Platform Global" : appNameMap.get(key) ?? key,
      roles,
      selectedCount: roles.filter((r) => selectedSet.has(r.code)).length,
      userHasAppAccess: isGlobal ? true : assignedSet.has(key),
    })
  }

  return groups
}

export function buildAppTokenClaimPreviews(
  allRoles: Role[],
  selectedRoleCodes: string[],
  allApps: AppSetting[] = [],
  assignedApps: UserAppAssignment[] = []
): AppTokenClaimPreview[] {
  const selectedSet = new Set(selectedRoleCodes)
  const selectedRoles = allRoles.filter((r) => selectedSet.has(r.code))
  const globalRoles = selectedRoles
    .filter((r) => !r.appCode?.trim())
    .map((r) => r.code)

  const appNameMap = new Map<string, string>()
  for (const app of allApps) {
    if (app.appCode && app.appCode !== "angkorgate-console") {
      appNameMap.set(app.appCode, app.name || app.appCode)
    }
  }
  const assignedSet = new Set(assignedApps.map((a) => a.appCode))
  const appCodes = new Set<string>()

  for (const a of assignedApps) {
    if (a.appCode && a.appCode !== "angkorgate-console") {
      appCodes.add(a.appCode)
    }
  }
  for (const r of selectedRoles) {
    const code = r.appCode?.trim()
    if (code && code !== "angkorgate-console") {
      appCodes.add(code)
    }
  }

  return Array.from(appCodes)
    .sort((a, b) => a.localeCompare(b))
    .map((appCode) => {
      const appRoles = selectedRoles
        .filter((r) => r.appCode?.trim() === appCode)
        .map((r) => r.code)
      const effectiveRoles = Array.from(new Set([...globalRoles, ...appRoles]))
      return {
        appCode,
        appName: appNameMap.get(appCode) ?? appCode,
        appRoles,
        effectiveRoles,
        userHasAppAccess: assignedSet.has(appCode),
      }
    })
}
