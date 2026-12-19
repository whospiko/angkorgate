export type SidebarGroupKey =
  | "overview"
  | "identity"
  | "directory"
  | "operations"
  | "hr"
  | "api"

export interface SidebarSectionMeta {
  key: SidebarGroupKey
  title: string
  description: string
  isErpHr?: boolean
}

export const DEFAULT_ALLOWED_DASHBOARD_ROLES: string[] = [
  "SUPER_ADMIN",
  "ADMIN",
  "DEVELOPER",
  "MANAGER",
  "HR",
  "ACCOUNTING",
  "RECEPTIONIST",
]

export const DEFAULT_SIDEBAR_GROUP_ROLES: Record<string, string[]> = {
  identity: ["SUPER_ADMIN", "ADMIN", "DEVELOPER", "MANAGER"],
  directory: [
    "SUPER_ADMIN",
    "ADMIN",
    "DEVELOPER",
    "MANAGER",
    "HR",
    "ACCOUNTING",
    "RECEPTIONIST",
  ],
  operations: ["SUPER_ADMIN", "ADMIN", "DEVELOPER", "MANAGER", "ACCOUNTING"],
  hr: ["SUPER_ADMIN", "ADMIN", "MANAGER", "HR"],
  api: ["SUPER_ADMIN", "ADMIN", "DEVELOPER"],
}

export const SIDEBAR_SECTIONS: SidebarSectionMeta[] = [
  {
    key: "identity",
    title: "Identity & Access",
    description: "Client Apps, User Accounts, RBAC Roles, OAuth & OIDC",
  },
  {
    key: "directory",
    title: "Directory",
    description: "Staff Directory & Employee Profiles",
    isErpHr: true,
  },
  {
    key: "operations",
    title: "Operations & Branding",
    description: "Audit Logs, Content Management, Environment & Dev Outbox",
  },
  {
    key: "hr",
    title: "HR & Workforce",
    description: "Attendance & Policies, Leave Queue, Org & Departments",
    isErpHr: true,
  },
  {
    key: "api",
    title: "Developer & API",
    description: "API Keys, Webhooks, Swagger & OIDC Discovery",
  },
]

export interface NavSubItemConfig {
  title: string
  url: string
  badge?: number | string
  requiredPermissions?: string[]
  requiredRoles?: string[]
}

export interface NavGroupConfig<TIcon = unknown> {
  key: SidebarGroupKey
  title: string
  url: string
  icon: TIcon
  isActive?: boolean
  isErpHr?: boolean
  items: NavSubItemConfig[]
}

export interface SecondaryNavItemConfig<TIcon = unknown> {
  title: string
  url: string
  icon: TIcon
  requiredPermissions?: string[]
  requiredRoles?: string[]
}

export function hasAnyRole(userRoles: string[], requiredRoles?: string[]): boolean {
  if (!requiredRoles || requiredRoles.length === 0) {
    return true
  }
  const normalizedUser = userRoles.map((r) => r.trim().toUpperCase())
  if (normalizedUser.includes("SUPER_ADMIN")) {
    return true
  }
  const allowedSet = new Set(requiredRoles.map((r) => r.trim().toUpperCase()))
  return normalizedUser.some((r) => allowedSet.has(r))
}

export function hasAnyPermission(
  userPermissions: string[],
  requiredPermissions?: string[]
): boolean {
  if (!requiredPermissions || requiredPermissions.length === 0) {
    return true
  }
  const permSet = new Set(userPermissions)
  return requiredPermissions.some((p) => permSet.has(p))
}

export function isGroupAllowedForRoles(
  groupKey: SidebarGroupKey,
  userRoles: string[],
  sidebarGroupRoles?: Record<string, string[]>
): boolean {
  const configured = sidebarGroupRoles?.[groupKey]
  if (!configured || configured.length === 0) {
    return true
  }
  const normalizedUserRoles = userRoles.map((r) => r.trim().toUpperCase())
  if (normalizedUserRoles.includes("SUPER_ADMIN")) {
    return true
  }
  const allowedSet = new Set(configured.map((r) => r.trim().toUpperCase()))
  return normalizedUserRoles.some((r) => allowedSet.has(r))
}

export function filterNavGroups<TIcon>(
  groups: NavGroupConfig<TIcon>[],
  options: {
    userRoles: string[]
    userPermissions: string[]
    enableErpHrModules?: boolean
    sidebarGroupRoles?: Record<string, string[]>
  }
): NavGroupConfig<TIcon>[] {
  const erpHrEnabled = options.enableErpHrModules !== false

  return groups
    .filter((group) => {
      if (group.isErpHr && !erpHrEnabled) return false
      return isGroupAllowedForRoles(
        group.key,
        options.userRoles,
        options.sidebarGroupRoles
      )
    })
    .map((group) => ({
      ...group,
      items: group.items.filter(
        (item) =>
          hasAnyPermission(options.userPermissions, item.requiredPermissions) &&
          hasAnyRole(options.userRoles, item.requiredRoles)
      ),
    }))
    .filter((group) => group.items.length > 0)
}

export function filterSecondaryNavItems<TIcon>(
  items: SecondaryNavItemConfig<TIcon>[],
  userPermissions: string[],
  userRoles: string[] = []
): SecondaryNavItemConfig<TIcon>[] {
  return items.filter(
    (item) =>
      hasAnyPermission(userPermissions, item.requiredPermissions) &&
      hasAnyRole(userRoles, item.requiredRoles)
  )
}
