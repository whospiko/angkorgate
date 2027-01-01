import type { AppSetting, KeycloakClientExport } from "../types/apps.types"

export type ClientDetailTab =
  | "settings"
  | "credentials"
  | "scopes"
  | "users"
  | "rbac"
  | "quickstart"
  | "simulator"
  | "export"

export type AppSettingsSection =
  | "overview"
  | "urls"
  | "flows"
  | "registration"
  | "danger"

export type AppFlowPreset = "spa" | "confidential" | "m2m" | "custom"

const VALID_CLIENT_DETAIL_TABS: readonly ClientDetailTab[] = [
  "settings",
  "credentials",
  "scopes",
  "users",
  "rbac",
  "quickstart",
  "simulator",
  "export",
]

const VALID_APP_SETTINGS_SECTIONS: readonly AppSettingsSection[] = [
  "overview",
  "urls",
  "flows",
  "registration",
  "danger",
]

export function resolveClientDetailTab(rawTab?: string | null): ClientDetailTab {
  if (rawTab && (VALID_CLIENT_DETAIL_TABS as readonly string[]).includes(rawTab)) {
    return rawTab as ClientDetailTab
  }
  return "settings"
}

export function resolveAppSettingsSection(rawSection?: string | null): AppSettingsSection {
  if (
    rawSection &&
    (VALID_APP_SETTINGS_SECTIONS as readonly string[]).includes(rawSection)
  ) {
    return rawSection as AppSettingsSection
  }
  return "overview"
}

export function resolveFlowPreset(flags: {
  isPublicClient: boolean
  standardFlowEnabled: boolean
  requirePkce: boolean
  directAccessGrantsEnabled: boolean
  serviceAccountsEnabled: boolean
}): AppFlowPreset {
  if (
    flags.isPublicClient &&
    flags.standardFlowEnabled &&
    flags.requirePkce &&
    !flags.directAccessGrantsEnabled &&
    !flags.serviceAccountsEnabled
  ) {
    return "spa"
  }
  if (
    !flags.isPublicClient &&
    flags.standardFlowEnabled &&
    flags.requirePkce &&
    !flags.directAccessGrantsEnabled &&
    !flags.serviceAccountsEnabled
  ) {
    return "confidential"
  }
  if (
    !flags.isPublicClient &&
    !flags.standardFlowEnabled &&
    !flags.directAccessGrantsEnabled &&
    flags.serviceAccountsEnabled
  ) {
    return "m2m"
  }
  return "custom"
}

export function getAppDetailHref(appCode: string, tab?: ClientDetailTab): string {
  const base = `/apps/${encodeURIComponent(appCode)}`
  if (!tab || tab === "settings") return base
  return `${base}?tab=${encodeURIComponent(tab)}`
}

export function parseUriTokens(raw: string): string[] {
  return raw
    .split(/[\n,\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function mergeUniqueUris(existing: string[], additions: string[]): string[] {
  const seen = new Set(existing)
  const next = [...existing]
  for (const item of additions) {
    const clean = item.trim()
    if (clean && !seen.has(clean)) {
      seen.add(clean)
      next.push(clean)
    }
  }
  return next
}

export function tryExtractOrigin(rawUrl?: string | null): string | null {
  const trimmed = rawUrl?.trim()
  if (!trimmed) return null
  try {
    return new URL(trimmed).origin
  } catch {
    return null
  }
}

export function matchesRedirectUriPattern(
  patterns: string[],
  testUrl: string
): { match: boolean; pattern?: string } {
  const matched = patterns.find((pattern) => {
    if (pattern === testUrl) return true
    if (pattern.endsWith("/*")) {
      const prefix = pattern.slice(0, -2)
      return testUrl.startsWith(prefix)
    }
    return false
  })
  return {
    match: Boolean(matched),
    pattern: matched,
  }
}

export function buildKeycloakExportJson(
  app: Pick<
    AppSetting,
    | "appCode"
    | "name"
    | "description"
    | "rootUrl"
    | "homeUrl"
    | "validRedirectUris"
    | "webOrigins"
    | "isPublicClient"
    | "standardFlowEnabled"
    | "directAccessGrantsEnabled"
    | "serviceAccountsEnabled"
  >
): KeycloakClientExport {
  return {
    clientId: app.appCode,
    name: app.name,
    description: app.description || undefined,
    rootUrl: app.rootUrl || undefined,
    baseUrl: app.homeUrl || undefined,
    redirectUris: app.validRedirectUris,
    webOrigins: app.webOrigins,
    publicClient: app.isPublicClient,
    standardFlowEnabled: app.standardFlowEnabled,
    directAccessGrantsEnabled: app.directAccessGrantsEnabled,
    serviceAccountsEnabled: app.serviceAccountsEnabled,
  }
}
