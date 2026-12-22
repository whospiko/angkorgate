import type { CreatePermissionInput, Permission, Role } from "../types/rbac.types"

export const PERMISSION_SEGMENT_RE = /^[a-z][a-z0-9_]*$/

export interface ClonedPermissionPreviewItem extends CreatePermissionInput {
  sourceCode: string
  alreadyExists: boolean
}

/**
 * Derive a lowercase permission namespace prefix from an application code.
 */
export function suggestPermissionPrefix(appCode: string): string {
  const normalized = appCode.trim().toLowerCase()
  if (!normalized) return ""
  if (normalized.includes("clinic") || normalized.includes("angkorsmile")) return "clinic"
  if (normalized.includes("short")) return "sc"
  return normalized.split("-")[0]?.replace(/[^a-z0-9_]/g, "") || ""
}

/**
 * Normalize a raw resource or action segment to lowercase `[a-z0-9_]`.
 */
export function sanitizePermissionSegment(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9_]/g, "")
}

/**
 * Extract the leading namespace prefix of a 3-segment permission code (`app:resource:action`).
 */
export function extractPermissionPrefix(code: string): string {
  const parts = code.trim().toLowerCase().split(":")
  return parts.length === 3 ? parts[0] || "" : ""
}

/**
 * Build the target permission code for a duplicated/cloned permission under an optional namespace prefix.
 */
export function buildClonedPermissionCode(
  source: Pick<Permission, "resource" | "action">,
  targetPrefix?: string
): string {
  const cleanPrefix = (targetPrefix || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g, "")
  const res = sanitizePermissionSegment(source.resource)
  const act = sanitizePermissionSegment(source.action)
  if (!res || !act) return ""
  return cleanPrefix ? `${cleanPrefix}:${res}:${act}` : `${res}:${act}`
}

/**
 * Transform selected source permissions into validated `CreatePermissionInput` payloads
 * targeting `targetAppCode` + `targetPrefix`, flagging codes that already exist.
 */
export function buildClonedPermissionInputs(
  sources: Permission[],
  options?: {
    targetAppCode?: string
    targetPrefix?: string
    existingCodes?: Iterable<string>
  }
): ClonedPermissionPreviewItem[] {
  const existingSet = new Set(
    Array.from(options?.existingCodes ?? []).map((c) => c.trim().toLowerCase())
  )
  const targetApp = options?.targetAppCode?.trim() || undefined
  const seenTargetCodes = new Set<string>()
  const items: ClonedPermissionPreviewItem[] = []

  for (const src of sources) {
    const resource = sanitizePermissionSegment(src.resource)
    const action = sanitizePermissionSegment(src.action)
    if (!PERMISSION_SEGMENT_RE.test(resource) || !PERMISSION_SEGMENT_RE.test(action)) {
      continue
    }
    const targetCode = buildClonedPermissionCode({ resource, action }, options?.targetPrefix)
    if (!targetCode || seenTargetCodes.has(targetCode)) {
      continue
    }
    seenTargetCodes.add(targetCode)
    items.push({
      sourceCode: src.code,
      code: targetCode,
      ...(targetApp ? { appCode: targetApp } : {}),
      resource,
      action,
      description: src.description?.trim() || `Allows ${action} access on ${resource}`,
      alreadyExists: existingSet.has(targetCode.toLowerCase()),
    })
  }

  return items
}

/**
 * Generate a unique UPPER_SNAKE_CASE duplicate role code within the 50-char Core schema limit.
 */
export function buildDuplicateRoleCode(
  sourceCode: string,
  existingCodes: Iterable<string> = []
): string {
  const existing = new Set(
    Array.from(existingCodes).map((c) => c.trim().toUpperCase())
  )
  const normalizedBase = sourceCode
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, "_")
    .replace(/^[^A-Z]+/, "") || "ROLE"

  const makeCandidate = (suffix: string) => {
    const maxBaseLen = Math.max(2, 50 - suffix.length)
    return `${normalizedBase.slice(0, maxBaseLen)}${suffix}`
  }

  const primary = makeCandidate("_COPY")
  if (!existing.has(primary)) return primary

  for (let i = 2; i < 100; i++) {
    const candidate = makeCandidate(`_COPY_${i}`)
    if (!existing.has(candidate)) return candidate
  }
  return makeCandidate(`_${Date.now().toString().slice(-4)}`)
}

/**
 * Generate a readable duplicated role display name within the 100-char limit.
 */
export function buildDuplicateRoleName(sourceName: string): string {
  const trimmed = sourceName.trim() || "Copied Role"
  const suffix = " (Copy)"
  if (trimmed.endsWith(suffix)) return trimmed.slice(0, 100)
  return `${trimmed.slice(0, 100 - suffix.length)}${suffix}`
}

/**
 * Resolve source permission codes onto `targetAppCode` by preferring permissions in the target app
 * that match `resource:action` before falling back to the exact permission code.
 */
export function resolveClonedPermissionsForTargetApp(
  sourcePermissionCodes: string[],
  allPermissions: Permission[],
  targetAppCode?: string
): { matchedCodes: string[]; mappedCount: number } {
  const permByCode = new Map(allPermissions.map((p) => [p.code, p]))
  const targetApp = targetAppCode?.trim() || ""
  const targetBySignature = new Map<string, Permission>()

  if (targetApp) {
    for (const perm of allPermissions) {
      if (perm.appCode === targetApp) {
        targetBySignature.set(`${perm.resource}:${perm.action}`.toLowerCase(), perm)
      }
    }
  }

  const matched = new Set<string>()
  let mappedCount = 0

  for (const rawCode of sourcePermissionCodes) {
    const sourcePerm = permByCode.get(rawCode)
    if (targetApp && sourcePerm && sourcePerm.appCode !== targetApp) {
      const targetPerm = targetBySignature.get(
        `${sourcePerm.resource}:${sourcePerm.action}`.toLowerCase()
      )
      if (targetPerm) {
        matched.add(targetPerm.code)
        mappedCount += 1
        continue
      }
    }
    if (permByCode.has(rawCode)) {
      matched.add(rawCode)
    }
  }

  return {
    matchedCodes: Array.from(matched),
    mappedCount,
  }
}

/**
 * Collect permissions belonging to either an app/global scope or a specific role.
 */
export function collectSourcePermissions(params: {
  sourceType: "scope" | "role"
  sourceScope: string
  sourceRoleId: string
  allPermissions: Permission[]
  roles: Role[]
}): Permission[] {
  const { sourceType, sourceScope, sourceRoleId, allPermissions, roles } = params
  if (sourceType === "role") {
    const role = roles.find((r) => r.id === sourceRoleId)
    if (!role || !role.permissions?.length) return []
    const codeSet = new Set(role.permissions)
    return allPermissions
      .filter((p) => codeSet.has(p.code))
      .sort((a, b) => a.code.localeCompare(b.code))
  }

  return allPermissions
    .filter((p) => {
      if (sourceScope === "all") return true
      if (sourceScope === "_global") return !p.appCode
      return p.appCode === sourceScope
    })
    .sort((a, b) => a.code.localeCompare(b.code))
}
