"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { apiClient, ApiError } from "@/lib/api-client"
import { buildAuthCookieOptions } from "@/lib/auth-cookies"
import { shouldUseSecureCookies } from "@/lib/env"
import type { SystemHealth, CacheStatus, OpenApiSpec } from "../types/system.types"
import {
  DEFAULT_COLOR_MODE,
  DEFAULT_UI_THEME,
  resolveColorModeId,
  resolveUiThemeId,
  type ColorModeId,
  type UiThemeId,
} from "@/lib/ui-themes"
import {
  DEFAULT_UI_FONT,
  DEFAULT_UI_MONO_FONT,
  resolveUiFontId,
  resolveUiMonoFontId,
  type UiFontId,
  type UiMonoFontId,
} from "@/lib/ui-fonts"
import {
  type AppearanceSettings,
  type SetupStatus,
  type BrandingConfig,
  type SetupActionResult,
  type BrandingActionResult,
  type SetupConnectionTestInput,
  type SetupConnectionTestResult,
  type SetupDatabaseConfig,
  type SetupCacheConfig,
  type KubernetesSecretConfigInput,
  type KubernetesSecretSafePreview,
  type LoginTemplateId,
  type LoginCustomizationMap,
  isLoginTemplateId,
} from "../types/branding.types"
import {
  InitialSetupSchema,
  SetupConnectionTestSchema,
  UpdateAppearanceSchema,
  UpdateBrandingSchema,
  UpdateLoginCustomizationSchema,
} from "../types/branding.schemas"

export async function getSystemHealth(): Promise<SystemHealth> {
  try {
    return await apiClient.get<SystemHealth>("/")
  } catch (error) {
    console.error("Failed to fetch system health:", error)
    return {
      status: "degraded",
      cache: {
        provider: "unknown",
        connected: false,
        enabled: false,
        prefix: "angkorgate:",
        itemCount: 0,
      },
    }
  }
}

export async function getCacheStatus(): Promise<CacheStatus> {
  try {
    return await apiClient.get<CacheStatus>("/cache/status")
  } catch (error) {
    console.error("Failed to fetch cache status:", error)
    return {
      provider: "in-memory",
      connected: false,
      enabled: false,
      prefix: "angkorgate:",
      itemCount: 0,
    }
  }
}

export async function getOpenApiSpec(): Promise<OpenApiSpec | null> {
  try {
    return await apiClient.get<OpenApiSpec>("/api-json")
  } catch (error) {
    console.error("Failed to fetch OpenAPI spec:", error)
    return null
  }
}

/**
 * Checks if the AngkorGate instance is initialized and configured.
 */
export async function getSetupStatus(): Promise<SetupStatus> {
  try {
    return await apiClient.get<SetupStatus>("/system/setup-status")
  } catch (error) {
    if ((error as { digest?: string })?.digest === "DYNAMIC_SERVER_USAGE") {
      throw error
    }
    console.error("Failed to fetch setup status:", error)
    return {
      isInitialized: true, // Default to true if API is unreachable to avoid accidental open wizard
      requiresAdmin: false,
      appName: "AngkorGate",
      logoUrl: null,
      logoSize: null,
      sidebarLogoSize: null,
    }
  }
}

function getConfiguredDefaultLoginTemplate(): LoginTemplateId {
  const candidate =
    process.env.NEXT_PUBLIC_LOGIN_TEMPLATE?.trim() ||
    process.env.LOGIN_TEMPLATE?.trim()
  return isLoginTemplateId(candidate) ? candidate : "minimal"
}

/**
 * Retrieves public application branding and content settings.
 */
export async function getBranding(): Promise<BrandingConfig> {
  try {
    const branding = await apiClient.get<BrandingConfig>("/system/branding")
    return {
      ...branding,
      logoSize: branding.logoSize ?? null,
      sidebarLogoSize: branding.sidebarLogoSize ?? null,
      loginTemplate: isLoginTemplateId(branding.loginTemplate)
        ? branding.loginTemplate
        : getConfiguredDefaultLoginTemplate(),
      loginCustomization: branding.loginCustomization ?? null,
      uiTheme: resolveUiThemeId(branding.uiTheme),
      uiFont: resolveUiFontId(branding.uiFont),
      uiMonoFont: resolveUiMonoFontId(branding.uiMonoFont),
      colorMode: resolveColorModeId(branding.colorMode),
    }
  } catch (error) {
    if ((error as { digest?: string })?.digest === "DYNAMIC_SERVER_USAGE") {
      throw error
    }
    console.error("Failed to fetch branding:", error)
    return {
      appName: "AngkorGate",
      appDescription: "Open-source Identity & Access Management (IAM)",
      logoUrl: null,
      logoSize: null,
      sidebarLogoSize: null,
      faviconUrl: null,
      organizationName: "AngkorGate Team",
      supportEmail: null,
      footerText: "© 2026 AngkorGate Open Source",
      loginTemplate: getConfiguredDefaultLoginTemplate(),
      loginCustomization: null,
      uiTheme: DEFAULT_UI_THEME,
      uiFont: DEFAULT_UI_FONT,
      uiMonoFont: DEFAULT_UI_MONO_FONT,
      colorMode: DEFAULT_COLOR_MODE,
    }
  }
}

/**
 * Fetches the authoritative global appearance settings for cross-browser synchronization.
 */
export async function getGlobalAppearanceAction(): Promise<AppearanceSettings | null> {
  try {
    const branding = await apiClient.get<BrandingConfig>("/system/branding")
    return {
      uiTheme: resolveUiThemeId(branding.uiTheme),
      uiFont: resolveUiFontId(branding.uiFont),
      uiMonoFont: resolveUiMonoFontId(branding.uiMonoFont),
      colorMode: resolveColorModeId(branding.colorMode),
    }
  } catch {
    return null
  }
}

/**
 * Persists global appearance settings (theme palette, fonts, color mode) so every browser uses the same configuration.
 * Backend strictly enforces SUPER_ADMIN / ADMIN + app:write permission.
 */
export async function updateAppearanceAction(input: {
  uiTheme?: UiThemeId
  uiFont?: UiFontId
  uiMonoFont?: UiMonoFontId
  colorMode?: ColorModeId
}): Promise<{
  success: boolean
  message: string
  data?: AppearanceSettings
}> {
  const parsed = UpdateAppearanceSchema.safeParse(input)
  if (!parsed.success) {
    return {
      success: false,
      message: "Invalid appearance settings.",
    }
  }

  const payload = Object.fromEntries(
    Object.entries(parsed.data).filter(([, value]) => value !== undefined)
  )
  if (Object.keys(payload).length === 0) {
    return { success: false, message: "No appearance changes provided." }
  }

  try {
    const updated = await apiClient.patch<BrandingConfig>(
      "/system/branding",
      payload
    )
    return {
      success: true,
      message: "Global theme updated for all browsers.",
      data: {
        uiTheme: resolveUiThemeId(updated.uiTheme),
        uiFont: resolveUiFontId(updated.uiFont),
        uiMonoFont: resolveUiMonoFontId(updated.uiMonoFont),
        colorMode: resolveColorModeId(updated.colorMode),
      },
    }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to save global appearance settings."
    return { success: false, message }
  }
}

function compactRecord<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const result: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(obj)) {
    if (value === undefined || value === null) continue
    if (typeof value === "string" && value.trim() === "") continue
    result[key] =
      typeof value === "string" && key !== "password" ? value.trim() : value
  }
  return result as Partial<T>
}

function parseOptionalLogoSize(raw: FormDataEntryValue | null): number | null | undefined {
  if (raw === null) return undefined
  if (typeof raw !== "string") return Number.NaN
  const trimmed = raw.trim()
  if (trimmed === "" || trimmed === "null") return null
  return Number(trimmed)
}

function getOptionalFormString(formData: FormData, key: string): string | undefined {
  const value = formData.get(key)
  if (typeof value !== "string") return undefined
  const trimmed = value.trim()
  return trimmed === "" ? undefined : trimmed
}

export async function testSetupKubernetesSecretAction(
  input: KubernetesSecretConfigInput
): Promise<{
  success: boolean
  preview?: KubernetesSecretSafePreview
  message: string
}> {
  try {
    const preview = await apiClient.post<KubernetesSecretSafePreview>(
      "/system/setup/test-kubernetes-secret",
      input
    )
    return { success: true, preview, message: preview.message }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to inspect Kubernetes Secret."
    return { success: false, message }
  }
}

/**
 * Tests PostgreSQL, SQLite, or Redis connectivity during Setup Mode.
 */
export async function testSetupConnectionAction(
  input: SetupConnectionTestInput
): Promise<SetupConnectionTestResult> {
  const parsed = SetupConnectionTestSchema.safeParse(input)
  if (!parsed.success) {
    const firstError =
      parsed.error.issues[0]?.message || "Invalid connection settings."
    return {
      ok: false,
      target: input.target,
      message: firstError,
      latencyMs: 0,
    }
  }

  const payload: Record<string, unknown> = {
    target: parsed.data.target,
  }

  if (parsed.data.target === "database" && parsed.data.database) {
    payload.database = compactRecord(parsed.data.database)
  }
  if (parsed.data.target === "redis" && parsed.data.redis) {
    payload.redis = compactRecord(parsed.data.redis)
  }
  if (parsed.data.kubernetesSecret?.enabled) {
    payload.kubernetesSecret = parsed.data.kubernetesSecret
  }

  try {
    return await apiClient.post<SetupConnectionTestResult>(
      "/system/setup/test-connection",
      payload
    )
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.statusCode === 403
          ? "System is already initialized. Connection testing is locked."
          : error.message
        : "Failed to reach AngkorGate Core to test connection."

    return {
      ok: false,
      target: parsed.data.target,
      message,
      latencyMs: 0,
    }
  }
}

/**
 * Executes first-time setup: configures DB/cache (in setupMode), creates super-admin,
 * saves branding, and creates user session.
 */
export async function executeSetupAction(
  _prevState: SetupActionResult | null,
  formData: FormData
): Promise<SetupActionResult> {
  const isSetupMode = formData.get("setupMode") === "true"
  const rawServerUrl = getOptionalFormString(formData, "serverUrl")?.replace(/\/+$/, "")

  const databaseType = getOptionalFormString(formData, "databaseType") as
    | "postgres"
    | "sqlite"
    | undefined
  let database: SetupDatabaseConfig | undefined
  if (isSetupMode || databaseType) {
    if (databaseType === "sqlite") {
      database = {
        type: "sqlite",
        sqlitePath: getOptionalFormString(formData, "sqlitePath"),
      }
    } else if (databaseType === "postgres") {
      const portRaw = getOptionalFormString(formData, "databasePort")
      const rawDbPassword = formData.get("databasePassword")
      database = {
        type: "postgres",
        host: getOptionalFormString(formData, "databaseHost"),
        port: portRaw ? Number(portRaw) : undefined,
        username: getOptionalFormString(formData, "databaseUsername"),
        password:
          typeof rawDbPassword === "string" && rawDbPassword.length > 0
            ? rawDbPassword
            : undefined,
        name: getOptionalFormString(formData, "databaseName"),
        ssl: formData.get("databaseSsl") === "true",
      }
    }
  }

  const cacheProvider = getOptionalFormString(formData, "cacheProvider") as
    | "memory"
    | "redis"
    | undefined
  let cache: SetupCacheConfig | undefined
  if (isSetupMode || cacheProvider) {
    if (cacheProvider === "memory") {
      cache = { provider: "memory" }
    } else if (cacheProvider === "redis") {
      const portRaw = getOptionalFormString(formData, "redisPort")
      const dbRaw = getOptionalFormString(formData, "redisDb")
      const rawRedisPassword = formData.get("redisPassword")
      cache = {
        provider: "redis",
        host: getOptionalFormString(formData, "redisHost"),
        port: portRaw ? Number(portRaw) : undefined,
        password:
          typeof rawRedisPassword === "string" && rawRedisPassword.length > 0
            ? rawRedisPassword
            : undefined,
        db: dbRaw !== undefined ? Number(dbRaw) : undefined,
        keyPrefix: getOptionalFormString(formData, "redisKeyPrefix"),
      }
    }
  }

  let kubernetesSecret: KubernetesSecretConfigInput | undefined
  const rawK8sJson = getOptionalFormString(formData, "kubernetesSecretJson")
  if (rawK8sJson) {
    try {
      const parsedK8s = JSON.parse(rawK8sJson) as KubernetesSecretConfigInput
      if (parsedK8s && typeof parsedK8s === "object" && parsedK8s.enabled) {
        kubernetesSecret = parsedK8s
      }
    } catch {
      kubernetesSecret = undefined
    }
  }

  const rawData = {
    adminEmail: formData.get("adminEmail"),
    adminPassword: formData.get("adminPassword"),
    confirmPassword: formData.get("confirmPassword"),
    adminName: getOptionalFormString(formData, "adminName"),
    adminPhone: getOptionalFormString(formData, "adminPhone"),
    serverUrl: rawServerUrl,
    appName: formData.get("appName"),
    appDescription: getOptionalFormString(formData, "appDescription"),
    logoUrl: getOptionalFormString(formData, "logoUrl"),
    logoSize: parseOptionalLogoSize(formData.get("logoSize")),
    sidebarLogoSize: parseOptionalLogoSize(formData.get("sidebarLogoSize")),
    faviconUrl: getOptionalFormString(formData, "faviconUrl"),
    organizationName: getOptionalFormString(formData, "organizationName"),
    supportEmail: getOptionalFormString(formData, "supportEmail"),
    footerText: getOptionalFormString(formData, "footerText"),
    database,
    cache,
    kubernetesSecret,
  }

  const result = InitialSetupSchema.safeParse(rawData)
  if (!result.success) {
    const errors: Record<string, string[] | undefined> = {}
    for (const issue of result.error.issues) {
      const pathKey = issue.path.length > 0 ? issue.path.join(".") : "_form"
      errors[pathKey] = [...(errors[pathKey] ?? []), issue.message]
    }
    return {
      success: false,
      message: "Please correct the errors in the setup form.",
      errors,
    }
  }

  interface SetupBackendResponse {
    success: boolean
    message: string
    user: {
      id: string
      email: string | null
      roles: string[]
    }
    tokens: {
      accessToken: string
      refreshToken: string
      accessTokenExpiresIn?: number
      refreshTokenExpiresIn?: number
    }
    branding: BrandingConfig
  }

  let setupData: SetupBackendResponse
  try {
    const {
      confirmPassword: _,
      database: validDb,
      cache: validCache,
      ...rest
    } = result.data

    const cleanPayload: Record<string, unknown> = Object.fromEntries(
      Object.entries(rest).map(([k, v]) => [
        k,
        typeof v === "string" && v.trim() === "" ? undefined : v,
      ])
    )

    if (validDb) {
      cleanPayload.database = compactRecord(validDb)
    }
    if (validCache) {
      cleanPayload.cache = compactRecord(validCache)
    }

    setupData = await apiClient.post<SetupBackendResponse>(
      "/system/setup",
      cleanPayload
    )
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.statusCode === 403
          ? "System is already initialized. First-time setup is permanently locked."
          : error.message
        : "Failed to communicate with AngkorGate core during setup."

    return {
      success: false,
      message,
    }
  }

  if (!setupData || !setupData.tokens?.accessToken) {
    return {
      success: false,
      message: "Setup succeeded, but session tokens could not be established.",
    }
  }

  // Set auth cookies for the new Super Admin
  const cookieStore = await cookies()
  const isProd =
    process.env.COOKIE_SECURE !== undefined
      ? shouldUseSecureCookies()
      : rawServerUrl?.startsWith("http://")
        ? false
        : shouldUseSecureCookies()

  cookieStore.set(
    "angkorgate_token",
    setupData.tokens.accessToken,
    buildAuthCookieOptions({
      secure: isProd,
      maxAge: setupData.tokens.accessTokenExpiresIn || 900,
    })
  )

  if (setupData.tokens.refreshToken) {
    cookieStore.set(
      "angkorgate_refresh_token",
      setupData.tokens.refreshToken,
      buildAuthCookieOptions({
        secure: isProd,
        maxAge: setupData.tokens.refreshTokenExpiresIn || 604800,
      })
    )
  }

  cookieStore.set(
    "angkorgate_user",
    JSON.stringify({
      id: setupData.user.id,
      email: setupData.user.email,
      roles: setupData.user.roles,
    }),
    buildAuthCookieOptions({
      secure: isProd,
      maxAge: setupData.tokens.refreshTokenExpiresIn || 604800,
    })
  )

  redirect("/dashboard?welcome=1")
}

/**
 * Updates application branding settings (Content Management).
 */
export async function updateBrandingAction(
  _prevState: BrandingActionResult | null,
  formData: FormData
): Promise<BrandingActionResult> {
  const allowedRolesRaw = formData.getAll("allowedDashboardRoles").map(String).filter(Boolean)
  const allowSelfRegistrationRaw = formData.get("allowSelfRegistration")
  const requireEmailVerificationOnRegisterRaw = formData.get("requireEmailVerificationOnRegister")
  const defaultRegisterRolesRaw = formData.getAll("defaultRegisterRoles").map(String).filter(Boolean)
  const enableErpHrRaw = formData.get("enableErpHrModules")
  const sidebarGroupRolesRaw = formData.get("sidebarGroupRoles")

  let parsedSidebarGroupRoles: Record<string, string[]> | undefined
  if (typeof sidebarGroupRolesRaw === "string" && sidebarGroupRolesRaw.trim()) {
    try {
      const parsed = JSON.parse(sidebarGroupRolesRaw)
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        parsedSidebarGroupRoles = parsed as Record<string, string[]>
      }
    } catch {
      parsedSidebarGroupRoles = undefined
    }
  }

  const logoUrlRaw = formData.get("logoUrl")
  const logoSizeRaw = formData.get("logoSize")
  const faviconUrlRaw = formData.get("faviconUrl")
  const loginTemplateRaw = getOptionalFormString(formData, "loginTemplate")
  const loginCustomizationRaw = formData.get("loginCustomization")
  const uiThemeRaw = getOptionalFormString(formData, "uiTheme")
  const uiFontRaw = getOptionalFormString(formData, "uiFont")
  const uiMonoFontRaw = getOptionalFormString(formData, "uiMonoFont")
  const colorModeRaw = getOptionalFormString(formData, "colorMode")

  let parsedLoginCustomization: LoginCustomizationMap | null | undefined
  if (typeof loginCustomizationRaw === "string" && loginCustomizationRaw.trim()) {
    try {
      const parsed = JSON.parse(loginCustomizationRaw)
      if (parsed === null) {
        parsedLoginCustomization = null
      } else if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        parsedLoginCustomization = parsed as LoginCustomizationMap
      }
    } catch {
      return {
        success: false,
        message: "Invalid login customization JSON payload.",
        errors: { loginCustomization: ["Invalid JSON payload"] },
      }
    }
  }

  const rawData = {
    appName: formData.get("appName"),
    appDescription: formData.get("appDescription") || undefined,
    logoUrl: logoUrlRaw !== null ? String(logoUrlRaw) : undefined,
    logoSize: parseOptionalLogoSize(logoSizeRaw),
    sidebarLogoSize: parseOptionalLogoSize(formData.get("sidebarLogoSize")),
    faviconUrl: faviconUrlRaw !== null ? String(faviconUrlRaw) : undefined,
    organizationName: formData.get("organizationName") || undefined,
    supportEmail: formData.get("supportEmail") || undefined,
    footerText: formData.get("footerText") || undefined,
    loginTemplate: loginTemplateRaw,
    loginCustomization: parsedLoginCustomization,
    uiTheme: uiThemeRaw,
    uiFont: uiFontRaw,
    uiMonoFont: uiMonoFontRaw,
    colorMode: colorModeRaw,
    allowedDashboardRoles: allowedRolesRaw.length > 0 ? allowedRolesRaw : undefined,
    allowSelfRegistration:
      allowSelfRegistrationRaw !== null
        ? String(allowSelfRegistrationRaw) === "true"
        : undefined,
    requireEmailVerificationOnRegister:
      requireEmailVerificationOnRegisterRaw !== null
        ? String(requireEmailVerificationOnRegisterRaw) === "true"
        : undefined,
    defaultRegisterRoles:
      defaultRegisterRolesRaw.length > 0 ? defaultRegisterRolesRaw : undefined,
    enableErpHrModules: enableErpHrRaw !== null ? String(enableErpHrRaw) === "true" : undefined,
    sidebarGroupRoles: parsedSidebarGroupRoles,
  }

  const result = UpdateBrandingSchema.safeParse(rawData)
  if (!result.success) {
    const flattened = result.error.flatten()
    return {
      success: false,
      message: "Please correct the errors in the branding form.",
      errors: flattened.fieldErrors,
    }
  }

  try {
    const cleanData = Object.fromEntries(
      Object.entries(result.data).map(([k, v]) => {
        if ((k === "logoUrl" || k === "faviconUrl") && typeof v === "string" && v.trim() === "") {
          return [k, ""]
        }
        return [k, typeof v === "string" && v.trim() === "" ? undefined : v]
      })
    )

    const updated = await apiClient.patch<BrandingConfig>(
      "/system/branding",
      cleanData
    )
    return {
      success: true,
      message: "Branding and content management updated successfully.",
      data: updated,
    }
  } catch (error) {
    const message =
      error instanceof ApiError ? error.message : "Failed to update branding settings."
    return {
      success: false,
      message,
    }
  }
}

/**
 * Persists per-template login customization (and active template) while preserving existing branding fields.
 */
export async function updateLoginCustomizationAction(input: {
  loginTemplate?: LoginTemplateId | null
  loginCustomization: LoginCustomizationMap | null
}): Promise<BrandingActionResult> {
  const parsed = UpdateLoginCustomizationSchema.safeParse(input)
  if (!parsed.success) {
    const flattened = parsed.error.flatten()
    return {
      success: false,
      message: "Please correct the invalid login customization settings.",
      errors: flattened.fieldErrors,
    }
  }

  try {
    const payload: Record<string, unknown> = {
      loginCustomization: parsed.data.loginCustomization,
    }
    if (parsed.data.loginTemplate !== undefined && parsed.data.loginTemplate !== null) {
      payload.loginTemplate = parsed.data.loginTemplate
    }

    const updated = await apiClient.patch<BrandingConfig>(
      "/system/branding",
      payload
    )

    return {
      success: true,
      message: "Login customization published successfully.",
      data: {
        ...updated,
        loginTemplate: isLoginTemplateId(updated.loginTemplate)
          ? updated.loginTemplate
          : getConfiguredDefaultLoginTemplate(),
        loginCustomization: updated.loginCustomization ?? parsed.data.loginCustomization,
      },
    }
  } catch (error) {
    const message =
      error instanceof ApiError
        ? error.message
        : "Failed to save login customization."
    return {
      success: false,
      message,
    }
  }
}
