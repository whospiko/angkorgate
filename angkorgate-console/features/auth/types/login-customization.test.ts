import test, { describe } from "node:test"
import assert from "node:assert/strict"
import {
  DEFAULT_STYLE,
  LOGIN_BLOCK_CATALOG,
  LOGIN_BLOCK_IDS,
  SHOWCASE_BLOCK_CATALOG,
  SHOWCASE_BLOCK_IDS,
  getContrastingHexForeground,
  getDefaultTemplateCustomization,
  hasCustomTemplateOverrides,
  isLightHexColor,
  isLoginBlockId,
  isShowcaseBlockId,
  resolveEffectiveCustomization,
  sanitizeHexColor,
} from "./login-customization"
import {
  buildCardSurfaceStyle,
  buildLoginThemeStyle,
} from "../components/login-templates/style-utils"
import { LOGIN_TEMPLATE_IDS } from "./login-templates"

describe("features/auth: login-customization catalog & resolution", () => {
  test("exports complete block and showcase catalogs matching IDs", () => {
    assert.deepStrictEqual(
      LOGIN_BLOCK_CATALOG.map((item) => item.id),
      [...LOGIN_BLOCK_IDS]
    )
    assert.deepStrictEqual(
      SHOWCASE_BLOCK_CATALOG.map((item) => item.id),
      [...SHOWCASE_BLOCK_IDS]
    )
  })

  test("getDefaultTemplateCustomization returns sensible defaults per template", () => {
    const minimal = getDefaultTemplateCustomization("minimal")
    assert.deepStrictEqual(minimal.blockOrder, [
      "org-badge",
      "brand-header",
      "credentials-form",
      "alternative-auth",
      "oauth-providers",
      "legal-footer",
    ])
    assert.deepStrictEqual(minimal.hiddenBlocks, [
      "announcement",
      "security-badges",
    ])
    assert.strictEqual(minimal.style.cardRadius, "sharp")
    assert.strictEqual(minimal.style.cardShadow, "flat")
    assert.strictEqual(minimal.style.cardBlur, "none")
    assert.strictEqual(minimal.style.cardX, 50)
    assert.strictEqual(minimal.style.cardY, 50)
    assert.strictEqual(minimal.copy.showForgotPassword, true)

    for (const templateId of LOGIN_TEMPLATE_IDS) {
      const resolved = getDefaultTemplateCustomization(templateId)
      assert.strictEqual(resolved.style.cardRadius, "sharp")
      assert.strictEqual(resolved.style.cardShadow, "flat")
      assert.strictEqual(resolved.style.cardBlur, "none")
      assert.strictEqual(resolved.style.cardX, 50)
      assert.strictEqual(resolved.style.cardY, 50)
    }

    const glass = getDefaultTemplateCustomization("glass-aurora")
    assert.strictEqual(glass.style.backgroundMode, "aurora")
    assert.strictEqual(glass.style.cardBlur, "none")

    const cyber = getDefaultTemplateCustomization("terminal-cyber")
    assert.strictEqual(cyber.style.cardRadius, "sharp")
    assert.strictEqual(cyber.style.backgroundMode, "grid")

    const bento = getDefaultTemplateCustomization("enterprise-bento")
    assert.strictEqual(bento.splitDirection, "showcase-right")
  })

  test("resolveEffectiveCustomization supports both map and single override objects", () => {
    const fromMap = resolveEffectiveCustomization("minimal", {
      minimal: {
        blockOrder: ["brand-header", "credentials-form", "legal-footer"],
        hiddenBlocks: ["org-badge", "alternative-auth", "oauth-providers", "security-badges", "announcement"],
        style: { accentColor: "#10b981", cardRadius: "pill", buttonStyle: "gradient" },
        copy: { customHeading: "Custom Portal", showForgotPassword: false },
      },
    })

    assert.deepStrictEqual(fromMap.blockOrder, [
      "brand-header",
      "credentials-form",
      "legal-footer",
    ])
    assert.strictEqual(fromMap.style.accentColor, "#10b981")
    assert.strictEqual(fromMap.style.cardRadius, "pill")
    assert.strictEqual(fromMap.style.buttonStyle, "gradient")
    assert.strictEqual(fromMap.copy.customHeading, "Custom Portal")
    assert.strictEqual(fromMap.copy.showForgotPassword, false)

    const fromSingle = resolveEffectiveCustomization("terminal-cyber", {
      hiddenBlocks: ["org-badge"],
      copy: { announcementText: "Scheduled maintenance at 02:00 UTC", announcementTone: "warning" },
    })

    assert.ok(fromSingle.blockOrder.includes("announcement"))
    assert.ok(fromSingle.blockOrder.includes("security-badges"))
    assert.strictEqual(fromSingle.copy.announcementText, "Scheduled maintenance at 02:00 UTC")
    assert.strictEqual(fromSingle.copy.announcementTone, "warning")
  })

  test("sanitizes invalid hex colors, unknown block IDs, and malformed values", () => {
    assert.strictEqual(sanitizeHexColor(" #5865F2 "), "#5865F2")
    assert.strictEqual(sanitizeHexColor("#abc"), "#abc")
    assert.strictEqual(sanitizeHexColor("javascript:alert(1)"), null)
    assert.strictEqual(sanitizeHexColor("red"), null)

    assert.strictEqual(getContrastingHexForeground("#111827"), "#ffffff")
    assert.strictEqual(getContrastingHexForeground("#f8fafc"), "#111827")

    assert.strictEqual(isLoginBlockId("credentials-form"), true)
    assert.strictEqual(isLoginBlockId("bogus-block"), false)
    assert.strictEqual(isShowcaseBlockId("pipeline-card"), true)
    assert.strictEqual(isShowcaseBlockId("bogus-showcase"), false)

    const resolved = resolveEffectiveCustomization("minimal", {
      minimal: {
        // @ts-expect-error testing runtime sanitization against malformed values
        blockOrder: ["credentials-form", "not-a-block", "credentials-form"],
        style: {
          accentColor: "expression(alert(1))",
          // @ts-expect-error testing invalid enum fallback
          cardRadius: "mega-round",
        },
      },
    })
    assert.ok(resolved.blockOrder.includes("credentials-form"))
    assert.strictEqual(
      resolved.blockOrder.filter((id) => id === "credentials-form").length,
      1
    )
    assert.strictEqual(
      (resolved.blockOrder as string[]).includes("not-a-block"),
      false
    )
    assert.strictEqual(resolved.style.accentColor, null)
    assert.strictEqual(resolved.style.cardRadius, "sharp")
  })

  test("hasCustomTemplateOverrides detects configured templates accurately", () => {
    assert.strictEqual(hasCustomTemplateOverrides("minimal", null), false)
    assert.strictEqual(hasCustomTemplateOverrides("minimal", { minimal: {} }), false)
    assert.strictEqual(
      hasCustomTemplateOverrides("minimal", { minimal: { style: { cardWidth: "wide" } } }),
      true
    )
    assert.strictEqual(
      hasCustomTemplateOverrides("glass-aurora", { minimal: { style: { cardWidth: "wide" } } }),
      false
    )
    assert.strictEqual(
      hasCustomTemplateOverrides("minimal", { minimal: { style: { cardX: 50, cardY: 50 } } }),
      false
    )
    assert.strictEqual(
      hasCustomTemplateOverrides("minimal", { minimal: { style: { cardX: null, cardY: null } } }),
      false
    )
    assert.strictEqual(
      hasCustomTemplateOverrides("minimal", { minimal: { style: { cardX: 85 } } }),
      true
    )
    assert.strictEqual(
      hasCustomTemplateOverrides("minimal", { minimal: { style: { cardY: 0 } } }),
      true
    )
  })

  test("resolves and clamps cardX and cardY coordinates safely", () => {
    const exact = resolveEffectiveCustomization("minimal", {
      minimal: { style: { cardX: 0, cardY: 100 } },
    })
    assert.strictEqual(exact.style.cardX, 0)
    assert.strictEqual(exact.style.cardY, 100)

    const clamped = resolveEffectiveCustomization("terminal-cyber", {
      "terminal-cyber": { style: { cardX: -25, cardY: 180 } },
    })
    assert.strictEqual(clamped.style.cardX, 0)
    assert.strictEqual(clamped.style.cardY, 100)

    const fallbacks = resolveEffectiveCustomization("glass-aurora", {
      "glass-aurora": {
        style: {
          cardX: null,
          cardY: Number.NaN,
        },
      },
    })
    assert.strictEqual(fallbacks.style.cardX, 50)
    assert.strictEqual(fallbacks.style.cardY, 50)

    const nonFinite = resolveEffectiveCustomization("split-editorial", {
      "split-editorial": {
        style: {
          cardX: Number.POSITIVE_INFINITY,
          // @ts-expect-error testing runtime fallback for non-numeric cardY
          cardY: "75",
        },
      },
    })
    assert.strictEqual(nonFinite.style.cardX, 50)
    assert.strictEqual(nonFinite.style.cardY, 50)
  })

  test("resolves gradient & card surface colors and adapts contrast CSS variables", () => {
    const resolved = resolveEffectiveCustomization("minimal", {
      minimal: {
        style: {
          backgroundMode: "gradient",
          backgroundColor: "#EFF6FF",
          backgroundSecondaryColor: "#E0E7FF",
          cardBackgroundColor: "#111827",
          cardBlur: "frosted",
        },
      },
    })

    assert.strictEqual(resolved.style.backgroundColor, "#EFF6FF")
    assert.strictEqual(resolved.style.backgroundSecondaryColor, "#E0E7FF")
    assert.strictEqual(resolved.style.cardBackgroundColor, "#111827")

    assert.strictEqual(isLightHexColor("#EFF6FF"), true)
    assert.strictEqual(isLightHexColor("#111827"), false)

    const themeVars = buildLoginThemeStyle(resolved.style) as Record<
      string,
      string
    >
    assert.strictEqual(themeVars.backgroundColor, "#EFF6FF")
    assert.strictEqual(
      themeVars.backgroundImage,
      "linear-gradient(135deg, #EFF6FF 0%, #E0E7FF 100%)"
    )
    assert.strictEqual(themeVars["--foreground"], "#0f172a")
    assert.strictEqual(themeVars["--card"], "#111827")
    assert.strictEqual(themeVars["--card-foreground"], "#ffffff")

    const cardVars = buildCardSurfaceStyle(resolved.style) as Record<
      string,
      string
    >
    assert.strictEqual(cardVars.backgroundColor, "rgba(17, 24, 39, 0.84)")
    assert.strictEqual(cardVars["--foreground"], "#f8fafc")

    assert.strictEqual(buildLoginThemeStyle(DEFAULT_STYLE), undefined)
    assert.strictEqual(buildCardSurfaceStyle(DEFAULT_STYLE), undefined)
  })
})
