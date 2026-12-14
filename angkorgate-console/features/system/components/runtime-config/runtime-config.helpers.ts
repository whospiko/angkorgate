import type {
  RuntimeSettingCategory,
  RuntimeSettingView,
} from "../../types/runtime-config.schemas"

export const SHORT_FIELD_LABELS: Record<string, string> = {
  MAIL_PROVIDER: "Provider",
  MAIL_FROM: "From Address",
  MAIL_HOST: "SMTP Host",
  MAIL_PORT: "Port",
  MAIL_SECURE: "Implicit TLS",
  MAIL_USER: "Username",
  MAIL_PASS: "Password",
  SMS_PROVIDER: "Provider",
  TWILIO_ACCOUNT_SID: "Account SID",
  TWILIO_AUTH_TOKEN: "Auth Token",
  TWILIO_FROM_NUMBER: "From Number",
  SMS_WEBHOOK_URL: "Webhook URL",
  SMS_WEBHOOK_SECRET: "Webhook Secret",
  TELEGRAM_LOGIN_BOT_ENABLED: "Enable Login Bot",
  TELEGRAM_LOGIN_BOT_TOKEN: "Login Bot Token",
  TELEGRAM_LOGIN_CHAT_ID: "Login Chat ID",
  TELEGRAM_LOGIN_THREAD_ID: "Topic Thread ID",
  TELEGRAM_LOGIN_ALERT_SUCCESS: "Alert on Success",
  TELEGRAM_LOGIN_ALERT_FAILURE: "Alert on Failure",
  TELEGRAM_AUDIT_BOT_ENABLED: "Enable Audit Bot",
  TELEGRAM_AUDIT_BOT_TOKEN: "Audit Bot Token",
  TELEGRAM_AUDIT_CHAT_ID: "Audit Chat ID",
  TELEGRAM_AUDIT_THREAD_ID: "Topic Thread ID",
  TELEGRAM_AUDIT_INCLUDE_DELETE: "Include Deletes",
  PASSWORDLESS_MAGIC_LINK_ENABLED: "Magic Link",
  PASSWORDLESS_EMAIL_OTP_ENABLED: "Email OTP",
  PASSWORDLESS_SMS_OTP_ENABLED: "SMS OTP",
  PASSWORDLESS_AUTO_REGISTER: "Auto-Register",
  APP_WEB_URL: "Web Base URL",
  PASSWORDLESS_MAGIC_LINK_TTL_MINUTES: "Link TTL (min)",
  PASSWORDLESS_OTP_TTL_MINUTES: "OTP TTL (min)",
  PASSWORDLESS_COOLDOWN_SECONDS: "Cooldown (sec)",
  PASSWORDLESS_MAX_OTP_ATTEMPTS: "Max Attempts",
  WEBAUTHN_ENABLED: "Enable Passkeys",
  WEBAUTHN_RP_NAME: "Display Name",
  WEBAUTHN_RP_ID: "Domain / RP ID",
  WEBAUTHN_ORIGINS: "Allowed Origins",
  JWT_ACCESS_TTL: "Access TTL (sec)",
  JWT_REFRESH_TTL: "Refresh TTL (sec)",
  OIDC_ACCESS_TOKEN_TTL: "Access TTL (sec)",
  OIDC_REFRESH_TOKEN_TTL: "Refresh TTL (sec)",
  OIDC_ID_TOKEN_TTL: "ID Token TTL (sec)",
  MAINTENANCE_MODE: "Maintenance Mode",
}

export function getShortFieldLabel(item: RuntimeSettingView): string {
  return SHORT_FIELD_LABELS[item.key] ?? item.label
}

export function formatDurationSeconds(secondsInput: string | number): string {
  const raw =
    typeof secondsInput === "number"
      ? secondsInput
      : Number(String(secondsInput).trim())

  if (!Number.isFinite(raw) || raw <= 0 || String(secondsInput).trim() === "") {
    return ""
  }

  const total = Math.floor(raw)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60

  const parts: string[] = []
  if (days > 0) parts.push(`${days}d`)
  if (hours > 0) parts.push(`${hours}h`)
  if (minutes > 0 && parts.length < 2) parts.push(`${minutes}m`)
  if (seconds > 0 && parts.length === 0) parts.push(`${seconds}s`)
  if (parts.length === 0) return `${total}s`
  return parts.join(" ")
}

export function isSettingDirty(
  item: RuntimeSettingView,
  draftValue: string | undefined
): boolean {
  const nextVal = draftValue ?? ""
  if (item.isSecret && item.hasSecret && (nextVal === "" || nextVal === "••••••••")) {
    return false
  }
  return nextVal !== (item.value ?? "")
}

export function getDirtyKeys(
  settings: RuntimeSettingView[],
  drafts: Record<string, string>
): string[] {
  return settings
    .filter((item) => isSettingDirty(item, drafts[item.key]))
    .map((item) => item.key)
}

export function getDirtyKeysByCategory(
  settings: RuntimeSettingView[],
  drafts: Record<string, string>
): Record<RuntimeSettingCategory, number> {
  const counts: Record<RuntimeSettingCategory, number> = {
    mail: 0,
    sms: 0,
    telegram: 0,
    passwordless: 0,
    webauthn: 0,
    auth: 0,
    system: 0,
  }
  for (const item of settings) {
    if (isSettingDirty(item, drafts[item.key])) {
      counts[item.category] = (counts[item.category] ?? 0) + 1
    }
  }
  return counts
}

export function buildSavePayload(
  settings: RuntimeSettingView[],
  drafts: Record<string, string>,
  onlyKeys?: string[]
): Record<string, string | number | boolean | null> {
  const keySet = onlyKeys ? new Set(onlyKeys) : null
  const payload: Record<string, string | number | boolean | null> = {}

  for (const item of settings) {
    if (keySet && !keySet.has(item.key)) continue
    if (!isSettingDirty(item, drafts[item.key])) continue
    const val = drafts[item.key] ?? ""
    if (item.isSecret && (val === "" || val === "••••••••")) {
      continue
    }
    payload[item.key] = val
  }

  return payload
}

export function getCategorySummary(
  category: RuntimeSettingCategory,
  settings: RuntimeSettingView[],
  drafts: Record<string, string>
): string {
  const read = (key: string): string => {
    if (key in drafts) return drafts[key]
    return settings.find((s) => s.key === key)?.value ?? ""
  }

  switch (category) {
    case "mail":
      return read("MAIL_PROVIDER") === "smtp" ? "SMTP" : "Console"
    case "sms": {
      const provider = read("SMS_PROVIDER")
      if (provider === "twilio") return "Twilio"
      if (provider === "webhook") return "Webhook"
      return "Console"
    }
    case "telegram": {
      const enabledCount = [
        "TELEGRAM_LOGIN_BOT_ENABLED",
        "TELEGRAM_AUDIT_BOT_ENABLED",
      ].filter((k) => read(k) === "true").length
      return `${enabledCount}/2 on`
    }
    case "passwordless": {
      const enabledCount = [
        "PASSWORDLESS_MAGIC_LINK_ENABLED",
        "PASSWORDLESS_EMAIL_OTP_ENABLED",
        "PASSWORDLESS_SMS_OTP_ENABLED",
      ].filter((k) => read(k) === "true").length
      return `${enabledCount}/3 on`
    }
    case "webauthn":
      return read("WEBAUTHN_ENABLED") === "true" ? "On" : "Off"
    case "auth": {
      const access = formatDurationSeconds(read("JWT_ACCESS_TTL")) || "1h"
      const refresh = formatDurationSeconds(read("JWT_REFRESH_TTL")) || "180d"
      return `${access} / ${refresh}`
    }
    case "system":
      return read("MAINTENANCE_MODE") === "true" ? "Maint." : "Normal"
  }
}

export function filterSettingsByQuery(
  settings: RuntimeSettingView[],
  query: string
): RuntimeSettingView[] {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return []
  return settings.filter((item) => {
    const shortLabel = getShortFieldLabel(item).toLowerCase()
    return (
      item.key.toLowerCase().includes(normalized) ||
      item.label.toLowerCase().includes(normalized) ||
      shortLabel.includes(normalized) ||
      item.description.toLowerCase().includes(normalized)
    )
  })
}
