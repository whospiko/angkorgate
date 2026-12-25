import {
  DEFAULT_ALLOWED_DASHBOARD_ROLES,
  DEFAULT_SIDEBAR_GROUP_ROLES,
} from "@/lib/sidebar-visibility"
import {
  LOGIN_TEMPLATE_OPTIONS,
  resolveLoginTemplateId,
  type BrandingConfig,
  type LoginTemplateId,
} from "../../types/branding.types"

export type ContentSettingsSection =
  | "identity"
  | "appearance"
  | "login"
  | "access"
  | "modules"

export interface ContentSectionMeta {
  id: ContentSettingsSection
  label: string
  description: string
}

export const CONTENT_SECTION_ITEMS: readonly ContentSectionMeta[] = [
  {
    id: "identity",
    label: "Identity & Logos",
    description: "App name, org & sizing",
  },
  {
    id: "appearance",
    label: "Themes & Fonts",
    description: "Palettes & typography",
  },
  {
    id: "login",
    label: "Login Screen",
    description: "Template & customizer",
  },
  {
    id: "access",
    label: "Access & Sign-Up",
    description: "Roles & registration",
  },
  {
    id: "modules",
    label: "Modules & Sidebar",
    description: "ERP/HR & nav visibility",
  },
] as const

export function resolveContentSection(
  raw?: string | null
): ContentSettingsSection {
  switch (raw?.trim().toLowerCase()) {
    case "appearance":
      return "appearance"
    case "login":
      return "login"
    case "access":
      return "access"
    case "modules":
      return "modules"
    case "identity":
    default:
      return "identity"
  }
}

export interface ContentFormSnapshot {
  appName: string
  appDescription: string
  logoUrl: string
  logoSize: number | null
  sidebarLogoSize: number | null
  faviconUrl: string
  organizationName: string
  supportEmail: string
  footerText: string
  loginTemplate: LoginTemplateId
  allowedDashboardRoles: string[]
  allowSelfRegistration: boolean
  requireEmailVerificationOnRegister: boolean
  defaultRegisterRoles: string[]
  enableErpHrModules: boolean
  sidebarGroupRoles: Record<string, string[]>
}

function normalizeSectionRoles(
  raw?: Record<string, string[]> | null
): Record<string, string[]> {
  const source =
    raw && Object.keys(raw).length > 0 ? raw : DEFAULT_SIDEBAR_GROUP_ROLES
  const out: Record<string, string[]> = {}
  for (const key of Object.keys(source).sort()) {
    const roles = Array.from(new Set(source[key] ?? [])).sort()
    if (roles.length > 0) {
      out[key] = roles
    }
  }
  return out
}

export function extractContentSnapshot(
  source: Partial<BrandingConfig>,
  envTemplate?: string
): ContentFormSnapshot {
  return {
    appName: source.appName || "AngkorGate",
    appDescription: source.appDescription || "",
    logoUrl: source.logoUrl || "",
    logoSize: source.logoSize ?? null,
    sidebarLogoSize: source.sidebarLogoSize ?? null,
    faviconUrl: source.faviconUrl || "",
    organizationName: source.organizationName || "",
    supportEmail: source.supportEmail || "",
    footerText: source.footerText || "",
    loginTemplate: resolveLoginTemplateId(source.loginTemplate ?? envTemplate),
    allowedDashboardRoles:
      source.allowedDashboardRoles && source.allowedDashboardRoles.length > 0
        ? [...source.allowedDashboardRoles]
        : [...DEFAULT_ALLOWED_DASHBOARD_ROLES],
    allowSelfRegistration: source.allowSelfRegistration ?? true,
    requireEmailVerificationOnRegister:
      source.requireEmailVerificationOnRegister ?? true,
    defaultRegisterRoles:
      source.defaultRegisterRoles && source.defaultRegisterRoles.length > 0
        ? [...source.defaultRegisterRoles]
        : ["GUEST"],
    enableErpHrModules: source.enableErpHrModules ?? true,
    sidebarGroupRoles: normalizeSectionRoles(source.sidebarGroupRoles),
  }
}

function sameStringArray(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false
  const sortedA = [...a].sort()
  const sortedB = [...b].sort()
  return sortedA.every((val, idx) => val === sortedB[idx])
}

export function hasContentUnsavedChanges(
  current: ContentFormSnapshot,
  saved: ContentFormSnapshot
): boolean {
  return (
    current.appName !== saved.appName ||
    current.appDescription !== saved.appDescription ||
    current.logoUrl !== saved.logoUrl ||
    current.logoSize !== saved.logoSize ||
    current.sidebarLogoSize !== saved.sidebarLogoSize ||
    current.faviconUrl !== saved.faviconUrl ||
    current.organizationName !== saved.organizationName ||
    current.supportEmail !== saved.supportEmail ||
    current.footerText !== saved.footerText ||
    current.loginTemplate !== saved.loginTemplate ||
    !sameStringArray(current.allowedDashboardRoles, saved.allowedDashboardRoles) ||
    current.allowSelfRegistration !== saved.allowSelfRegistration ||
    current.requireEmailVerificationOnRegister !==
      saved.requireEmailVerificationOnRegister ||
    !sameStringArray(current.defaultRegisterRoles, saved.defaultRegisterRoles) ||
    current.enableErpHrModules !== saved.enableErpHrModules ||
    JSON.stringify(normalizeSectionRoles(current.sidebarGroupRoles)) !==
      JSON.stringify(normalizeSectionRoles(saved.sidebarGroupRoles))
  )
}

export function getContentSectionBadge(
  section: ContentSettingsSection,
  snapshot: ContentFormSnapshot
): string {
  switch (section) {
    case "identity":
      return snapshot.logoUrl ? "Logo set" : "Default"
    case "appearance":
      return "5 Themes · 6 Fonts"
    case "login": {
      const opt = LOGIN_TEMPLATE_OPTIONS.find(
        (item) => item.id === snapshot.loginTemplate
      )
      return opt?.badge ?? snapshot.loginTemplate
    }
    case "access":
      return snapshot.allowSelfRegistration
        ? `${snapshot.allowedDashboardRoles.length} roles · Open`
        : `${snapshot.allowedDashboardRoles.length} roles · Closed`
    case "modules":
      return snapshot.enableErpHrModules ? "IAM + HR" : "Pure IAM"
  }
}
