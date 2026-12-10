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

export interface BrandingConfig {
  appName: string
  appDescription?: string | null
  logoUrl?: string | null
  faviconUrl?: string | null
  organizationName?: string | null
  supportEmail?: string | null
  footerText?: string | null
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
