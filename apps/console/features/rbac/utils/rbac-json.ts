import {
  CreatePermissionSchema,
  type CreatePermissionInput,
  type Permission,
  type Role,
} from "../types/rbac.types"
import { z } from "zod"

export interface RbacJsonRoleItem {
  code: string
  name: string
  appCode?: string | null
  description?: string | null
  permissions?: string[]
}

export interface RbacJsonExportBundle {
  version: "1"
  exportedAt: string
  appCode: string | null
  permissions: Array<{
    code: string
    appCode: string | null
    resource: string
    action: string
    description: string | null
  }>
  roles: Array<RbacJsonRoleItem & { isSystem?: boolean }>
}

export interface RbacJsonImportPayload {
  permissions: CreatePermissionInput[]
  roles: RbacJsonRoleItem[]
  updateExistingRoles?: boolean
}

export const ImportRoleJsonSchema = z.object({
  code: z
    .string()
    .min(2)
    .max(50)
    .regex(/^[A-Z][A-Z0-9_]{1,49}$/, "Role code must be UPPER_SNAKE_CASE"),
  name: z.string().min(2).max(100),
  appCode: z
    .string()
    .regex(/^[a-z][a-z0-9-]{1,49}$/, "appCode must be lowercase kebab-case")
    .nullable()
    .optional(),
  description: z.string().max(255).nullable().optional(),
  permissions: z.array(z.string()).optional(),
})

export function parsePermissionCodeSegments(code: string): {
  resource: string
  action: string
} | null {
  const parts = code.trim().toLowerCase().split(":")
  if (parts.length === 2 && parts[0] && parts[1]) {
    return { resource: parts[0], action: parts[1] }
  }
  if (parts.length === 3 && parts[1] && parts[2]) {
    return { resource: parts[1], action: parts[2] }
  }
  return null
}

export function buildRbacExportBundle(params: {
  roles: Role[]
  permissions: Permission[]
  selectedApp?: string
  includeRoles?: boolean
  includeSystemRoles?: boolean
}): RbacJsonExportBundle {
  const {
    roles,
    permissions,
    selectedApp = "all",
    includeRoles = true,
    includeSystemRoles = false,
  } = params

  const filteredPermissions = permissions
    .filter((p) => {
      if (selectedApp === "all") return true
      if (selectedApp === "_global") return !p.appCode
      return p.appCode === selectedApp
    })
    .sort((a, b) => a.code.localeCompare(b.code))

  const filteredRoles = includeRoles
    ? roles
        .filter((r) => {
          if (!includeSystemRoles && r.isSystem) return false
          if (selectedApp === "all") return true
          if (selectedApp === "_global") return !r.appCode
          return r.appCode === selectedApp
        })
        .sort((a, b) => a.code.localeCompare(b.code))
    : []

  const appCodeHeader =
    selectedApp === "all"
      ? null
      : selectedApp === "_global"
        ? null
        : selectedApp

  return {
    version: "1",
    exportedAt: new Date().toISOString(),
    appCode: appCodeHeader,
    permissions: filteredPermissions.map((p) => ({
      code: p.code,
      appCode: p.appCode ?? null,
      resource: p.resource,
      action: p.action,
      description: p.description ?? null,
    })),
    roles: filteredRoles.map((r) => ({
      code: r.code,
      name: r.name,
      appCode: r.appCode ?? null,
      description: r.description ?? null,
      permissions: [...(r.permissions ?? [])].sort(),
    })),
  }
}

export function parseRbacImportJson(
  rawJson: string,
  options?: {
    targetAppCode?: string
    scopeMode?: "preserve" | "fill_missing" | "force_override"
  }
):
  | { ok: true; payload: RbacJsonImportPayload; warnings: string[] }
  | { ok: false; errors: string[] } {
  const targetApp = options?.targetAppCode?.trim() || undefined
  const scopeMode = options?.scopeMode ?? "preserve"

  let parsedUnknown: unknown
  try {
    parsedUnknown = JSON.parse(rawJson)
  } catch (err) {
    return {
      ok: false,
      errors: [
        `Invalid JSON syntax: ${err instanceof Error ? err.message : "Failed to parse"}`,
      ],
    }
  }

  let rawPermissions: unknown[] = []
  let rawRoles: unknown[] = []
  let topLevelAppCode: string | undefined

  if (Array.isArray(parsedUnknown)) {
    rawPermissions = parsedUnknown
  } else if (parsedUnknown && typeof parsedUnknown === "object") {
    const obj = parsedUnknown as Record<string, unknown>
    if (typeof obj.appCode === "string" && obj.appCode.trim()) {
      topLevelAppCode = obj.appCode.trim()
    }
    if (Array.isArray(obj.permissions)) rawPermissions = obj.permissions
    if (Array.isArray(obj.roles)) rawRoles = obj.roles
    if (!Array.isArray(obj.permissions) && !Array.isArray(obj.roles)) {
      return {
        ok: false,
        errors: [
          'JSON object must contain "permissions" and/or "roles" arrays (or pass an array directly).',
        ],
      }
    }
  } else {
    return {
      ok: false,
      errors: ["Root JSON value must be an object or array."],
    }
  }

  const errors: string[] = []
  const warnings: string[] = []
  const permissions: CreatePermissionInput[] = []
  const seenPermCodes = new Set<string>()

  const resolveItemAppCode = (itemAppCode: unknown): string | undefined => {
    if (scopeMode === "force_override") return targetApp
    if (typeof itemAppCode === "string" && itemAppCode.trim()) {
      return itemAppCode.trim()
    }
    if (itemAppCode === null) {
      return scopeMode === "fill_missing" ? targetApp : undefined
    }
    if (scopeMode === "fill_missing") {
      return targetApp ?? topLevelAppCode
    }
    return topLevelAppCode
  }

  rawPermissions.forEach((rawItem, idx) => {
    let candidateObj: Record<string, unknown>
    if (typeof rawItem === "string") {
      const code = rawItem.trim().toLowerCase()
      const segs = parsePermissionCodeSegments(code)
      if (!segs) {
        errors.push(`permissions[${idx}] ("${rawItem}"): must be resource:action or app:resource:action`)
        return
      }
      candidateObj = {
        code,
        resource: segs.resource,
        action: segs.action,
      }
    } else if (rawItem && typeof rawItem === "object") {
      candidateObj = { ...(rawItem as Record<string, unknown>) }
      if (typeof candidateObj.code === "string") {
        candidateObj.code = candidateObj.code.trim().toLowerCase()
      }
      if ((!candidateObj.resource || !candidateObj.action) && typeof candidateObj.code === "string") {
        const segs = parsePermissionCodeSegments(candidateObj.code)
        if (segs) {
          if (!candidateObj.resource) candidateObj.resource = segs.resource
          if (!candidateObj.action) candidateObj.action = segs.action
        }
      }
    } else {
      errors.push(`permissions[${idx}]: expected object or string permission code`)
      return
    }

    const appCode = resolveItemAppCode(candidateObj.appCode)
    const validated = CreatePermissionSchema.safeParse({
      code: candidateObj.code,
      appCode,
      resource: candidateObj.resource,
      action: candidateObj.action,
      description:
        typeof candidateObj.description === "string" && candidateObj.description.trim()
          ? candidateObj.description.trim()
          : undefined,
    })

    if (!validated.success) {
      const msg = validated.error.issues.map((i) => i.message).join("; ")
      errors.push(`permissions[${idx}] (${String(candidateObj.code ?? "?")}): ${msg}`)
      return
    }

    if (seenPermCodes.has(validated.data.code)) {
      warnings.push(`Duplicate permission skipped in JSON: ${validated.data.code}`)
      return
    }
    seenPermCodes.add(validated.data.code)
    permissions.push(validated.data)
  })

  const roles: RbacJsonRoleItem[] = []
  const seenRoleCodes = new Set<string>()
  rawRoles.forEach((rawRole, idx) => {
    if (!rawRole || typeof rawRole !== "object") {
      errors.push(`roles[${idx}]: expected object`)
      return
    }
    const roleObj = { ...(rawRole as Record<string, unknown>) }
    const normalizedCode =
      typeof roleObj.code === "string" ? roleObj.code.trim().toUpperCase() : ""
    const appCode = resolveItemAppCode(roleObj.appCode) ?? null

    const validated = ImportRoleJsonSchema.safeParse({
      code: normalizedCode,
      name: typeof roleObj.name === "string" ? roleObj.name.trim() : "",
      appCode,
      description:
        typeof roleObj.description === "string"
          ? roleObj.description.trim() || null
          : null,
      permissions: Array.isArray(roleObj.permissions)
        ? roleObj.permissions.filter((p): p is string => typeof p === "string")
        : undefined,
    })

    if (!validated.success) {
      const msg = validated.error.issues.map((i) => i.message).join("; ")
      errors.push(`roles[${idx}] (${normalizedCode || "?"}): ${msg}`)
      return
    }

    if (seenRoleCodes.has(validated.data.code)) {
      warnings.push(`Duplicate role skipped in JSON: ${validated.data.code}`)
      return
    }
    seenRoleCodes.add(validated.data.code)
    roles.push(validated.data)
  })

  if (errors.length > 0) {
    return { ok: false, errors }
  }

  if (permissions.length === 0 && roles.length === 0) {
    return {
      ok: false,
      errors: ["JSON contains no permissions or roles to import."],
    }
  }

  return {
    ok: true,
    payload: { permissions, roles, updateExistingRoles: true },
    warnings,
  }
}

export function buildSampleRbacJson(appCode?: string): string {
  const scopedApp = appCode || "clinic-app"
  const prefix = scopedApp.includes("clinic")
    ? "clinic"
    : scopedApp.includes("short")
      ? "sc"
      : scopedApp.split("-")[0] || "app"

  const sample: RbacJsonExportBundle = {
    version: "1",
    exportedAt: new Date().toISOString(),
    appCode: scopedApp,
    permissions: [
      {
        code: `${prefix}:patients:read`,
        appCode: scopedApp,
        resource: "patients",
        action: "read",
        description: "View patients and profiles",
      },
      {
        code: `${prefix}:patients:write`,
        appCode: scopedApp,
        resource: "patients",
        action: "write",
        description: "Create or update patients",
      },
    ],
    roles: [
      {
        code: "CLINIC_MANAGER",
        name: "Clinic Manager",
        appCode: scopedApp,
        description: "Manages clinic operations",
        permissions: [`${prefix}:patients:read`, `${prefix}:patients:write`],
      },
    ],
  }

  return JSON.stringify(sample, null, 2)
}
