import type { ResourceSchemaMeta } from "../types/api-keys.types"

export const FALLBACK_RESOURCE_SCHEMAS: ResourceSchemaMeta[] = [
  {
    resource: "employees",
    title: "Employees & Organization",
    description: "Staff directory, departments, job titles, positions, schedules, attendance, leaves, and documents",
    basePath: "/employees",
    supportedMethods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    fields: [
      { name: "id", label: "UUID", type: "uuid", isPii: false, isDefault: true },
      { name: "userId", label: "Linked User UUID", type: "uuid", isPii: false, isDefault: true },
      { name: "appCode", label: "App Client Code", type: "string", isPii: false, isDefault: true },
      { name: "employeeCode", label: "Employee Code", type: "string", isPii: false, isDefault: true },
      { name: "fullName", label: "Full Name", type: "string", isPii: false, isDefault: true },
      { name: "gender", label: "Gender", type: "string", isPii: false, isDefault: true },
      { name: "employmentStatus", label: "Employment Status", type: "string", isPii: false, isDefault: true },
      { name: "employmentType", label: "Employment Type", type: "string", isPii: false, isDefault: true },
      { name: "managerId", label: "Manager Employee UUID", type: "uuid", isPii: false, isDefault: false },
      { name: "dateOfBirth", label: "Date of Birth", type: "date", isPii: true, isDefault: false },
      { name: "hireDate", label: "Hire Date", type: "date", isPii: false, isDefault: false },
      { name: "terminationDate", label: "Termination Date", type: "date", isPii: false, isDefault: false },
      { name: "phone", label: "Phone", type: "string", isPii: true, isDefault: false },
      { name: "nationalId", label: "National ID", type: "string", isPii: true, isDefault: false },
      { name: "address", label: "Address", type: "string", isPii: true, isDefault: false },
      { name: "avatarUrl", label: "Avatar URL", type: "url", isPii: false, isDefault: false },
      { name: "annualLeaveQuota", label: "Annual Leave Quota", type: "number", isPii: false, isDefault: false },
      { name: "sickLeaveQuota", label: "Sick Leave Quota", type: "number", isPii: false, isDefault: false },
      { name: "usedAnnualDays", label: "Used Annual Days", type: "number", isPii: false, isDefault: false },
      { name: "usedSickDays", label: "Used Sick Days", type: "number", isPii: false, isDefault: false },
      { name: "positions", label: "Assigned Positions", type: "array", isPii: false, isDefault: false },
      { name: "schedules", label: "Work Schedules", type: "array", isPii: false, isDefault: false },
      { name: "createdAt", label: "Created At", type: "timestamp", isPii: false, isDefault: false },
      { name: "updatedAt", label: "Updated At", type: "timestamp", isPii: false, isDefault: false },
    ],
  },
  {
    resource: "users",
    title: "Users & Accounts",
    description: "User directory, verification flags, roles, and session management",
    basePath: "/users",
    supportedMethods: ["GET", "POST", "PATCH", "DELETE"],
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
  },
]

export const DEFAULT_RESOURCE_PROJECTIONS: Record<string, string[]> = {
  employees: [
    "id",
    "userId",
    "appCode",
    "employeeCode",
    "fullName",
    "gender",
    "employmentStatus",
    "employmentType",
  ],
  users: ["id", "email", "fullName", "roles", "isActive"],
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

  if (enabled.has("employees")) {
    const empMethods = allowedMethods.employees || []
    if (empMethods.includes("GET")) permissions.push("employee:read")
    if (empMethods.some((m) => ["POST", "PATCH", "PUT", "DELETE"].includes(m))) {
      permissions.push("employee:write")
    }
  }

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

  return permissions
}

/**
 * Pick a representative endpoint path for Quick Integration code snippets.
 */
export function getSnippetResourcePath(
  allowedResources: string[],
  resources: ResourceSchemaMeta[]
): string {
  const primary = allowedResources[0] || "employees"
  return resources.find((r) => r.resource === primary)?.basePath || `/${primary}`
}
