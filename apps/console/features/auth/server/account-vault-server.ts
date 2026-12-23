import type { NextResponse } from "next/server"
import { apiClient } from "@/lib/api-client"
import { buildAuthCookieOptions, buildClearCookieOptions } from "@/lib/auth-cookies"
import {
  ACCOUNT_COUNT_COOKIE,
  ACCOUNT_VAULT_COOKIE,
  parseAccountVault,
  serializeAccountVault,
  toPublicAccountSummaries,
  upsertAccountInVault,
  type AccountVaultState,
  type SignedInAccountSummary,
} from "../lib/account-vault"
import type { AuthSuccessData, UserSummary } from "../types/auth.schemas"

const DEFAULT_VAULT_MAX_AGE = 7 * 24 * 60 * 60

interface CookieReader {
  get(name: string): { value: string } | undefined
}

interface CookieWriter extends CookieReader {
  set(name: string, value: string, options?: Record<string, unknown>): unknown
  delete(options: { name: string; path?: string; domain?: string }): unknown
}

function parseUserJson(raw?: string): UserSummary | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as Partial<UserSummary>
    if (parsed && typeof parsed.id === "string") {
      return {
        id: parsed.id,
        email: parsed.email ?? null,
        phone: parsed.phone ?? null,
        fullName: parsed.fullName ?? null,
        avatarUrl: parsed.avatarUrl ?? null,
        roles: Array.isArray(parsed.roles) ? parsed.roles : [],
        mustChangePassword: Boolean(parsed.mustChangePassword),
      }
    }
  } catch {
    // Ignore malformed user cookie
  }
  return null
}

/**
 * Reads the persisted multi-account vault and transparently backfills the currently
 * signed-in single-account cookie session if present so upgraded sessions work immediately.
 */
export async function readAccountVault(
  cookieReader: CookieReader
): Promise<AccountVaultState> {
  const rawVault = cookieReader.get(ACCOUNT_VAULT_COOKIE)?.value
  let vault = await parseAccountVault(rawVault)

  const currentUser = parseUserJson(cookieReader.get("angkorgate_user")?.value)
  const currentRefresh = cookieReader.get("angkorgate_refresh_token")?.value

  if (currentUser?.id && currentRefresh) {
    const existing = vault.accounts.find((a) => a.id === currentUser.id)
    if (!existing) {
      vault = upsertAccountInVault(vault, {
        id: currentUser.id,
        email: currentUser.email,
        phone: currentUser.phone,
        fullName: currentUser.fullName,
        avatarUrl: currentUser.avatarUrl,
        roles: currentUser.roles,
        refreshToken: currentRefresh,
      })
    } else if (vault.activeUserId !== currentUser.id) {
      vault = {
        ...vault,
        activeUserId: currentUser.id,
      }
    }
  }

  return vault
}

export async function writeAccountVaultToCookies(
  writer: CookieWriter | NextResponse["cookies"],
  vault: AccountVaultState,
  maxAge = DEFAULT_VAULT_MAX_AGE
): Promise<void> {
  if (vault.accounts.length === 0) {
    const clearOpts = buildClearCookieOptions()
    writer.delete({ name: ACCOUNT_VAULT_COOKIE, ...clearOpts })
    writer.delete({ name: ACCOUNT_COUNT_COOKIE, ...clearOpts })
    return
  }

  const encoded = await serializeAccountVault(vault)
  writer.set(
    ACCOUNT_VAULT_COOKIE,
    encoded,
    buildAuthCookieOptions({ maxAge }) as Record<string, unknown>
  )
  writer.set(
    ACCOUNT_COUNT_COOKIE,
    String(vault.accounts.length),
    buildAuthCookieOptions({ maxAge }) as Record<string, unknown>
  )
}

export async function upsertSessionIntoVault(
  cookieReader: CookieReader,
  cookieWriter: CookieWriter | NextResponse["cookies"],
  session: Pick<AuthSuccessData, "refreshToken" | "user" | "refreshTokenExpiresIn">
): Promise<AccountVaultState> {
  const existingVault = await readAccountVault(cookieReader)
  if (!session.refreshToken || !session.user?.id) {
    return existingVault
  }

  const nextVault = upsertAccountInVault(existingVault, {
    id: session.user.id,
    email: session.user.email ?? null,
    phone: session.user.phone ?? null,
    fullName: session.user.fullName ?? null,
    avatarUrl: session.user.avatarUrl ?? null,
    roles: session.user.roles || [],
    refreshToken: session.refreshToken,
  })

  await writeAccountVaultToCookies(
    cookieWriter,
    nextVault,
    session.refreshTokenExpiresIn || DEFAULT_VAULT_MAX_AGE
  )

  return nextVault
}

export async function getSignedInAccounts(): Promise<SignedInAccountSummary[]> {
  try {
    const { cookies } = await import("next/headers")
    const cookieStore = await cookies()
    let vault = await readAccountVault(cookieStore)

    // Backfill active account if user only has an accessToken cookie without angkorgate_user
    if (vault.accounts.length === 0) {
      const token = cookieStore.get("angkorgate_token")?.value
      const refresh = cookieStore.get("angkorgate_refresh_token")?.value
      if (token) {
        try {
          const me = await apiClient.get<UserSummary>("/auth/me", { token })
          if (me?.id) {
            if (refresh) {
              vault = upsertAccountInVault(vault, {
                id: me.id,
                email: me.email ?? null,
                phone: me.phone ?? null,
                fullName: me.fullName ?? null,
                avatarUrl: me.avatarUrl ?? null,
                roles: me.roles || [],
                refreshToken: refresh,
              })
            } else {
              return [
                {
                  id: me.id,
                  email: me.email ?? null,
                  phone: me.phone ?? null,
                  fullName: me.fullName ?? null,
                  avatarUrl: me.avatarUrl ?? null,
                  roles: me.roles || [],
                  isDefault: true,
                  isActive: true,
                },
              ]
            }
          }
        } catch {
          // Ignore invalid/expired token
        }
      }
    }

    return toPublicAccountSummaries(vault)
  } catch {
    return []
  }
}
