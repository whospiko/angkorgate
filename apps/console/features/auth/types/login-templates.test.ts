import test, { describe } from "node:test"
import assert from "node:assert/strict"
import {
  LOGIN_TEMPLATE_IDS,
  LOGIN_TEMPLATES,
  isLoginTemplateId,
  resolveLoginTemplate,
} from "./login-templates"

describe("features/auth: login-templates metadata & resolution", () => {
  test("defines all 5 expected login template IDs and metadata entries", () => {
    assert.deepStrictEqual(LOGIN_TEMPLATE_IDS, [
      "minimal",
      "split-editorial",
      "glass-aurora",
      "enterprise-bento",
      "terminal-cyber",
    ])
    assert.strictEqual(LOGIN_TEMPLATES.length, 5)
    assert.deepStrictEqual(
      LOGIN_TEMPLATES.map((t) => t.id),
      [...LOGIN_TEMPLATE_IDS]
    )
    for (const meta of LOGIN_TEMPLATES) {
      assert.ok(meta.name.length > 0)
      assert.ok(meta.description.length > 0)
      assert.ok(meta.tags.length > 0)
    }
  })

  test("isLoginTemplateId validates known IDs and rejects invalid values", () => {
    for (const id of LOGIN_TEMPLATE_IDS) {
      assert.strictEqual(isLoginTemplateId(id), true)
    }
    for (const bad of ["", "classic", "MINIMAL", null, undefined, 123, {}]) {
      assert.strictEqual(isLoginTemplateId(bad), false)
    }
  })

  test("resolveLoginTemplate follows strict precedence order", () => {
    // 1. propTemplate wins over everything else
    assert.strictEqual(
      resolveLoginTemplate({
        propTemplate: "terminal-cyber",
        searchParamTemplate: "glass-aurora",
        brandingTemplate: "split-editorial",
        envTemplate: "enterprise-bento",
      }),
      "terminal-cyber"
    )

    // 2. searchParamTemplate wins when propTemplate is absent or invalid
    assert.strictEqual(
      resolveLoginTemplate({
        propTemplate: "non-existent",
        searchParamTemplate: "glass-aurora",
        brandingTemplate: "split-editorial",
        envTemplate: "enterprise-bento",
      }),
      "glass-aurora"
    )

    // 3. brandingTemplate wins when prop and searchParam are absent/invalid
    assert.strictEqual(
      resolveLoginTemplate({
        propTemplate: null,
        searchParamTemplate: "invalid",
        brandingTemplate: "split-editorial",
        envTemplate: "enterprise-bento",
      }),
      "split-editorial"
    )

    // 4. envTemplate wins when prop, searchParam, and branding are absent/invalid
    assert.strictEqual(
      resolveLoginTemplate({
        propTemplate: undefined,
        searchParamTemplate: "",
        brandingTemplate: "unknown",
        envTemplate: "enterprise-bento",
      }),
      "enterprise-bento"
    )

    // 5. Fallback to "minimal" when all inputs are missing or invalid
    assert.strictEqual(
      resolveLoginTemplate({
        propTemplate: "",
        searchParamTemplate: null,
        brandingTemplate: "bogus",
        envTemplate: "also-bogus",
      }),
      "minimal"
    )
    assert.strictEqual(resolveLoginTemplate({}), "minimal")
  })

  test("resolveLoginTemplate trims whitespace around valid IDs", () => {
    assert.strictEqual(
      resolveLoginTemplate({ searchParamTemplate: "  split-editorial  " }),
      "split-editorial"
    )
  })
})
