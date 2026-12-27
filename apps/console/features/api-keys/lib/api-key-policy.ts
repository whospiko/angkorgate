import type {
  ResourceEndpointMeta,
  ResourceHttpMethod,
  ResourceSchemaMeta,
} from "../types/api-keys.types"

export const FALLBACK_RESOURCE_SCHEMAS: ResourceSchemaMeta[] = [
  {
    resource: "users",
    title: "Users & Accounts",
    description: "User directory, verification flags, roles, app access, and session management",
    basePath: "/users",
    supportedMethods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    fields: [
      { name: "id", label: "UUID", type: "uuid", isPii: false, isDefault: true },
      { name: "email", label: "Email Address", type: "string", isPii: true, isDefault: true },
      { name: "phone", label: "Phone Number", type: "string", isPii: true, isDefault: false },
      { name: "fullName", label: "Full Name", type: "string", isPii: false, isDefault: true },
      { name: "roles", label: "Assigned Roles", type: "array", isPii: false, isDefault: true },
      { name: "isActive", label: "Active Status", type: "boolean", isPii: false, isDefault: true },
      { name: "isEmailVerified", label: "Email Verified", type: "boolean", isPii: false, isDefault: false },
      { name: "isPhoneVerified", label: "Phone Verified", type: "boolean", isPii: false, isDefault: false },
      { name: "lastLoginAt", label: "Last Login At", type: "timestamp", isPii: false, isDefault: false },
      { name: "mustChangePassword", label: "Must Change Password", type: "boolean", isPii: false, isDefault: false },
      { name: "failedAttempts", label: "Failed Attempts", type: "number", isPii: false, isDefault: false },
      { name: "lockedUntil", label: "Locked Until", type: "timestamp", isPii: false, isDefault: false },
      { name: "oauthProviders", label: "OAuth Providers", type: "array", isPii: false, isDefault: false },
      { name: "createdAt", label: "Created At", type: "timestamp", isPii: false, isDefault: false },
      { name: "updatedAt", label: "Updated At", type: "timestamp", isPii: false, isDefault: false },
    ],
    endpoints: [
      { method: "GET", path: "/users", summary: "List users with filters, pagination & ?fields= projection", group: "User Directory" },
      { method: "GET", path: "/users/:id", summary: "Get user details by UUID (?fields=)", group: "User Directory" },
      { method: "POST", path: "/users", summary: "Create a new user account", group: "User Directory" },
      { method: "POST", path: "/users/invite", summary: "Invite user by email with onboarding link", group: "User Directory" },
      { method: "PATCH", path: "/users/:id", summary: "Update user profile & flags", group: "User Directory" },
      { method: "PATCH", path: "/users/:id/unlock", summary: "Unlock locked user account", group: "User Directory" },
      { method: "POST", path: "/users/:id/reset-password", summary: "Administratively reset user password", group: "User Directory" },
      { method: "PATCH", path: "/users/:id/activate", summary: "Activate user account", group: "User Directory" },
      { method: "PATCH", path: "/users/:id/deactivate", summary: "Deactivate user account", group: "User Directory" },
      { method: "DELETE", path: "/users/:id", summary: "Delete user account", group: "User Directory" },

      { method: "GET", path: "/users/:id/roles", summary: "Get assigned role codes for user", group: "Roles, Apps & Sessions" },
      { method: "GET", path: "/users/:id/apps", summary: "List applications assigned to user", group: "Roles, Apps & Sessions" },
      { method: "PUT", path: "/users/:id/apps", summary: "Replace applications assigned to user", group: "Roles, Apps & Sessions" },
      { method: "GET", path: "/users/:id/sessions", summary: "List active sessions for user", group: "Roles, Apps & Sessions" },
      { method: "POST", path: "/users/:id/sessions/revoke-others", summary: "Revoke all other active sessions", group: "Roles, Apps & Sessions" },
      { method: "POST", path: "/users/:id/sessions/revoke-all", summary: "Revoke all active sessions for user", group: "Roles, Apps & Sessions" },
      { method: "DELETE", path: "/users/:id/sessions/:sessionId", summary: "Revoke a specific user session", group: "Roles, Apps & Sessions" },
    ],
  },
  {
    resource: "roles",
    title: "Roles & Role Assignments",
    description:
      "Role definitions, role-permission mappings, and user role assignments across platform and app scopes",
    basePath: "/rbac/roles",
    supportedMethods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    fields: [
      { name: "id", label: "UUID", type: "uuid", isPii: false, isDefault: true },
      { name: "code", label: "Role Code", type: "string", isPii: false, isDefault: true },
      { name: "name", label: "Display Name", type: "string", isPii: false, isDefault: true },
      { name: "appCode", label: "App Client Code", type: "string", isPii: false, isDefault: true },
      { name: "tenantId", label: "Workspace Tenant UUID", type: "uuid", isPii: false, isDefault: false },
      { name: "description", label: "Description", type: "string", isPii: false, isDefault: true },
      { name: "isSystem", label: "System Role Flag", type: "boolean", isPii: false, isDefault: true },
      { name: "rolePermissions", label: "Granted Permissions", type: "array", isPii: false, isDefault: false },
      { name: "createdAt", label: "Created At", type: "timestamp", isPii: false, isDefault: false },
    ],
    endpoints: [
      { method: "GET", path: "/rbac/roles", summary: "List roles (optionally filtered by appCode & ?fields=)", group: "Role Directory" },
      { method: "GET", path: "/rbac/roles/:id", summary: "Get role details by UUID (?fields=)", group: "Role Directory" },
      { method: "POST", path: "/rbac/roles", summary: "Create a new role", group: "Role Directory" },
      { method: "PATCH", path: "/rbac/roles/:id", summary: "Update role metadata", group: "Role Directory" },
      { method: "DELETE", path: "/rbac/roles/:id", summary: "Delete custom role", group: "Role Directory" },

      { method: "GET", path: "/rbac/roles/:id/permissions", summary: "List permission codes granted to role", group: "Role Permissions & Assignments" },
      { method: "PUT", path: "/rbac/roles/:id/permissions", summary: "Replace permissions assigned to role", group: "Role Permissions & Assignments" },
      { method: "POST", path: "/rbac/roles/assign", summary: "Assign a role to a user", group: "Role Permissions & Assignments" },
      { method: "POST", path: "/rbac/roles/unassign", summary: "Revoke a role from a user", group: "Role Permissions & Assignments" },
      { method: "PUT", path: "/rbac/roles/assign-bulk", summary: "Replace all roles assigned to a user", group: "Role Permissions & Assignments" },
    ],
  },
  {
    resource: "permissions",
    title: "Permissions & User Overrides",
    description:
      "Granular permission registry, RBAC bundle export/import, and per-user permission overrides",
    basePath: "/rbac/permissions",
    supportedMethods: ["GET", "POST", "DELETE"],
    fields: [
      { name: "id", label: "UUID", type: "uuid", isPii: false, isDefault: true },
      { name: "code", label: "Permission Code", type: "string", isPii: false, isDefault: true },
      { name: "appCode", label: "App Client Code", type: "string", isPii: false, isDefault: true },
      { name: "tenantId", label: "Workspace Tenant UUID", type: "uuid", isPii: false, isDefault: false },
      { name: "resource", label: "Resource Name", type: "string", isPii: false, isDefault: true },
      { name: "action", label: "Action Verb", type: "string", isPii: false, isDefault: true },
      { name: "description", label: "Description", type: "string", isPii: false, isDefault: true },
    ],
    endpoints: [
      { method: "GET", path: "/rbac/permissions", summary: "List permissions (optionally filtered by appCode & ?fields=)", group: "Permission Registry" },
      { method: "GET", path: "/rbac/permissions/:code", summary: "Get single permission by code (?fields=)", group: "Permission Registry" },
      { method: "POST", path: "/rbac/permissions", summary: "Create a new permission", group: "Permission Registry" },
      { method: "POST", path: "/rbac/permissions/bulk", summary: "Bulk create permissions idempotently", group: "Permission Registry" },
      { method: "DELETE", path: "/rbac/permissions/:code", summary: "Delete a permission by code", group: "Permission Registry" },

      { method: "GET", path: "/rbac/export", summary: "Export RBAC roles & permissions bundle as JSON", group: "Bundles & User Overrides" },
      { method: "POST", path: "/rbac/import", summary: "Import RBAC permissions and roles from JSON bundle", group: "Bundles & User Overrides" },
      { method: "GET", path: "/rbac/overrides/:userId", summary: "List user-specific permission overrides", group: "Bundles & User Overrides" },
      { method: "POST", path: "/rbac/overrides", summary: "Set user permission override (GRANT or REVOKE)", group: "Bundles & User Overrides" },
      { method: "DELETE", path: "/rbac/overrides", summary: "Clear a user permission override", group: "Bundles & User Overrides" },
    ],
  },
]

export const DEFAULT_RESOURCE_PROJECTIONS: Record<string, string[]> = {
  users: ["id", "email", "fullName", "roles", "isActive"],
  roles: ["id", "code", "name", "appCode", "description", "isSystem"],
  permissions: ["id", "code", "appCode", "resource", "action", "description"],
}

/**
 * Derive RBAC permission codes granted to an API key from its enabled resources & HTTP methods.
 */
export function buildApiKeyPermissions(
  allowedResources: string[],
  allowedMethods: Record<string, string[]>
): string[] {
  const permissions: string[] = []
  const enabled = new Set(allowedResources)

  if (enabled.has("users")) {
    const userMethods = allowedMethods.users || []
    if (userMethods.includes("GET")) permissions.push("user:read")
    if (userMethods.some((m) => ["POST", "PATCH", "PUT"].includes(m))) {
      permissions.push("user:write")
    }
    if (userMethods.includes("DELETE")) {
      permissions.push("user:delete")
    }
  }

  if (enabled.has("roles")) {
    const roleMethods = allowedMethods.roles || []
    if (roleMethods.includes("GET")) permissions.push("role:read")
    if (roleMethods.some((m) => ["POST", "PATCH", "PUT", "DELETE"].includes(m))) {
      permissions.push("role:write")
    }
  }

  if (enabled.has("permissions")) {
    const permMethods = allowedMethods.permissions || []
    if (permMethods.includes("GET")) permissions.push("permission:read")
    if (permMethods.some((m) => ["POST", "PATCH", "PUT", "DELETE"].includes(m))) {
      permissions.push("permission:write")
    }
  }

  return permissions
}

/**
 * Pick a representative endpoint path for Quick Integration code snippets.
 */
export function getSnippetResourcePath(
  allowedResources: string[],
  resources: ResourceSchemaMeta[]
): string {
  const primary = allowedResources[0] || "users"
  return resources.find((r) => r.resource === primary)?.basePath || `/${primary}`
}

/**
 * Resolve endpoint catalog entries for a resource, falling back to local schema metadata
 * when an older backend response omits `endpoints`.
 */
export function resolveResourceEndpoints(
  resource: ResourceSchemaMeta
): ResourceEndpointMeta[] {
  if (resource.endpoints && resource.endpoints.length > 0) {
    return resource.endpoints
  }
  return (
    FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === resource.resource)
      ?.endpoints ?? []
  )
}

/**
 * Filter resource endpoints by HTTP method and free-text query across path, summary, and group.
 */
export function filterResourceEndpoints(
  endpoints: ResourceEndpointMeta[],
  methodFilter: ResourceHttpMethod | "ALL",
  searchQuery: string
): ResourceEndpointMeta[] {
  const normalizedQuery = searchQuery.trim().toLowerCase()
  return endpoints.filter((ep) => {
    if (methodFilter !== "ALL" && ep.method !== methodFilter) {
      return false
    }
    if (!normalizedQuery) return true
    return (
      ep.path.toLowerCase().includes(normalizedQuery) ||
      ep.summary.toLowerCase().includes(normalizedQuery) ||
      ep.group.toLowerCase().includes(normalizedQuery)
    )
  })
}

export function toEndpointSignature(ep: Pick<ResourceEndpointMeta, "method" | "path">): string {
  return `${ep.method} ${ep.path}`
}

export function groupResourceEndpoints(
  endpoints: ResourceEndpointMeta[]
): Array<[string, ResourceEndpointMeta[]]> {
  const groups = new Map<string, ResourceEndpointMeta[]>()
  for (const ep of endpoints) {
    const existing = groups.get(ep.group)
    if (existing) {
      existing.push(ep)
    } else {
      groups.set(ep.group, [ep])
    }
  }
  return Array.from(groups.entries())
}

export function deriveAllowedMethodsFromEndpoints(
  selectedSignatures: string[],
  fallbackMethods: string[] = ["GET"]
): ResourceHttpMethod[] {
  const order: ResourceHttpMethod[] = ["GET", "POST", "PATCH", "PUT", "DELETE"]
  const found = new Set<ResourceHttpMethod>()
  for (const sig of selectedSignatures) {
    const method = sig.trim().split(/\s+/)[0]?.toUpperCase() as ResourceHttpMethod | undefined
    if (method && order.includes(method)) {
      found.add(method)
    }
  }
  if (found.size === 0) {
    return fallbackMethods
      .map((m) => m.toUpperCase() as ResourceHttpMethod)
      .filter((m) => order.includes(m))
  }
  return order.filter((m) => found.has(m))
}

export function toggleSingleEndpoint(
  currentSignatures: string[],
  signature: string
): string[] {
  return currentSignatures.includes(signature)
    ? currentSignatures.filter((item) => item !== signature)
    : [...currentSignatures, signature]
}

export function toggleEndpointGroup(
  currentSignatures: string[],
  groupEndpoints: ResourceEndpointMeta[],
  selectAll: boolean
): string[] {
  const groupSet = new Set(groupEndpoints.map(toEndpointSignature))
  const withoutGroup = currentSignatures.filter((sig) => !groupSet.has(sig))
  if (!selectAll) {
    return withoutGroup
  }
  return [...withoutGroup, ...groupEndpoints.map(toEndpointSignature)]
}

export function buildEffectiveAllowedMethods(
  allowedResources: string[],
  allowedMethods: Record<string, string[]>,
  allowedEndpoints: Record<string, string[]>
): Record<string, string[]> {
  const effective: Record<string, string[]> = {}
  for (const res of allowedResources) {
    const endpoints = allowedEndpoints[res]
    if (endpoints && endpoints.length > 0) {
      effective[res] = deriveAllowedMethodsFromEndpoints(endpoints, allowedMethods[res])
    } else {
      effective[res] = allowedMethods[res]?.length ? allowedMethods[res] : ["GET"]
    }
  }
  return effective
}
