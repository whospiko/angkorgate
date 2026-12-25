import {
  DEFAULT_SIDEBAR_GROUP_ROLES,
  hasAnyPermission,
  isGroupAllowedForRoles,
  type SidebarGroupKey,
} from "./sidebar-visibility"

export type PortalId = "all" | "hr" | "identity" | "operations" | "developer"

export interface ConnectedAppItem {
  id: string
  appCode: string
  name: string
  description?: string | null
  launchUrl: string
}

export interface PortalDefinition {
  id: PortalId
  name: string
  shortName: string
  description: string
  homeHref: string
  groupKeys: SidebarGroupKey[]
  isErpHr?: boolean
  requiredPermissions?: string[]
  includeSecondaryHealth?: boolean
  accentClass: string
  badgeClass: string
  routePrefixes: string[]
}

export const PORTALS: PortalDefinition[] = [
  {
    id: "all",
    name: "Admin Center",
    shortName: "Admin Center",
    description: "Unified overview across all AngkorGate portals, metrics, and health.",
    homeHref: "/dashboard",
    groupKeys: ["overview", "identity", "directory", "operations", "hr", "api"],
    includeSecondaryHealth: true,
    accentClass: "text-primary bg-primary/10 border-primary/20",
    badgeClass: "bg-primary/10 text-primary border-primary/20",
    routePrefixes: ["/dashboard"],
  },
  {
    id: "hr",
    name: "HR & Workforce Portal",
    shortName: "HR Portal",
    description: "Staff directory, team roster, org chart, attendance policies, and leave queue.",
    homeHref: "/employees",
    groupKeys: ["directory", "hr"],
    isErpHr: true,
    requiredPermissions: ["employee:read"],
    includeSecondaryHealth: false,
    accentClass: "text-emerald-600 bg-emerald-500/10 border-emerald-500/20",
    badgeClass: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20",
    routePrefixes: ["/employees", "/attendance"],
  },
  {
    id: "identity",
    name: "Identity & Access Portal",
    shortName: "Identity Portal",
    description: "Users, RBAC roles & permissions, OIDC client apps, and social OAuth providers.",
    homeHref: "/users",
    groupKeys: ["identity"],
    requiredPermissions: ["app:read", "user:read", "role:read", "permission:read", "oauth:read"],
    includeSecondaryHealth: false,
    accentClass: "text-blue-600 bg-blue-500/10 border-blue-500/20",
    badgeClass: "bg-blue-500/10 text-blue-600 border-blue-500/20",
    routePrefixes: ["/users", "/developer-requests", "/rbac", "/apps", "/tenants", "/oauth-providers", "/oidc"],
  },
  {
    id: "operations",
    name: "Operations & Governance Portal",
    shortName: "Operations",
    description: "Audit logs, white-label branding, environment settings, and system health.",
    homeHref: "/audit",
    groupKeys: ["operations"],
    requiredPermissions: ["audit:read", "app:write", "app:read"],
    includeSecondaryHealth: true,
    accentClass: "text-amber-600 bg-amber-500/10 border-amber-500/20",
    badgeClass: "bg-amber-500/10 text-amber-600 border-amber-500/20",
    routePrefixes: ["/audit", "/settings", "/system"],
  },
  {
    id: "developer",
    name: "Developer & API Portal",
    shortName: "Developer Portal",
    description: "API keys, HMAC webhooks, Swagger explorer, and OIDC discovery.",
    homeHref: "/api-keys",
    groupKeys: ["api"],
    requiredPermissions: ["apikey:read", "app:read", "oauth:read"],
    includeSecondaryHealth: false,
    accentClass: "text-violet-600 bg-violet-500/10 border-violet-500/20",
    badgeClass: "bg-violet-500/10 text-violet-600 border-violet-500/20",
    routePrefixes: ["/api-keys", "/webhooks", "/api-explorer"],
  },
]

export function getPortalById(id: PortalId): PortalDefinition {
  return PORTALS.find((p) => p.id === id) ?? PORTALS[0]
}

export function inferPortalFromPath(pathname: string): PortalId | null {
  for (const portal of PORTALS) {
    if (portal.id === "all") continue
    if (portal.routePrefixes.some((prefix) => pathname.startsWith(prefix))) {
      return portal.id
    }
  }
  return null
}

export function getVisiblePortals(options: {
  userRoles: string[]
  userPermissions: string[]
  enableErpHrModules?: boolean
  sidebarGroupRoles?: Record<string, string[]>
}): PortalDefinition[] {
  const erpHrEnabled = options.enableErpHrModules !== false
  const effectiveRoles =
    options.sidebarGroupRoles && Object.keys(options.sidebarGroupRoles).length > 0
      ? options.sidebarGroupRoles
      : DEFAULT_SIDEBAR_GROUP_ROLES

  return PORTALS.filter((portal) => {
    if (portal.id === "all") return true
    if (portal.isErpHr && !erpHrEnabled) return false

    const roleAllowed = portal.groupKeys.some((key) =>
      isGroupAllowedForRoles(key, options.userRoles, effectiveRoles)
    )
    if (!roleAllowed) return false

    return hasAnyPermission(options.userPermissions, portal.requiredPermissions)
  })
}
