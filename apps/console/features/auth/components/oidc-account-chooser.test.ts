import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import { OidcAccountChooser } from "./oidc-account-chooser"
import type { SignedInAccountSummary } from "../lib/account-vault"

describe("features/auth: OidcAccountChooser", () => {
  const sampleAccounts: SignedInAccountSummary[] = [
    {
      id: "u-1",
      email: "heng.kakada.101@gmail.com",
      fullName: "H Kakada",
      avatarUrl: null,
      roles: ["ADMIN"],
      isDefault: false,
      isActive: true,
    },
    {
      id: "u-2",
      email: "hengkakada899@gmail.com",
      fullName: "Heng Kakada",
      avatarUrl: null,
      roles: ["GUEST"],
      isDefault: true,
      isActive: false,
    },
  ]

  test("renders Google-style Choose an account list with Default badge and Use another account", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(OidcAccountChooser, {
        appName: "AngkorGate",
        targetAppName: "Clinic Portal",
        targetAppCode: "clinic-prod",
        accounts: sampleAccounts,
        selectedAccountId: null,
        loading: false,
        onSelectAccount: () => {},
        onUseAnotherAccount: () => {},
      })
    )
    const plain = html.replace(/<!-- -->/g, "")
    assert.ok(plain.includes("Choose an account"))
    assert.ok(plain.includes("Clinic Portal"))
    assert.ok(plain.includes("heng.kakada.101@gmail.com"))
    assert.ok(plain.includes("hengkakada899@gmail.com"))
    assert.ok(plain.includes("Default"))
    assert.ok(plain.includes("Use another account"))
  })

  test("shows APP_ACCESS_DENIED alert while keeping remaining accounts selectable", () => {
    const html = ReactDOMServer.renderToString(
      React.createElement(OidcAccountChooser, {
        appName: "AngkorGate",
        targetAppName: "Clinic Portal",
        accounts: sampleAccounts,
        selectedAccountId: null,
        loading: false,
        errorMessage: "Your account is not assigned to this application.",
        isAppAccessDenied: true,
        deniedAccountEmail: "hengkakada899@gmail.com",
        onSelectAccount: () => {},
        onUseAnotherAccount: () => {},
      })
    )
    const plain = html.replace(/<!-- -->/g, "")
    assert.ok(plain.includes("Application Access Restricted"))
    assert.ok(plain.includes("hengkakada899@gmail.com is not assigned"))
    assert.ok(plain.includes("heng.kakada.101@gmail.com"))
  })
})
