import assert from "node:assert/strict"
import test, { describe } from "node:test"
import React from "react"
import ReactDOMServer from "react-dom/server"
import { AppRouterContext, type AppRouterInstance } from "next/dist/shared/lib/app-router-context.shared-runtime"
import { AppContextProvider } from "./components/app-context"
import { AppContextSwitcher } from "./components/app-context-switcher"
import { resolveEffectiveAppScope, sanitizeActiveAppCode } from "./lib/app-scope"
import type { AppSetting } from "./types/apps.types"

const SAMPLE_APPS: AppSetting[] = [
  {
    id: "app-1",
    appCode: "angkorsmile-uat",
    name: "AngkorSmile UAT",
    validRedirectUris: [],
    validPostLogoutRedirectUris: [],
    webOrigins: [],
    standardFlowEnabled: true,
    implicitFlowEnabled: false,
    directAccessGrantsEnabled: false,
    serviceAccountsEnabled: false,
    requirePkce: true,
    isPublicClient: true,
    requireAppAssignment: true,
    oauthEnabled: false,
    enabledProviders: [],
    passwordLoginEnabled: true,
    registrationEnabled: true,
    emailVerificationRequired: true,
    allowedRedirectUrls: [],
  },
]

describe("features/apps: Global AppContextSwitcher & Scope Helpers", () => {
  test("resolveEffectiveAppScope prioritizes URL param over cookie and defaults to all", () => {
    assert.equal(resolveEffectiveAppScope("clinic-app", "other-app"), "clinic-app")
    assert.equal(resolveEffectiveAppScope(undefined, "angkorsmile-uat"), "angkorsmile-uat")
    assert.equal(resolveEffectiveAppScope("", ""), "all")
    assert.equal(resolveEffectiveAppScope(null, null), "all")
  })

  test("sanitizeActiveAppCode resets unknown app codes when switching workspaces", () => {
    assert.equal(sanitizeActiveAppCode("all", SAMPLE_APPS), "all")
    assert.equal(sanitizeActiveAppCode("_global", SAMPLE_APPS), "_global")
    assert.equal(sanitizeActiveAppCode("angkorsmile-uat", SAMPLE_APPS), "angkorsmile-uat")
    assert.equal(sanitizeActiveAppCode("deleted-or-other-workspace-app", SAMPLE_APPS), "all")
  })

  test("AppContextSwitcher renders active app label cleanly on SSR", () => {
    const mockRouter = {
      back: () => {},
      forward: () => {},
      refresh: () => {},
      push: () => {},
      replace: () => {},
      prefetch: () => {},
    } as unknown as AppRouterInstance

    const htmlAll = ReactDOMServer.renderToString(
      React.createElement(
        AppRouterContext.Provider,
        { value: mockRouter },
        React.createElement(AppContextProvider, {
          initialApps: SAMPLE_APPS,
          initialActiveAppCode: "all",
          children: React.createElement(AppContextSwitcher),
        })
      )
    )
    assert.match(htmlAll, /All Apps/)

    const htmlScoped = ReactDOMServer.renderToString(
      React.createElement(
        AppRouterContext.Provider,
        { value: mockRouter },
        React.createElement(AppContextProvider, {
          initialApps: SAMPLE_APPS,
          initialActiveAppCode: "angkorsmile-uat",
          children: React.createElement(AppContextSwitcher),
        })
      )
    )
    assert.match(htmlScoped, /AngkorSmile UAT/)
  })
})
