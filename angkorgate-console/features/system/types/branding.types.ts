export type SetupDatabaseType = "postgres" | "sqlite"

export type SetupCacheProvider = "memory" | "redis"

export interface SetupDefaults {
  serverUrl?: string
  dbType?: SetupDatabaseType
  sqlitePath?: string
  cacheProvider?: SetupCacheProvider
}

export interface SetupStatus {
  isInitialized: boolean
  requiresAdmin: boolean
  appName: string
  logoUrl?: string | null
  setupMode?: boolean
  defaults?: SetupDefaults
}

export type SetupStatusResponse = SetupStatus

export interface SetupDatabaseConfig {
  type: SetupDatabaseType
  host?: string
  port?: number
  username?: string
  password?: string
  name?: string
  ssl?: boolean
  sqlitePath?: string
}

export interface SetupCacheConfig {
  provider: SetupCacheProvider
  host?: string
  port?: number
  password?: string
  db?: number
  keyPrefix?: string
}

export interface InitialSetupInput {
  adminEmail: string
  adminPassword: string
  confirmPassword?: string
  adminName?: string
  adminPhone?: string
  appName: string
  appDescription?: string
  logoUrl?: string
  faviconUrl?: string
  organizationName?: string
  supportEmail?: string
  footerText?: string
  serverUrl?: string
  database?: SetupDatabaseConfig
  cache?: SetupCacheConfig
}

export interface SetupConnectionTestInput {
  target: "database" | "redis"
  database?: SetupDatabaseConfig
  redis?: {
    host: string
    port: number
    password?: string
    db?: number
  }
}

export interface SetupConnectionTestResult {
  ok: boolean
  target: "database" | "redis"
  message: string
  latencyMs: number
  version?: string
}

export const LOGIN_TEMPLATE_IDS = [
  "minimal",
  "split-editorial",
  "glass-aurora",
  "enterprise-bento",
  "terminal-cyber",
] as const

export type LoginTemplateId = (typeof LOGIN_TEMPLATE_IDS)[number]

export interface LoginTemplateOption {
  id: LoginTemplateId
  name: string
  description: string
  badge: string
}

export const LOGIN_TEMPLATE_OPTIONS: readonly LoginTemplateOption[] = [
  {
    id: "minimal",
    name: "Minimal Centered",
    description:
      "Clean centered card with subtle ambient glow, crisp border framing, and focused auth form.",
    badge: "Default",
  },
  {
    id: "split-editorial",
    name: "Split Showcase",
    description:
      "50/50 asymmetric split pairing an identity showcase panel with a focused sign-in form.",
    badge: "Editorial",
  },
  {
    id: "glass-aurora",
    name: "Aurora Glass",
    description:
      "Full-bleed atmospheric mesh aurora backdrop with a frosted glass floating card.",
    badge: "Glass",
  },
  {
    id: "enterprise-bento",
    name: "Enterprise Bento",
    description:
      "Structured bento grid combining sign-in with identity security tiles and org status.",
    badge: "Bento",
  },
  {
    id: "terminal-cyber",
    name: "Command Dev Gate",
    description:
      "High-contrast developer gateway with 1px architectural grid and monospace telemetry.",
    badge: "Dev",
  },
] as const

export function isLoginTemplateId(value: unknown): value is LoginTemplateId {
  return (
    typeof value === "string" &&
    (LOGIN_TEMPLATE_IDS as readonly string[]).includes(value)
  )
}

export function resolveLoginTemplateId(
  value?: unknown,
  fallback: LoginTemplateId = "minimal"
): LoginTemplateId {
  return isLoginTemplateId(value) ? value : fallback
}

export interface BrandingConfig {
  appName: string
  appDescription?: string | null
  logoUrl?: string | null
  faviconUrl?: string | null
  organizationName?: string | null
  supportEmail?: string | null
  footerText?: string | null
  loginTemplate?: LoginTemplateId | null
  allowedDashboardRoles?: string[]
  enableErpHrModules?: boolean
  sidebarGroupRoles?: Record<string, string[]>
}

export interface SetupActionResult {
  success: boolean
  message: string
  errors?: Record<string, string[] | undefined>
  user?: {
    id: string
    email: string | null
    roles: string[]
  }
}

export interface BrandingActionResult {
  success: boolean
  message: string
  errors?: Record<string, string[] | undefined>
  data?: BrandingConfig
}
