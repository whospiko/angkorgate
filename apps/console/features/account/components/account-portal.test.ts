import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  buildAccountSectionHref,
  filterAccountSearchItems,
  resolveAccountSection,
} from "../lib/account-navigation"
import type { UserProfile } from "../types/account.types"
import { AccountHomeView } from "./account-home-view"
import { AccountProfileTab } from "./account-profile-tab"
import { AccountSecurityTab } from "./account-security-tab"
import { AccountLinkedTab } from "./account-linked-tab"

const MOCK_PROFILE: UserProfile = {
  id: "usr-12345678-abcd",
  email: "dara@angkorgate.local",
  phone: "+85512345678",
  fullName: "Dara Sok",
  avatarUrl: null,
  roles: ["ADMIN"],
  permissions: ["user:read", "app:read"],
  isEmailVerified: true,
  isPhoneVerified: false,
  mfaEnabled: true,
  passkeysCount: 2,
  createdAt: "2026-12-01T00:00:00.000Z",
  employee: null,
}

describe("features/account: Google Account-style Navigation & Views", () => {
  test("resolveAccountSection normalizes valid tabs and defaults to home", () => {
    assert.equal(resolveAccountSection(null), "home")
    assert.equal(resolveAccountSection("unknown"), "home")
    assert.equal(resolveAccountSection("PROFILE"), "profile")
    assert.equal(resolveAccountSection("security"), "security")
    assert.equal(resolveAccountSection("sessions"), "sessions")
    assert.equal(resolveAccountSection("linked"), "linked")
    assert.equal(resolveAccountSection("workspace"), "workspace")
  })

  test("buildAccountSectionHref omits query param for home", () => {
    assert.equal(buildAccountSectionHref("home"), "/account")
    assert.equal(buildAccountSectionHref("profile"), "/account?tab=profile")
    assert.equal(buildAccountSectionHref("linked"), "/account?tab=linked")
  })

  test("filterAccountSearchItems filters settings and respects employee linkage", () => {
    const withoutEmp = filterAccountSearchItems("attendance", false)
    assert.equal(withoutEmp.length, 0)

    const withEmp = filterAccountSearchItems("attendance", true)
    assert.equal(withEmp.length, 1)
    assert.equal(withEmp[0].section, "workspace")

    const totpMatches = filterAccountSearchItems("2fa", false)
    assert.ok(totpMatches.some((item) => item.id === "totp-mfa"))
  })

  test("AccountHomeView renders centered welcome hero and summary cards on SSR", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(AccountHomeView, {
        profile: MOCK_PROFILE,
        mfaStatus: {
          isEnabled: true,
          enabledAt: null,
          lastUsedAt: null,
          remainingBackupCodes: 8,
        },
        linkedOAuth: {
          accounts: [
            {
              provider: "google",
              email: "dara@gmail.com",
              linkedAt: "2026-12-10T00:00:00.000Z",
              lastLoginAt: null,
            },
          ],
          availableProviders: [{ code: "google", name: "Google" }],
        },
        sessionsCount: 3,
        onNavigate: () => {},
      })
    )
    const plainHtml = html.replace(/<!-- -->/g, "")
    assert.ok(plainHtml.includes("Welcome, Dara Sok"))
    assert.ok(plainHtml.includes("Personal info &amp; privacy"))
    assert.ok(plainHtml.includes("Security &amp; sign-in"))
    assert.ok(plainHtml.includes("3 ACTIVE"))
  })

  test("AccountProfileTab renders grouped Google Account-style Basic & Contact info rows", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(AccountProfileTab, {
        profile: MOCK_PROFILE,
        initialPendingEmail: { pending: false },
      })
    )
    assert.ok(html.includes("Basic info"))
    assert.ok(html.includes("Contact info"))
    assert.ok(html.includes("Profile picture"))
    assert.ok(html.includes("Dara Sok"))
    assert.ok(html.includes("dara@angkorgate.local"))
  })

  test("AccountSecurityTab renders sign-in rows, TOTP status, and PasskeyManager", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(AccountSecurityTab, {
        profile: MOCK_PROFILE,
        initialMfaStatus: {
          isEnabled: true,
          enabledAt: null,
          lastUsedAt: null,
          remainingBackupCodes: 6,
        },
      })
    )
    assert.ok(html.includes("How you sign in to AngkorGate"))
    assert.ok(html.includes("2-Step Verification"))
    assert.ok(html.includes("ENABLED"))
    assert.ok(html.includes("6 emergency backup codes remaining"))
  })

  test("AccountLinkedTab renders connected and available OAuth providers", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(AccountLinkedTab, {
        initialData: {
          accounts: [
            {
              provider: "github",
              email: "dara@github.com",
              linkedAt: "2026-12-10T00:00:00.000Z",
              lastLoginAt: null,
            },
          ],
          availableProviders: [
            { code: "github", name: "GitHub" },
            { code: "google", name: "Google" },
          ],
        },
      })
    )
    const plainHtml = html.replace(/<!-- -->/g, "")
    assert.ok(plainHtml.includes("Connected Social Identities"))
    assert.ok(plainHtml.includes("dara@github.com"))
    assert.ok(plainHtml.includes("Link Google"))
  })
})
