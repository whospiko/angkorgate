import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  OidcInteractionError,
  completeOidcInteractionWithToken,
  formatOidcInteractionError,
  isAppAccessDeniedError,
  resolveOidcUrlError,
} from "./oidc-interaction"
import { LoginStatusBanners } from "../components/login-status-banners"

describe("features/auth: OIDC Interaction & App Access Denied handling", () => {
  test("formatOidcInteractionError identifies HTTP 403 APP_ACCESS_DENIED", () => {
    const formatted = formatOidcInteractionError(403, {
      error: "APP_ACCESS_DENIED",
      message: "Your account is not assigned to this application.",
    })
    assert.strictEqual(formatted.isAccessDenied, true)
    assert.strictEqual(formatted.errorCode, "APP_ACCESS_DENIED")
    assert.strictEqual(
      formatted.message,
      "Your account is not assigned to this application."
    )
  })

  test("formatOidcInteractionError does not treat disabled/locked account as app assignment denial", () => {
    const disabled = formatOidcInteractionError(403, { error: "Account disabled" })
    assert.strictEqual(disabled.isAccessDenied, false)
    assert.strictEqual(disabled.message, "Account disabled")

    const locked = formatOidcInteractionError(403, {
      error: "Account locked until 2026-12-17T00:00:00Z",
    })
    assert.strictEqual(locked.isAccessDenied, false)
  })

  test("resolveOidcUrlError formats ?error=access_denied and error_description cleanly", () => {
    const resolved = resolveOidcUrlError(
      "access_denied",
      "Your account is not assigned to clinic."
    )
    assert.ok(resolved)
    assert.strictEqual(resolved.isAccessDenied, true)
    assert.strictEqual(resolved.message, "Your account is not assigned to clinic.")

    const fallback = resolveOidcUrlError("access_denied", null)
    assert.ok(fallback)
    assert.strictEqual(fallback.isAccessDenied, true)
    assert.ok(fallback.message.includes("Access denied"))
  })

  test("completeOidcInteractionWithToken throws OidcInteractionError on 403 APP_ACCESS_DENIED", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          error: "APP_ACCESS_DENIED",
          message: "Your account is not assigned to this application.",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch

    try {
      await assert.rejects(
        () => completeOidcInteractionWithToken("uid-123", "jwt-token"),
        (err: unknown) => {
          assert.ok(err instanceof OidcInteractionError)
          assert.strictEqual(err.statusCode, 403)
          assert.strictEqual(err.errorCode, "APP_ACCESS_DENIED")
          assert.strictEqual(err.isAccessDenied, true)
          assert.strictEqual(isAppAccessDeniedError(err), true)
          return true
        }
      )
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("completeOidcInteractionWithToken resolves redirectTo on 200 OK", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          redirectTo: "/oidc/auth/uid-123",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch

    try {
      const url = await completeOidcInteractionWithToken("uid-123", "jwt-token")
      assert.ok(url.endsWith("/oidc/auth/uid-123"))
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("completeOidcInteractionWithToken rejects untrusted external redirectTo and falls back to /oidc/auth", async () => {
    const originalFetch = globalThis.fetch
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          success: true,
          redirectTo: "https://evil.attacker.com/phish",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch

    try {
      const url = await completeOidcInteractionWithToken("uid-safe", "jwt-token")
      assert.ok(url.endsWith("/oidc/auth/uid-safe"))
      assert.equal(url.includes("evil.attacker.com"), false)
    } finally {
      globalThis.fetch = originalFetch
    }
  })

  test("LoginStatusBanners renders Application Access Denied banner with Switch account button", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(LoginStatusBanners, {
        controller: {
          interactionParam: "uid-456",
          isUnauthorized: false,
          isExpired: false,
          redirectParam: "/dashboard",
          state: null,
          activeErrorMessage: "Your account is not assigned to this application.",
          isAppAccessDenied: true,
          deniedAccountEmail: "staff@clinic.local",
          handleSwitchAccount: () => {},
          setUseDifferentAccount: () => {},
        },
      })
    )

    assert.ok(html.includes("Application Access Denied"))
    assert.ok(html.includes("Your account is not assigned to this application."))
    assert.ok(html.includes("staff@clinic.local"))
    assert.ok(html.includes("Switch account"))
  })
})
