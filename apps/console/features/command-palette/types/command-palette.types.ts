import { z } from "zod"
import type { UiFontId, UiMonoFontId } from "@/lib/ui-fonts"
import type { UiThemeId } from "@/lib/ui-themes"

export const CommandSearchQuerySchema = z.object({
  query: z.string().trim().max(120),
})

export interface CommandUserMatch {
  id: string
  email: string | null
  fullName?: string | null
  isActive: boolean
}

export interface CommandAppMatch {
  appCode: string
  name: string
  isPublicClient: boolean
  rootUrl?: string | null
}

export interface CommandEmployeeMatch {
  id: string
  employeeCode: string
  fullName: string
  employmentStatus: string
  employmentType?: string | null
}

export interface CommandPaletteSearchResult {
  users: CommandUserMatch[]
  apps: CommandAppMatch[]
  employees: CommandEmployeeMatch[]
}

export interface StaticCommandEntry {
  id: string
  group: "navigation" | "action"
  title: string
  subtitle: string
  keywords: string[]
  href?: string
  actionId?:
    | "create-api-key"
    | "toggle-maintenance"
    | "purge-cache"
    | "open-help"
    | "switch-ui-theme"
    | "switch-ui-font"
    | "switch-ui-mono-font"
  uiThemeId?: UiThemeId
  uiFontId?: UiFontId
  uiMonoFontId?: UiMonoFontId
  platformAdminOnly?: boolean
}

export const STATIC_COMMAND_ENTRIES: StaticCommandEntry[] = [
  // Quick Actions
  {
    id: "action:create-api-key",
    group: "action",
    title: "Create API Key",
    subtitle: "Generate a new machine-to-machine integration key",
    keywords: ["api", "key", "token", "create", "new", "integration"],
    actionId: "create-api-key",
  },
  {
    id: "action:toggle-maintenance",
    group: "action",
    title: "Toggle Maintenance Mode",
    subtitle: "Pause or resume public registration and OAuth/OIDC flows",
    keywords: ["maintenance", "mode", "toggle", "pause", "503", "system"],
    actionId: "toggle-maintenance",
    platformAdminOnly: true,
  },
  {
    id: "action:purge-cache",
    group: "action",
    title: "Purge Redis Cache",
    subtitle: "Flush all cached keys in Redis and in-memory store",
    keywords: ["purge", "redis", "cache", "flush", "clear", "reset"],
    actionId: "purge-cache",
    platformAdminOnly: true,
  },
  {
    id: "action:open-help",
    group: "action",
    title: "Command Palette Guide",
    subtitle: "View keyboard shortcuts, search tips, and quick actions",
    keywords: ["help", "guide", "shortcuts", "cheat", "docs", "?"],
    actionId: "open-help",
  },
  {
    id: "action:theme-entra-slate",
    group: "action",
    title: "Theme: Entra Slate (Default)",
    subtitle: "Switch interface theme to Microsoft Entra cobalt slate",
    keywords: ["theme", "entra", "slate", "default", "blue", "palette"],
    actionId: "switch-ui-theme",
    uiThemeId: "entra-slate",
  },
  {
    id: "action:theme-linear-midnight",
    group: "action",
    title: "Theme: Linear Midnight",
    subtitle: "Switch interface theme to obsidian zinc & electric indigo",
    keywords: ["theme", "linear", "midnight", "indigo", "zinc", "dark", "palette"],
    actionId: "switch-ui-theme",
    uiThemeId: "linear-midnight",
  },
  {
    id: "action:theme-tokyo-night",
    group: "action",
    title: "Theme: Tokyo Night",
    subtitle: "Switch interface theme to Tokyo Night twilight slate & blue",
    keywords: ["theme", "tokyo", "night", "twilight", "blue", "palette"],
    actionId: "switch-ui-theme",
    uiThemeId: "tokyo-night",
  },
  {
    id: "action:theme-catppuccin",
    group: "action",
    title: "Theme: Catppuccin",
    subtitle: "Switch interface theme to Catppuccin Mocha / Latte mauve",
    keywords: ["theme", "catppuccin", "mocha", "latte", "mauve", "purple", "palette"],
    actionId: "switch-ui-theme",
    uiThemeId: "catppuccin",
  },
  {
    id: "action:theme-supabase-emerald",
    group: "action",
    title: "Theme: Supabase Emerald",
    subtitle: "Switch interface theme to deep graphite & emerald accent",
    keywords: ["theme", "supabase", "emerald", "green", "graphite", "palette"],
    actionId: "switch-ui-theme",
    uiThemeId: "supabase-emerald",
  },
  {
    id: "action:font-google-sans",
    group: "action",
    title: "Font: Google Sans (Default)",
    subtitle: "Switch UI font to Google Sans with Khmer support",
    keywords: ["font", "typography", "google", "sans", "default"],
    actionId: "switch-ui-font",
    uiFontId: "google-sans",
  },
  {
    id: "action:font-inter",
    group: "action",
    title: "Font: Inter",
    subtitle: "Switch UI font to Inter (Linear / Stripe / GitHub style)",
    keywords: ["font", "typography", "inter", "modern", "sans"],
    actionId: "switch-ui-font",
    uiFontId: "inter",
  },
  {
    id: "action:font-geist",
    group: "action",
    title: "Font: Geist",
    subtitle: "Switch UI font to Geist (Vercel / Next.js style)",
    keywords: ["font", "typography", "geist", "vercel", "sharp", "sans"],
    actionId: "switch-ui-font",
    uiFontId: "geist",
  },
  {
    id: "action:font-plus-jakarta",
    group: "action",
    title: "Font: Plus Jakarta Sans",
    subtitle: "Switch UI font to Plus Jakarta Sans geometric SaaS typeface",
    keywords: ["font", "typography", "jakarta", "friendly", "sans"],
    actionId: "switch-ui-font",
    uiFontId: "plus-jakarta",
  },
  {
    id: "action:font-ibm-plex",
    group: "action",
    title: "Font: IBM Plex Sans",
    subtitle: "Switch UI font to IBM Plex Sans enterprise console typeface",
    keywords: ["font", "typography", "ibm", "plex", "enterprise", "sans"],
    actionId: "switch-ui-font",
    uiFontId: "ibm-plex",
  },
  {
    id: "action:font-kantumruy-pro",
    group: "action",
    title: "Font: Kantumruy Pro (Khmer)",
    subtitle: "Switch UI font to Kantumruy Pro bilingual Khmer + Latin",
    keywords: ["font", "typography", "kantumruy", "khmer", "cambodia", "bilingual"],
    actionId: "switch-ui-font",
    uiFontId: "kantumruy-pro",
  },
  {
    id: "action:mono-jetbrains-mono",
    group: "action",
    title: "Mono: JetBrains Mono (Default)",
    subtitle: "Switch monospace font for IDs, keys & labels to JetBrains Mono",
    keywords: ["mono", "font", "code", "jetbrains", "default"],
    actionId: "switch-ui-mono-font",
    uiMonoFontId: "jetbrains-mono",
  },
  {
    id: "action:mono-geist-mono",
    group: "action",
    title: "Mono: Geist Mono",
    subtitle: "Switch monospace font to Geist Mono",
    keywords: ["mono", "font", "code", "geist", "minimal"],
    actionId: "switch-ui-mono-font",
    uiMonoFontId: "geist-mono",
  },
  {
    id: "action:mono-fira-code",
    group: "action",
    title: "Mono: Fira Code",
    subtitle: "Switch monospace font to Fira Code with ligatures",
    keywords: ["mono", "font", "code", "fira", "ligatures"],
    actionId: "switch-ui-mono-font",
    uiMonoFontId: "fira-code",
  },
  {
    id: "action:mono-ibm-plex-mono",
    group: "action",
    title: "Mono: IBM Plex Mono",
    subtitle: "Switch monospace font to IBM Plex Mono",
    keywords: ["mono", "font", "code", "ibm", "plex", "technical"],
    actionId: "switch-ui-mono-font",
    uiMonoFontId: "ibm-plex-mono",
  },
  // Direct Navigation
  {
    id: "nav:tenants",
    group: "navigation",
    title: "Workspaces & Tenants",
    subtitle: "Create, switch, and manage isolated tenant workspaces and members",
    keywords: ["tenants", "workspaces", "teams", "organizations"],
    href: "/tenants",
  },
  {
    id: "nav:apps",
    group: "navigation",
    title: "Client Applications",
    subtitle: "Manage OAuth/OIDC client apps, secrets, and redirect URIs",
    keywords: ["apps", "clients", "applications", "oauth", "oidc"],
    href: "/apps",
  },
  {
    id: "nav:audit",
    group: "navigation",
    title: "Audit Logs",
    subtitle: "Inspect security events, actor trails, and system mutations",
    keywords: ["audit", "logs", "events", "security", "history"],
    href: "/audit",
  },
  {
    id: "nav:settings-environment",
    group: "navigation",
    title: "Settings: Environment & Providers",
    subtitle: "Configure SMTP, SMS, passkeys, JWT TTLs, and maintenance mode",
    keywords: ["settings", "environment", "smtp", "sms", "config", "maintenance"],
    href: "/settings/environment",
    platformAdminOnly: true,
  },
  {
    id: "nav:settings-content",
    group: "navigation",
    title: "Settings: Content & Branding",
    subtitle: "Customize app name, logos, support email, and dashboard roles",
    keywords: ["settings", "content", "branding", "logo", "theme"],
    href: "/settings/content",
    platformAdminOnly: true,
  },
  {
    id: "nav:settings-dev-inbox",
    group: "navigation",
    title: "Settings: Dev Outbox",
    subtitle: "Inspect captured magic links, email OTPs, and SMS codes",
    keywords: ["settings", "dev", "outbox", "inbox", "otp", "magic"],
    href: "/settings/dev-inbox",
    platformAdminOnly: true,
  },
  {
    id: "nav:users",
    group: "navigation",
    title: "User Accounts",
    subtitle: "Browse, search, and manage user identities",
    keywords: ["users", "accounts", "identities", "members"],
    href: "/users",
  },
  {
    id: "nav:employees",
    group: "navigation",
    title: "Staff Directory",
    subtitle: "Manage employees, positions, schedules, and HR exports",
    keywords: ["employees", "staff", "hr", "organization"],
    href: "/employees",
  },
  {
    id: "nav:org-chart",
    group: "navigation",
    title: "Organization Chart",
    subtitle: "Inspect department hierarchy and employee reporting lines",
    keywords: ["org", "chart", "hierarchy", "reporting", "manager"],
    href: "/employees?tab=org-chart",
  },
  {
    id: "nav:leave-queue",
    group: "navigation",
    title: "Leave Queue",
    subtitle: "Review and approve or reject employee leave requests",
    keywords: ["leave", "pto", "time off", "attendance", "hr"],
    href: "/employees?tab=leaves",
  },
  {
    id: "nav:api-keys",
    group: "navigation",
    title: "API Keys & Integrations",
    subtitle: "View and manage developer API keys and method policies",
    keywords: ["api", "keys", "developer", "integrations"],
    href: "/api-keys",
  },
  {
    id: "nav:rbac",
    group: "navigation",
    title: "Roles & Permissions",
    subtitle: "Configure RBAC roles, permissions, and user overrides",
    keywords: ["rbac", "roles", "permissions", "access"],
    href: "/rbac",
  },
  {
    id: "nav:oauth-providers",
    group: "navigation",
    title: "OAuth Identity Providers",
    subtitle: "Configure Google, GitHub, Discord, and custom OAuth providers",
    keywords: ["oauth", "providers", "social", "google", "github"],
    href: "/oauth-providers",
    platformAdminOnly: true,
  },
  {
    id: "nav:oidc",
    group: "navigation",
    title: "OIDC Discovery & JWKS",
    subtitle: "Inspect OpenID Connect discovery metadata and signing keys",
    keywords: ["oidc", "jwks", "discovery", "openid"],
    href: "/oidc",
  },
  {
    id: "nav:dashboard",
    group: "navigation",
    title: "System Overview",
    subtitle: "View system health, cache status, and metrics",
    keywords: ["dashboard", "overview", "home", "metrics", "health"],
    href: "/dashboard",
  },
  {
    id: "nav:system-health",
    group: "navigation",
    title: "Core API Health",
    subtitle: "Inspect live Core API readiness, status, and maintenance gate",
    keywords: ["health", "core", "api", "status", "probe", "uptime"],
    href: "/system/health",
    platformAdminOnly: true,
  },
  {
    id: "nav:system-cache",
    group: "navigation",
    title: "Cache Metrics",
    subtitle: "View Redis & in-memory cache status and purge keys",
    keywords: ["cache", "redis", "metrics", "keys", "prefix"],
    href: "/system/cache",
    platformAdminOnly: true,
  },
  {
    id: "nav:api-explorer",
    group: "navigation",
    title: "Swagger API Explorer",
    subtitle: "Browse OpenAPI endpoints, schemas, and copy cURL commands",
    keywords: ["swagger", "openapi", "api", "explorer", "docs", "endpoints"],
    href: "/api-explorer",
  },
  {
    id: "nav:oidc-discovery",
    group: "navigation",
    title: "OpenID Discovery",
    subtitle: "Inspect OIDC metadata endpoints, scopes, and JWKS keys",
    keywords: ["oidc", "openid", "discovery", "well-known", "jwks"],
    href: "/oidc/discovery",
  },
]

export function filterStaticCommands(
  entries: StaticCommandEntry[],
  rawQuery: string,
  isPlatformAdmin = true
): StaticCommandEntry[] {
  const scoped = isPlatformAdmin
    ? entries
    : entries.filter((entry) => !entry.platformAdminOnly)
  const q = rawQuery.trim().toLowerCase()
  if (!q) return scoped
  return scoped.filter((entry) => {
    if (entry.title.toLowerCase().includes(q)) return true
    if (entry.subtitle.toLowerCase().includes(q)) return true
    return entry.keywords.some((kw) => kw.toLowerCase().includes(q))
  })
}
