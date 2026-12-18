import { describe, it } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  BrandLogo,
  DEFAULT_LOGO_URL,
  hasCustomLogoUrl,
  normalizeLogoSize,
  normalizeSidebarLogoSize,
  resolveBrandLogoHeight,
  resolveLogoUrl,
} from "./brand-logo"
import {
  DEFAULT_LOGO_SIZE,
  DEFAULT_SIDEBAR_LOGO_SIZE,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
  SIDEBAR_LOGO_SIZE_MAX,
  SIDEBAR_LOGO_SIZE_MIN,
} from "../types/branding.types"

describe("resolveLogoUrl", () => {
  it("falls back to /logo.jpeg when logoUrl is null, undefined, or empty", () => {
    assert.equal(DEFAULT_LOGO_URL, "/logo.jpeg")
    assert.equal(resolveLogoUrl(null), "/logo.jpeg")
    assert.equal(resolveLogoUrl(undefined), "/logo.jpeg")
    assert.equal(resolveLogoUrl(""), "/logo.jpeg")
    assert.equal(resolveLogoUrl("   "), "/logo.jpeg")
    assert.equal(hasCustomLogoUrl(null), false)
    assert.equal(hasCustomLogoUrl("   "), false)
  })

  it("returns the trimmed CMS-configured logoUrl when provided", () => {
    assert.equal(
      resolveLogoUrl("https://cdn.example.com/custom-logo.png"),
      "https://cdn.example.com/custom-logo.png"
    )
    assert.equal(
      resolveLogoUrl("  https://cdn.example.com/custom-logo.png  "),
      "https://cdn.example.com/custom-logo.png"
    )
    assert.equal(
      resolveLogoUrl("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="),
      "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="
    )
    assert.equal(hasCustomLogoUrl("https://cdn.example.com/custom-logo.png"), true)
  })
})

describe("normalizeLogoSize & resolveBrandLogoHeight", () => {
  it("normalizes valid sizes within 20..160 and returns null when unset", () => {
    assert.equal(normalizeLogoSize(null), null)
    assert.equal(normalizeLogoSize(undefined), null)
    assert.equal(normalizeLogoSize(Number.NaN), null)
    assert.equal(normalizeLogoSize(10), LOGO_SIZE_MIN)
    assert.equal(normalizeLogoSize(20), 20)
    assert.equal(normalizeLogoSize(64.4), 64)
    assert.equal(normalizeLogoSize(160), 160)
    assert.equal(normalizeLogoSize(250), LOGO_SIZE_MAX)
  })

  it("normalizes sidebarLogoSize within 16..80 and returns null when unset", () => {
    assert.equal(normalizeSidebarLogoSize(null), null)
    assert.equal(normalizeSidebarLogoSize(undefined), null)
    assert.equal(normalizeSidebarLogoSize(Number.NaN), null)
    assert.equal(normalizeSidebarLogoSize(8), SIDEBAR_LOGO_SIZE_MIN)
    assert.equal(normalizeSidebarLogoSize(16), 16)
    assert.equal(normalizeSidebarLogoSize(35.6), 36)
    assert.equal(normalizeSidebarLogoSize(80), 80)
    assert.equal(normalizeSidebarLogoSize(120), SIDEBAR_LOGO_SIZE_MAX)
  })

  it("resolves login and sidebar sizes independently without coupling", () => {
    assert.equal(resolveBrandLogoHeight(null, "login", null), DEFAULT_LOGO_SIZE)
    assert.equal(resolveBrandLogoHeight(null, "sidebar", null), DEFAULT_SIDEBAR_LOGO_SIZE)
    assert.equal(resolveBrandLogoHeight(null, "header", null), DEFAULT_SIDEBAR_LOGO_SIZE)
    assert.equal(resolveBrandLogoHeight(null, "compact", null), 28)

    // Changing login size (140px) leaves sidebar at its own explicit size (24px) or default
    assert.equal(resolveBrandLogoHeight(140, "login", 24), 140)
    assert.equal(resolveBrandLogoHeight(140, "sidebar", 24), 24)
    assert.equal(resolveBrandLogoHeight(140, "sidebar", null), DEFAULT_SIDEBAR_LOGO_SIZE)
    assert.equal(resolveBrandLogoHeight(24, "sidebar", 64), 64)
    assert.equal(resolveBrandLogoHeight(24, "header", 80), 56)
    assert.equal(resolveBrandLogoHeight(24, "compact", 60), 48)
    assert.equal(resolveBrandLogoHeight(160, "login", 20), 160)
  })
})

describe("BrandLogo SSR rendering", () => {
  it("renders custom logo on login and sidebar surfaces with independent heights and transparent bg", () => {
    const loginHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BrandLogo, {
        logoUrl: "data:image/png;base64,iVBORw0KGgo=",
        logoSize: 120,
        sidebarLogoSize: 28,
        surface: "login",
        alt: "Custom Brand",
      })
    )

    assert.ok(loginHtml.includes('data-custom-logo="true"'))
    assert.ok(loginHtml.includes('data-logo-size="120"'))
    assert.ok(loginHtml.includes("bg-transparent"))
    assert.ok(loginHtml.includes("object-contain"))
    assert.ok(loginHtml.includes("height:120px"))
    assert.equal(loginHtml.includes("bg-primary"), false)

    const sidebarHtml = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BrandLogo, {
        logoUrl: "data:image/png;base64,iVBORw0KGgo=",
        logoSize: 120,
        sidebarLogoSize: 28,
        surface: "sidebar",
        alt: "Custom Brand",
      })
    )

    assert.ok(sidebarHtml.includes('data-custom-logo="true"'))
    assert.ok(sidebarHtml.includes('data-logo-size="28"'))
    assert.ok(sidebarHtml.includes("height:28px"))
    assert.ok(sidebarHtml.includes("bg-transparent"))
  })
})
