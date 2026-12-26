import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import { MfaVerificationForm } from "./mfa-verification-form"

describe("features/auth: MfaVerificationForm", () => {
  test("renders 2-Step Verification form with email, backup code hint, and no password field", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(MfaVerificationForm, {
        email: "admin@angkorgate.local",
        backupCodesRemaining: 10,
        code: "",
        onCodeChange: () => {},
        loading: false,
        onSubmit: () => {},
        onCancel: () => {},
      })
    )
    assert.ok(html.includes("2-Step Verification Required"))
    assert.ok(html.includes("admin@angkorgate.local"))
    assert.ok(/10.*emergency backup code\(s\) remaining/.test(html))
    assert.ok(html.includes("Verify &amp; Sign In"))
    assert.ok(html.includes("Back to sign in"))
    assert.equal(html.includes('type="password"'), false)
  })
})
