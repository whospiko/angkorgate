import test, { describe } from "node:test"
import assert from "node:assert/strict"
import {
  MAX_VAULT_ACCOUNTS,
  parseAccountVault,
  removeAccountFromVault,
  serializeAccountVault,
  setDefaultAccountInVault,
  toPublicAccountSummaries,
  upsertAccountInVault,
  type AccountVaultState,
} from "./account-vault"

describe("features/auth: account-vault", () => {
  test("upserts multiple accounts, preserves Default badge on first account, and strips refreshToken in public summaries", () => {
    let vault: AccountVaultState = { accounts: [], activeUserId: null }

    vault = upsertAccountInVault(vault, {
      id: "user-1",
      email: "admin@angkorgate.local",
      fullName: "Heng Kakada",
      roles: ["ADMIN"],
      refreshToken: "rt-1",
    })

    vault = upsertAccountInVault(vault, {
      id: "user-2",
      email: "developer@angkorgate.local",
      fullName: "H Kakada",
      roles: ["DEVELOPER"],
      refreshToken: "rt-2",
    })

    assert.equal(vault.activeUserId, "user-2")
    assert.equal(vault.accounts.length, 2)
    assert.equal(vault.accounts.find((a) => a.id === "user-1")?.isDefault, true)
    assert.equal(vault.accounts.find((a) => a.id === "user-2")?.isDefault, false)

    const summaries = toPublicAccountSummaries(vault)
    assert.equal(summaries[0].id, "user-2")
    assert.equal(summaries[0].isActive, true)
    assert.equal(summaries[1].id, "user-1")
    assert.equal(summaries[1].isDefault, true)
    assert.equal("refreshToken" in summaries[0], false)
  })

  test("caps vault at MAX_VAULT_ACCOUNTS without evicting default or newly added account", () => {
    let vault: AccountVaultState = { accounts: [], activeUserId: null }
    for (let i = 1; i <= MAX_VAULT_ACCOUNTS + 2; i++) {
      vault = upsertAccountInVault(vault, {
        id: `u-${i}`,
        email: `user${i}@example.com`,
        roles: ["GUEST"],
        refreshToken: `rt-${i}`,
      })
    }

    assert.equal(vault.accounts.length, MAX_VAULT_ACCOUNTS)
    assert.ok(vault.accounts.some((a) => a.id === "u-1" && a.isDefault))
    assert.ok(vault.accounts.some((a) => a.id === `u-${MAX_VAULT_ACCOUNTS + 2}`))
  })

  test("removes accounts and promotes next remaining account as Default and active", () => {
    let vault: AccountVaultState = { accounts: [], activeUserId: null }
    vault = upsertAccountInVault(vault, {
      id: "u-1",
      email: "one@example.com",
      roles: ["ADMIN"],
      refreshToken: "rt-1",
    })
    vault = upsertAccountInVault(vault, {
      id: "u-2",
      email: "two@example.com",
      roles: ["GUEST"],
      refreshToken: "rt-2",
    })

    vault = setDefaultAccountInVault(vault, "u-2")
    assert.equal(vault.accounts.find((a) => a.id === "u-2")?.isDefault, true)

    const afterRemove = removeAccountFromVault(vault, "u-2")
    assert.equal(afterRemove.removed?.id, "u-2")
    assert.equal(afterRemove.nextActiveAccount?.id, "u-1")
    assert.equal(afterRemove.vault.accounts[0].isDefault, true)
  })

  test("encrypts and decrypts vault with AES-GCM secret and rejects tampered cookies", async () => {
    const secret = "super-secret-vault-key-32-chars!"
    const vault = upsertAccountInVault(
      { accounts: [], activeUserId: null },
      {
        id: "u-enc",
        email: "enc@angkorgate.local",
        fullName: "Encrypted User",
        roles: ["ADMIN"],
        refreshToken: "secret-rt",
      }
    )

    const encoded = await serializeAccountVault(vault, secret)
    assert.ok(encoded.startsWith("v1."))
    assert.equal(encoded.includes("secret-rt"), false)

    const decoded = await parseAccountVault(encoded, secret)
    assert.equal(decoded.accounts.length, 1)
    assert.equal(decoded.accounts[0].refreshToken, "secret-rt")

    const wrongSecret = await parseAccountVault(encoded, "different-secret-key-0000000000")
    assert.equal(wrongSecret.accounts.length, 0)
  })

  test("rejects plaintext j1.* and raw JSON downgrade when secret is configured", async () => {
    const secret = "super-secret-vault-key-32-chars!"
    const plaintextPayload = JSON.stringify({
      accounts: [
        {
          id: "u-forged",
          email: "forged@example.com",
          roles: ["SUPER_ADMIN"],
          refreshToken: "forged-rt",
          isDefault: true,
        },
      ],
      activeUserId: "u-forged",
    })
    const j1Cookie = `j1.${Buffer.from(plaintextPayload).toString("base64url")}`

    const parsedJ1 = await parseAccountVault(j1Cookie, secret)
    assert.equal(parsedJ1.accounts.length, 0)

    const parsedRaw = await parseAccountVault(plaintextPayload, secret)
    assert.equal(parsedRaw.accounts.length, 0)
  })

  test("refuses plaintext vault serialization in production without a secret and rejects j1.*/raw JSON in production even with null secret", async () => {
    const prevNodeEnv = process.env.NODE_ENV
    try {
      ;(process.env as Record<string, string | undefined>).NODE_ENV = "production"
      const vault = upsertAccountInVault(
        { accounts: [], activeUserId: null },
        {
          id: "u-prod",
          email: "prod@example.com",
          roles: ["ADMIN"],
          refreshToken: "rt-prod",
        }
      )
      await assert.rejects(() => serializeAccountVault(vault, null), /secret is required/i)
      await assert.rejects(() => serializeAccountVault(vault, "   "), /secret is required/i)

      const rawJson = JSON.stringify(vault)
      const j1Cookie = `j1.${Buffer.from(rawJson).toString("base64url")}`
      assert.equal((await parseAccountVault(j1Cookie, null)).accounts.length, 0)
      assert.equal((await parseAccountVault(rawJson, null)).accounts.length, 0)
      assert.equal((await parseAccountVault(j1Cookie, "   ")).accounts.length, 0)
    } finally {
      ;(process.env as Record<string, string | undefined>).NODE_ENV = prevNodeEnv
    }
  })
})
