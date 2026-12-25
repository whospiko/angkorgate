import type { AccountQuickAction, AccountSectionId } from "../types/account.types"

export interface AccountSearchItem {
  id: string
  title: string
  description: string
  section: AccountSectionId
  action?: AccountQuickAction
  keywords: string[]
  requiresEmployee?: boolean
}

const VALID_SECTIONS: ReadonlySet<AccountSectionId> = new Set([
  "home",
  "profile",
  "security",
  "sessions",
  "linked",
  "workspace",
  "developer",
])

/**
 * Resolves a URL `?tab=` query value into a valid Account Portal section.
 * Falls back to `"home"` for empty or unknown values.
 */
export function resolveAccountSection(tabParam?: string | null): AccountSectionId {
  if (!tabParam) return "home"
  const normalized = tabParam.trim().toLowerCase() as AccountSectionId
  return VALID_SECTIONS.has(normalized) ? normalized : "home"
}

/**
 * Builds the `/account` URL for a given section, omitting `?tab=home` for the default landing view.
 */
export function buildAccountSectionHref(section: AccountSectionId): string {
  return section === "home" ? "/account" : `/account?tab=${section}`
}

export const ACCOUNT_SEARCH_ITEMS: AccountSearchItem[] = [
  {
    id: "home",
    title: "Account home",
    description: "Overview of your identity, security posture, and devices",
    section: "home",
    keywords: ["overview", "dashboard", "welcome", "summary"],
  },
  {
    id: "profile-picture",
    title: "Profile picture",
    description: "Choose or randomize your AngkorGate avatar buddy",
    section: "profile",
    action: "edit-avatar",
    keywords: ["avatar", "photo", "image", "buddy", "picture"],
  },
  {
    id: "full-name",
    title: "Name",
    description: "Update your public display name",
    section: "profile",
    action: "edit-name",
    keywords: ["display name", "full name", "profile"],
  },
  {
    id: "email",
    title: "Email address",
    description: "View verification status or request a primary email change",
    section: "profile",
    action: "change-email",
    keywords: ["mail", "contact", "verify", "change email"],
  },
  {
    id: "phone",
    title: "Phone number",
    description: "Add or update your contact and recovery phone number",
    section: "profile",
    action: "edit-phone",
    keywords: ["mobile", "telephone", "recovery", "contact"],
  },
  {
    id: "password",
    title: "Password",
    description: "Change your AngkorGate account password",
    section: "security",
    action: "change-password",
    keywords: ["credentials", "reset", "sign-in", "security"],
  },
  {
    id: "totp-mfa",
    title: "Two-factor authentication (TOTP)",
    description: "Configure authenticator app codes and emergency backup codes",
    section: "security",
    action: "manage-mfa",
    keywords: ["2fa", "mfa", "otp", "authenticator", "backup codes", "qr"],
  },
  {
    id: "passkeys",
    title: "Passkeys & biometrics",
    description: "Manage Touch ID, Face ID, and WebAuthn hardware keys",
    section: "security",
    keywords: ["webauthn", "fido2", "touch id", "face id", "biometric", "passwordless"],
  },
  {
    id: "sessions",
    title: "Your devices & active sessions",
    description: "Inspect signed-in browsers and revoke unrecognized sessions",
    section: "sessions",
    keywords: ["devices", "browsers", "ip", "revoke", "logout"],
  },
  {
    id: "linked-accounts",
    title: "Linked accounts",
    description: "Connect or unlink Google, GitHub, Discord, and other social logins",
    section: "linked",
    keywords: ["oauth", "social", "google", "github", "discord", "telegram", "providers"],
  },
  {
    id: "developer-access",
    title: "Developer access",
    description: "Request Developer access to create your own workspaces, apps, and API keys",
    section: "developer",
    keywords: ["developer", "request", "upgrade", "workspace", "tenant", "api", "oidc", "role", "access"],
  },
  {
    id: "workspace-attendance",
    title: "Clock in / Attendance",
    description: "Check in or out of your shift and review attendance logs",
    section: "workspace",
    keywords: ["shift", "clock in", "clock out", "schedule", "hr", "employee"],
    requiresEmployee: true,
  },
  {
    id: "workspace-leave",
    title: "Leave & time off",
    description: "Check leave balances, submit requests, and view approvals",
    section: "workspace",
    keywords: ["vacation", "sick", "annual", "time off", "approvals"],
    requiresEmployee: true,
  },
]

/**
 * Filters searchable account settings by query and whether an employee workspace is linked.
 */
export function filterAccountSearchItems(
  query: string,
  hasEmployee: boolean
): AccountSearchItem[] {
  const q = query.trim().toLowerCase()
  const pool = ACCOUNT_SEARCH_ITEMS.filter(
    (item) => !item.requiresEmployee || hasEmployee
  )
  if (!q) return pool.slice(0, 6)

  return pool.filter((item) => {
    if (item.title.toLowerCase().includes(q)) return true
    if (item.description.toLowerCase().includes(q)) return true
    return item.keywords.some((kw) => kw.includes(q))
  })
}
