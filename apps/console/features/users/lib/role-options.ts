import type { Role } from "@/features/rbac/types/rbac.types"

export interface UserRoleOption {
  code: string
  name: string
  appCode?: string | null
  label: string
}

const FALLBACK_ROLE_OPTIONS: ReadonlyArray<{
  code: string
  name: string
}> = [
  { code: "CUSTOMER", name: "Customer" },
  { code: "DEVELOPER", name: "Developer" },
  { code: "MANAGER", name: "Manager" },
  { code: "HR", name: "Human Resources" },
  { code: "ACCOUNTING", name: "Accounting" },
  { code: "RECEPTIONIST", name: "Receptionist" },
  { code: "ADMIN", name: "Administrator" },
  { code: "SUPER_ADMIN", name: "Super Administrator" },
]

export function resolveUserRoleOptions(
  availableRoles?: Role[],
  selectedAppCodes?: string[]
): UserRoleOption[] {
  const source =
    availableRoles && availableRoles.length > 0
      ? availableRoles.map((r) => ({
          code: r.code,
          name: r.name,
          appCode: r.appCode ?? null,
        }))
      : FALLBACK_ROLE_OPTIONS.map((r) => ({
          code: r.code,
          name: r.name,
          appCode: null as string | null,
        }))

  const filtered =
    selectedAppCodes && selectedAppCodes.length > 0
      ? source.filter((r) => !r.appCode || selectedAppCodes.includes(r.appCode))
      : source

  const list = filtered.length > 0 ? filtered : source

  return list.map((r) => ({
    code: r.code,
    name: r.name,
    appCode: r.appCode,
    label: r.appCode
      ? `${r.code} — ${r.name} [${r.appCode}]`
      : `${r.code} — ${r.name}`,
  }))
}

export function pickDefaultUserRole(
  options: UserRoleOption[],
  preferredCode = "CUSTOMER"
): string {
  return (
    options.find((o) => o.code === preferredCode)?.code ??
    options[0]?.code ??
    preferredCode
  )
}
