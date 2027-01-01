import test, { describe } from "node:test"
import assert from "node:assert/strict"
import {
  buildKeycloakExportJson,
  getAppDetailHref,
  matchesRedirectUriPattern,
  mergeUniqueUris,
  parseUriTokens,
  resolveAppSettingsSection,
  resolveClientDetailTab,
  resolveFlowPreset,
  tryExtractOrigin,
} from "./client-detail.helpers"

describe("features/apps: client-detail.helpers", () => {
  test("resolveClientDetailTab accepts valid tabs and defaults to settings", () => {
    assert.strictEqual(resolveClientDetailTab("users"), "users")
    assert.strictEqual(resolveClientDetailTab("rbac"), "rbac")
    assert.strictEqual(resolveClientDetailTab("credentials"), "credentials")
    assert.strictEqual(resolveClientDetailTab("scopes"), "scopes")
    assert.strictEqual(resolveClientDetailTab("quickstart"), "quickstart")
    assert.strictEqual(resolveClientDetailTab("simulator"), "simulator")
    assert.strictEqual(resolveClientDetailTab("export"), "export")
    assert.strictEqual(resolveClientDetailTab("unknown"), "settings")
    assert.strictEqual(resolveClientDetailTab(null), "settings")
    assert.strictEqual(resolveClientDetailTab(undefined), "settings")
  })

  test("getAppDetailHref encodes appCode and omits default settings tab query", () => {
    assert.strictEqual(getAppDetailHref("cs-short-course"), "/apps/cs-short-course")
    assert.strictEqual(getAppDetailHref("cs-short-course", "settings"), "/apps/cs-short-course")
    assert.strictEqual(getAppDetailHref("cs-short-course", "users"), "/apps/cs-short-course?tab=users")
    assert.strictEqual(getAppDetailHref("cs-short-course", "rbac"), "/apps/cs-short-course?tab=rbac")
    assert.strictEqual(getAppDetailHref("app code/1", "scopes"), "/apps/app%20code%2F1?tab=scopes")
  })

  test("parseUriTokens and mergeUniqueUris split and deduplicate entries", () => {
    const parsed = parseUriTokens("https://a.test/cb,\nhttps://b.test/cb  https://a.test/cb")
    assert.deepStrictEqual(parsed, ["https://a.test/cb", "https://b.test/cb", "https://a.test/cb"])
    assert.deepStrictEqual(
      mergeUniqueUris(["https://a.test/cb"], parsed),
      ["https://a.test/cb", "https://b.test/cb"]
    )
  })

  test("tryExtractOrigin extracts valid origin or returns null", () => {
    assert.strictEqual(tryExtractOrigin("http://localhost:3001/dashboard"), "http://localhost:3001")
    assert.strictEqual(tryExtractOrigin("not a url"), null)
    assert.strictEqual(tryExtractOrigin(""), null)
  })

  test("matchesRedirectUriPattern supports exact and /* wildcard patterns", () => {
    const patterns = ["https://clinic.example.com/callback", "http://localhost:3001/*"]
    assert.deepStrictEqual(
      matchesRedirectUriPattern(patterns, "https://clinic.example.com/callback"),
      { match: true, pattern: "https://clinic.example.com/callback" }
    )
    assert.deepStrictEqual(
      matchesRedirectUriPattern(patterns, "http://localhost:3001/auth/cb"),
      { match: true, pattern: "http://localhost:3001/*" }
    )
    assert.deepStrictEqual(
      matchesRedirectUriPattern(patterns, "https://evil.example.com/callback"),
      { match: false, pattern: undefined }
    )
  })

  test("buildKeycloakExportJson maps client configuration cleanly", () => {
    const exported = buildKeycloakExportJson({
      appCode: "cs-short-course",
      name: "cs short course",
      description: "",
      rootUrl: "http://localhost:3001",
      homeUrl: "http://localhost:3001/dashboard",
      validRedirectUris: ["http://localhost:3001/callback"],
      webOrigins: ["http://localhost:3001"],
      isPublicClient: false,
      standardFlowEnabled: true,
      directAccessGrantsEnabled: false,
      serviceAccountsEnabled: false,
    })
    assert.deepStrictEqual(exported, {
      clientId: "cs-short-course",
      name: "cs short course",
      description: undefined,
      rootUrl: "http://localhost:3001",
      baseUrl: "http://localhost:3001/dashboard",
      redirectUris: ["http://localhost:3001/callback"],
      webOrigins: ["http://localhost:3001"],
      publicClient: false,
      standardFlowEnabled: true,
      directAccessGrantsEnabled: false,
      serviceAccountsEnabled: false,
    })
  })

  test("resolveAppSettingsSection validates section ids and defaults to overview", () => {
    assert.strictEqual(resolveAppSettingsSection("urls"), "urls")
    assert.strictEqual(resolveAppSettingsSection("flows"), "flows")
    assert.strictEqual(resolveAppSettingsSection("registration"), "registration")
    assert.strictEqual(resolveAppSettingsSection("danger"), "danger")
    assert.strictEqual(resolveAppSettingsSection("invalid"), "overview")
    assert.strictEqual(resolveAppSettingsSection(null), "overview")
  })

  test("resolveFlowPreset detects spa, confidential, m2m, and custom configs", () => {
    assert.strictEqual(
      resolveFlowPreset({
        isPublicClient: true,
        standardFlowEnabled: true,
        requirePkce: true,
        directAccessGrantsEnabled: false,
        serviceAccountsEnabled: false,
      }),
      "spa"
    )
    assert.strictEqual(
      resolveFlowPreset({
        isPublicClient: false,
        standardFlowEnabled: true,
        requirePkce: true,
        directAccessGrantsEnabled: false,
        serviceAccountsEnabled: false,
      }),
      "confidential"
    )
    assert.strictEqual(
      resolveFlowPreset({
        isPublicClient: false,
        standardFlowEnabled: false,
        requirePkce: false,
        directAccessGrantsEnabled: false,
        serviceAccountsEnabled: true,
      }),
      "m2m"
    )
    assert.strictEqual(
      resolveFlowPreset({
        isPublicClient: false,
        standardFlowEnabled: true,
        requirePkce: false,
        directAccessGrantsEnabled: true,
        serviceAccountsEnabled: true,
      }),
      "custom"
    )
  })
})
