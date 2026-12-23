import type { AppSetting } from "@/features/apps/types/apps.types"
import type { Permission, Role } from "../types/rbac.types"

export type RbacTab = "roles" | "permissions"

export interface RbacAppScopeItem {
  code: string
  label: string
  setting?: AppSetting
  roleCount: number
  permissionCount: number
}

export function resolveRbacTab(rawTab?: string | null): RbacTab {
  return rawTab === "permissions" ? "permissions" : "roles"
}

export function buildRbacUrl(tab: RbacTab = "roles", appCode?: string | null): string {
  const params = new URLSearchParams()
  if (tab === "permissions") {
    params.set("tab", "permissions")
  }
  const normalizedApp = appCode?.trim()
  if (normalizedApp && normalizedApp !== "all") {
    params.set("app", normalizedApp)
  }
  const qs = params.toString()
  return qs ? `/rbac?${qs}` : "/rbac"
}

export function buildRbacScopeItems(
  apps: AppSetting[],
  roles: Role[],
  permissions: Permission[]
): RbacAppScopeItem[] {
  const appMap = new Map<string, AppSetting>()
  for (const app of apps) {
    if (app.appCode) appMap.set(app.appCode, app)
  }

  const roleCounts = new Map<string, number>()
  const permCounts = new Map<string, number>()
  const extraCodes = new Set<string>()

  for (const role of roles) {
    if (!role.appCode) continue
    roleCounts.set(role.appCode, (roleCounts.get(role.appCode) ?? 0) + 1)
    if (!appMap.has(role.appCode)) extraCodes.add(role.appCode)
  }

  for (const perm of permissions) {
    if (!perm.appCode) continue
    permCounts.set(perm.appCode, (permCounts.get(perm.appCode) ?? 0) + 1)
    if (!appMap.has(perm.appCode)) extraCodes.add(perm.appCode)
  }

  return [
    ...apps.map((a) => ({
      code: a.appCode,
      label: a.name || a.appCode,
      setting: a,
      roleCount: roleCounts.get(a.appCode) ?? 0,
      permissionCount: permCounts.get(a.appCode) ?? 0,
    })),
    ...Array.from(extraCodes)
      .sort()
      .map((code) => ({
        code,
        label: code,
        setting: undefined,
        roleCount: roleCounts.get(code) ?? 0,
        permissionCount: permCounts.get(code) ?? 0,
      })),
  ]
}

export function filterRbacRoles(
  roles: Role[],
  selectedApp = "all",
  search = "",
  selectedWorkspace = "all"
): Role[] {
  const q = search.trim().toLowerCase()
  return roles.filter((r) => {
    const matchApp =
      selectedApp === "all"
        ? true
        : selectedApp === "_global"
          ? !r.appCode
          : r.appCode === selectedApp
    if (!matchApp) return false
    const matchWorkspace =
      selectedWorkspace === "all"
        ? true
        : selectedWorkspace === "_global"
          ? !r.tenantId
          : r.tenantId === selectedWorkspace
    if (!matchWorkspace) return false
    if (!q) return true
    return (
      r.code.toLowerCase().includes(q) ||
      r.name.toLowerCase().includes(q) ||
      Boolean(r.description && r.description.toLowerCase().includes(q)) ||
      Boolean(r.appCode && r.appCode.toLowerCase().includes(q))
    )
  })
}

export function filterRbacPermissions(
  permissions: Permission[],
  selectedApp = "all",
  selectedResource = "all",
  search = "",
  selectedAction = "all",
  selectedWorkspace = "all"
): Permission[] {
  const q = search.trim().toLowerCase()
  const actionFilter = selectedAction.trim().toLowerCase()
  return permissions.filter((p) => {
    const matchApp =
      selectedApp === "all"
        ? true
        : selectedApp === "_global"
          ? !p.appCode
          : p.appCode === selectedApp
    if (!matchApp) return false
    const matchWorkspace =
      selectedWorkspace === "all"
        ? true
        : selectedWorkspace === "_global"
          ? !p.tenantId
          : p.tenantId === selectedWorkspace
    if (!matchWorkspace) return false
    if (selectedResource !== "all" && p.resource !== selectedResource) return false
    if (actionFilter !== "all" && p.action.toLowerCase() !== actionFilter) return false
    if (!q) return true
    return (
      p.code.toLowerCase().includes(q) ||
      p.resource.toLowerCase().includes(q) ||
      p.action.toLowerCase().includes(q) ||
      Boolean(p.appCode && p.appCode.toLowerCase().includes(q)) ||
      Boolean(p.description && p.description.toLowerCase().includes(q))
    )
  })
}
