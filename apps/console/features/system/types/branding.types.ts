import type { ColorModeId, UiThemeId } from "@/lib/ui-themes"
import type { UiFontId, UiMonoFontId } from "@/lib/ui-fonts"

export interface AppearanceSettings {
  uiTheme: UiThemeId
  uiFont: UiFontId
  uiMonoFont: UiMonoFontId
  colorMode: ColorModeId
}

export type SetupDatabaseType = "postgres" | "sqlite"

export type SetupCacheProvider = "memory" | "redis"

export type KubernetesSecretSource = "k8s_api" | "mounted_dir" | "pod_env"

export interface KubernetesEnvironmentHint {
  inCluster: boolean
  detectedNamespace: string | null
  apiServerUrl: string | null
  defaultMountExists: boolean
  defaultMountPath: string
  presentEnvKeys: string[]
}

export interface KubernetesSecretConfigInput {
  enabled: boolean
  source: KubernetesSecretSource
  secretName?: string
  namespace?: string
  mountPath?: string
  apiServerUrl?: string
  bearerToken?: string
  keepExistingBearerToken?: boolean
  insecureSkipTlsVerify?: boolean
  keyMap?: Record<string, string>
}

export interface KubernetesSecretLinkView {
  enabled: boolean
  source: KubernetesSecretSource
  secretName: string
  namespace: string
  mountPath: string
  apiServerUrl: string
  hasBearerToken: boolean
  insecureSkipTlsVerify: boolean
  keyMap: Record<string, string>
  lastSyncedAt: string | null
  linkedKeys: string[]
}

export interface KubernetesSecretSafePreview {
  ok: true
  source: KubernetesSecretSource
  secretName: string
  namespace?: string
  mountPath?: string
  apiServerUrl?: string
  discoveredKeys: string[]
  mappedTargets: string[]
  safeSuggestedConfig: {
    serverUrl?: string
    database: {
      type?: "postgres" | "sqlite"
      host?: string
      port?: number
      username?: string
      name?: string
      ssl?: boolean
      sqlitePath?: string
      hasPassword: boolean
      hasDatabaseUrl: boolean
    }
    cache: {
      provider?: "memory" | "redis"
      host?: string
      port?: number
      db?: number
      keyPrefix?: string
      hasPassword: boolean
    }
    adminEmail?: string
    hasJwtSecrets: boolean
    hasEncryptionSecrets: boolean
  }
  message: string
}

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
  logoSize?: number | null
  sidebarLogoSize?: number | null
  setupMode?: boolean
  defaults?: SetupDefaults
  kubernetes?: KubernetesEnvironmentHint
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
  logoSize?: number | null
  sidebarLogoSize?: number | null
  faviconUrl?: string
  organizationName?: string
  supportEmail?: string
  footerText?: string
  serverUrl?: string
  database?: SetupDatabaseConfig
  cache?: SetupCacheConfig
  kubernetesSecret?: KubernetesSecretConfigInput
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
  kubernetesSecret?: KubernetesSecretConfigInput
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

export const LOGIN_CUSTOMIZATION_BLOCK_IDS = [
  "org-badge",
  "brand-header",
  "announcement",
  "credentials-form",
  "alternative-auth",
  "oauth-providers",
  "security-badges",
  "legal-footer",
] as const

export type LoginCustomizationBlockId =
  (typeof LOGIN_CUSTOMIZATION_BLOCK_IDS)[number]

export const LOGIN_SHOWCASE_BLOCK_IDS = [
  "hero-headline",
  "pipeline-card",
  "auth-factors",
  "trust-posture",
  "custom-feature",
] as const

export type LoginShowcaseBlockId = (typeof LOGIN_SHOWCASE_BLOCK_IDS)[number]

export type LoginSplitDirection = "showcase-left" | "showcase-right"

export type LoginBackgroundMode =
  | "default"
  | "aurora"
  | "grid"
  | "dots"
  | "gradient"
  | "solid"

export type LoginCardRadius = "sharp" | "rounded" | "pill"
export type LoginCardShadow = "flat" | "soft" | "elevated" | "glow"
export type LoginCardWidth = "compact" | "default" | "wide"
export type LoginCardBlur = "none" | "subtle" | "frosted"
export type LoginButtonStyle = "solid" | "gradient" | "outline"
export type LoginAnnouncementTone = "info" | "warning" | "success"

export interface LoginTemplateStyleConfig {
  accentColor?: string | null
  backgroundMode?: LoginBackgroundMode
  backgroundColor?: string | null
  backgroundSecondaryColor?: string | null
  cardBackgroundColor?: string | null
  cardRadius?: LoginCardRadius
  cardShadow?: LoginCardShadow
  cardWidth?: LoginCardWidth
  cardBlur?: LoginCardBlur
  buttonStyle?: LoginButtonStyle
  cardX?: number | null
  cardY?: number | null
}

export interface LoginTemplateCopyConfig {
  customHeading?: string | null
  customSubheading?: string | null
  submitLabel?: string | null
  announcementText?: string | null
  announcementTone?: LoginAnnouncementTone
  customFooterText?: string | null
  showForgotPassword?: boolean
}

export interface LoginTemplateCustomization {
  blockOrder?: LoginCustomizationBlockId[]
  hiddenBlocks?: LoginCustomizationBlockId[]
  showcaseOrder?: LoginShowcaseBlockId[]
  hiddenShowcaseBlocks?: LoginShowcaseBlockId[]
  splitDirection?: LoginSplitDirection
  style?: LoginTemplateStyleConfig
  copy?: LoginTemplateCopyConfig
}

export type LoginCustomizationMap = Partial<
  Record<LoginTemplateId, LoginTemplateCustomization>
>

export const LOGO_SIZE_MIN = 20
export const LOGO_SIZE_MAX = 160
export const DEFAULT_LOGO_SIZE = 40
export const LOGO_SIZE_PRESETS = [24, 32, 40, 64, 96, 128] as const

export const SIDEBAR_LOGO_SIZE_MIN = 16
export const SIDEBAR_LOGO_SIZE_MAX = 80
export const DEFAULT_SIDEBAR_LOGO_SIZE = 32
export const SIDEBAR_LOGO_SIZE_PRESETS = [20, 24, 32, 40, 48, 64] as const

export interface BrandingConfig {
  appName: string
  appDescription?: string | null
  logoUrl?: string | null
  logoSize?: number | null
  sidebarLogoSize?: number | null
  faviconUrl?: string | null
  organizationName?: string | null
  supportEmail?: string | null
  footerText?: string | null
  loginTemplate?: LoginTemplateId | null
  loginCustomization?: LoginCustomizationMap | null
  uiTheme?: UiThemeId | null
  uiFont?: UiFontId | null
  uiMonoFont?: UiMonoFontId | null
  colorMode?: ColorModeId | null
  allowedDashboardRoles?: string[]
  allowSelfRegistration?: boolean
  requireEmailVerificationOnRegister?: boolean
  defaultRegisterRoles?: string[]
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
