export interface StoredAccountEntry {
  id: string
  email: string | null
  phone?: string | null
  fullName?: string | null
  avatarUrl?: string | null
  roles: string[]
  refreshToken: string
  isDefault: boolean
  addedAt: number
  lastUsedAt: number
}

export interface AccountVaultState {
  accounts: StoredAccountEntry[]
  activeUserId: string | null
}

export interface SignedInAccountSummary {
  id: string
  email: string | null
  phone?: string | null
  fullName?: string | null
  avatarUrl?: string | null
  roles: string[]
  isDefault: boolean
  isActive: boolean
}

export const ACCOUNT_VAULT_COOKIE = "angkorgate_accounts"
export const ACCOUNT_COUNT_COOKIE = "angkorgate_account_count"
export const MAX_VAULT_ACCOUNTS = 6

function getSubtleCrypto(): SubtleCrypto | null {
  if (typeof globalThis !== "undefined" && globalThis.crypto?.subtle) {
    return globalThis.crypto.subtle
  }
  return null
}

function bytesToBase64Url(bytes: Uint8Array): string {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(bytes).toString("base64url")
  }
  let binary = ""
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function base64UrlToBytes(input: string): Uint8Array {
  if (typeof Buffer !== "undefined") {
    return new Uint8Array(Buffer.from(input, "base64url"))
  }
  const padded = input.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (input.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function resolveVaultSecret(): string | null {
  const raw =
    process.env.ACCOUNT_VAULT_SECRET?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    process.env.JWT_ACCESS_SECRET?.trim() ||
    process.env.COOKIE_SECRET?.trim()
  return raw && raw.length >= 16 ? raw : null
}

async function deriveAesGcmKey(secret: string): Promise<CryptoKey | null> {
  const subtle = getSubtleCrypto()
  if (!subtle) return null
  const encoded = new TextEncoder().encode(`angkorgate-account-vault:v1:${secret}`)
  const digest = await subtle.digest("SHA-256", encoded)
  return subtle.importKey("raw", digest, { name: "AES-GCM" }, false, [
    "encrypt",
    "decrypt",
  ])
}

function sanitizeVaultState(raw: unknown): AccountVaultState {
  if (!raw || typeof raw !== "object") {
    return { accounts: [], activeUserId: null }
  }
  const obj = raw as { accounts?: unknown; activeUserId?: unknown }
  const rawList = Array.isArray(obj.accounts) ? obj.accounts : []
  const seen = new Set<string>()
  const accounts: StoredAccountEntry[] = []

  for (const item of rawList) {
    if (!item || typeof item !== "object") continue
    const rec = item as Partial<StoredAccountEntry>
    const id = typeof rec.id === "string" ? rec.id.trim() : ""
    const refreshToken =
      typeof rec.refreshToken === "string" ? rec.refreshToken.trim() : ""
    if (!id || !refreshToken || seen.has(id)) continue
    seen.add(id)
    accounts.push({
      id,
      email: typeof rec.email === "string" ? rec.email : null,
      phone: typeof rec.phone === "string" ? rec.phone : null,
      fullName: typeof rec.fullName === "string" ? rec.fullName : null,
      avatarUrl: typeof rec.avatarUrl === "string" ? rec.avatarUrl : null,
      roles: Array.isArray(rec.roles)
        ? rec.roles.filter((r): r is string => typeof r === "string")
        : [],
      refreshToken,
      isDefault: Boolean(rec.isDefault),
      addedAt: typeof rec.addedAt === "number" ? rec.addedAt : Date.now(),
      lastUsedAt: typeof rec.lastUsedAt === "number" ? rec.lastUsedAt : Date.now(),
    })
  }

  const trimmed = accounts.slice(0, MAX_VAULT_ACCOUNTS)
  if (trimmed.length > 0 && !trimmed.some((a) => a.isDefault)) {
    trimmed[0] = { ...trimmed[0], isDefault: true }
  }

  const activeId =
    typeof obj.activeUserId === "string" &&
    trimmed.some((a) => a.id === obj.activeUserId)
      ? obj.activeUserId
      : trimmed[0]?.id ?? null

  return { accounts: trimmed, activeUserId: activeId }
}

export async function serializeAccountVault(
  vault: AccountVaultState,
  secret: string | null = resolveVaultSecret()
): Promise<string> {
  const clean = sanitizeVaultState(vault)
  const jsonBytes = new TextEncoder().encode(JSON.stringify(clean))
  const normalizedSecret = secret?.trim() || null

  if (normalizedSecret) {
    const key = await deriveAesGcmKey(normalizedSecret)
    const subtle = getSubtleCrypto()
    if (key && subtle && globalThis.crypto?.getRandomValues) {
      const iv = globalThis.crypto.getRandomValues(new Uint8Array(12))
      const encrypted = await subtle.encrypt(
        { name: "AES-GCM", iv: iv as unknown as BufferSource },
        key,
        jsonBytes as unknown as BufferSource
      )
      return `v1.${bytesToBase64Url(iv)}.${bytesToBase64Url(new Uint8Array(encrypted))}`
    }
    if (process.env.NODE_ENV === "production") {
      throw new Error("WebCrypto AES-GCM is required to serialize the account vault in production.")
    }
  } else if (process.env.NODE_ENV === "production") {
    throw new Error(
      "Account vault secret is required in production (set ACCOUNT_VAULT_SECRET, SESSION_SECRET, JWT_ACCESS_SECRET, or COOKIE_SECRET with >= 16 chars)."
    )
  }

  return `j1.${bytesToBase64Url(jsonBytes)}`
}

export async function parseAccountVault(
  rawCookie?: string | null,
  secret: string | null = resolveVaultSecret()
): Promise<AccountVaultState> {
  if (!rawCookie || typeof rawCookie !== "string") {
    return { accounts: [], activeUserId: null }
  }
  const value = rawCookie.trim()
  if (!value) {
    return { accounts: [], activeUserId: null }
  }
  const normalizedSecret = secret?.trim() || null

  try {
    if (value.startsWith("v1.")) {
      const parts = value.split(".")
      if (parts.length !== 3 || !normalizedSecret) {
        return { accounts: [], activeUserId: null }
      }
      const key = await deriveAesGcmKey(normalizedSecret)
      const subtle = getSubtleCrypto()
      if (!key || !subtle) {
        return { accounts: [], activeUserId: null }
      }
      const iv = base64UrlToBytes(parts[1])
      const ciphertext = base64UrlToBytes(parts[2])
      const decrypted = await subtle.decrypt(
        { name: "AES-GCM", iv: iv as unknown as BufferSource },
        key,
        ciphertext as unknown as BufferSource
      )
      const decoded = new TextDecoder().decode(decrypted)
      return sanitizeVaultState(JSON.parse(decoded))
    }

    if (value.startsWith("j1.")) {
      if (normalizedSecret || process.env.NODE_ENV === "production") {
        return { accounts: [], activeUserId: null }
      }
      const decoded = new TextDecoder().decode(base64UrlToBytes(value.slice(3)))
      return sanitizeVaultState(JSON.parse(decoded))
    }

    if (normalizedSecret || process.env.NODE_ENV === "production") {
      return { accounts: [], activeUserId: null }
    }
    return sanitizeVaultState(JSON.parse(value))
  } catch {
    return { accounts: [], activeUserId: null }
  }
}

export interface UpsertVaultAccountInput {
  id: string
  email: string | null
  phone?: string | null
  fullName?: string | null
  avatarUrl?: string | null
  roles?: string[]
  refreshToken: string
}

export function upsertAccountInVault(
  vault: AccountVaultState,
  input: UpsertVaultAccountInput
): AccountVaultState {
  if (!input.id || !input.refreshToken) {
    return sanitizeVaultState(vault)
  }

  const now = Date.now()
  const existing = vault.accounts.find((a) => a.id === input.id)
  const hasAnyDefault = vault.accounts.some((a) => a.isDefault)

  const nextEntry: StoredAccountEntry = {
    id: input.id,
    email: input.email ?? existing?.email ?? null,
    phone: input.phone ?? existing?.phone ?? null,
    fullName: input.fullName ?? existing?.fullName ?? null,
    avatarUrl: input.avatarUrl ?? existing?.avatarUrl ?? null,
    roles: Array.isArray(input.roles) ? input.roles : existing?.roles ?? [],
    refreshToken: input.refreshToken,
    isDefault: existing ? existing.isDefault : !hasAnyDefault,
    addedAt: existing?.addedAt ?? now,
    lastUsedAt: now,
  }

  const others = vault.accounts.filter((a) => a.id !== input.id)
  const combined = [...others, nextEntry]

  while (combined.length > MAX_VAULT_ACCOUNTS) {
    const evictIdx = combined.findIndex(
      (a) => a.id !== input.id && !a.isDefault
    )
    combined.splice(evictIdx >= 0 ? evictIdx : 0, 1)
  }

  // Keep Default first or stable order cleanly synced on sanitize
  return sanitizeVaultState({
    accounts: combined,
    activeUserId: input.id,
  })
}

export function removeAccountFromVault(
  vault: AccountVaultState,
  userId: string
): {
  vault: AccountVaultState
  removed: StoredAccountEntry | null
  nextActiveAccount: StoredAccountEntry | null
} {
  const removed = vault.accounts.find((a) => a.id === userId) ?? null
  const remaining = vault.accounts.filter((a) => a.id !== userId)

  if (remaining.length === 0) {
    return {
      vault: { accounts: [], activeUserId: null },
      removed,
      nextActiveAccount: null,
    }
  }

  if (!remaining.some((a) => a.isDefault)) {
    remaining[0] = { ...remaining[0], isDefault: true }
  }

  let nextActiveId = vault.activeUserId
  if (!nextActiveId || nextActiveId === userId || !remaining.some((a) => a.id === nextActiveId)) {
    const sortedByRecent = [...remaining].sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    nextActiveId = sortedByRecent[0]?.id ?? remaining[0].id
  }

  const clean = sanitizeVaultState({
    accounts: remaining,
    activeUserId: nextActiveId,
  })
  const nextActiveAccount =
    clean.accounts.find((a) => a.id === clean.activeUserId) ?? null

  return { vault: clean, removed, nextActiveAccount }
}

export function setDefaultAccountInVault(
  vault: AccountVaultState,
  userId: string
): AccountVaultState {
  if (!vault.accounts.some((a) => a.id === userId)) {
    return sanitizeVaultState(vault)
  }
  return sanitizeVaultState({
    ...vault,
    accounts: vault.accounts.map((a) => ({
      ...a,
      isDefault: a.id === userId,
    })),
  })
}

export function toPublicAccountSummaries(
  vault: AccountVaultState
): SignedInAccountSummary[] {
  return [...vault.accounts]
    .sort((a, b) => {
      if (a.id === vault.activeUserId) return -1
      if (b.id === vault.activeUserId) return 1
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1
      return b.lastUsedAt - a.lastUsedAt
    })
    .map((a) => ({
      id: a.id,
      email: a.email,
      phone: a.phone ?? null,
      fullName: a.fullName ?? null,
      avatarUrl: a.avatarUrl ?? null,
      roles: a.roles,
      isDefault: a.isDefault,
      isActive: a.id === vault.activeUserId,
    }))
}
