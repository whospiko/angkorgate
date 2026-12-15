import { describe, it } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  BrandLogo,
  DEFAULT_LOGO_URL,
  hasCustomLogoUrl,
  normalizeLogoSize,
  resolveBrandLogoHeight,
  resolveLogoUrl,
} from "./brand-logo"
import {
  DEFAULT_LOGO_SIZE,
  LOGO_SIZE_MAX,
  LOGO_SIZE_MIN,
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

  it("resolves defaults seamlessly and scales proportionally across surfaces", () => {
    assert.equal(resolveBrandLogoHeight(null, "login"), DEFAULT_LOGO_SIZE)
    assert.equal(resolveBrandLogoHeight(DEFAULT_LOGO_SIZE, "login"), DEFAULT_LOGO_SIZE)
    assert.equal(resolveBrandLogoHeight(null, "sidebar"), 32)
    assert.equal(resolveBrandLogoHeight(DEFAULT_LOGO_SIZE, "sidebar"), 32)
    assert.equal(resolveBrandLogoHeight(null, "header"), 32)
    assert.equal(resolveBrandLogoHeight(DEFAULT_LOGO_SIZE, "header"), 32)
    assert.equal(resolveBrandLogoHeight(null, "compact"), 28)
    assert.equal(resolveBrandLogoHeight(DEFAULT_LOGO_SIZE, "compact"), 28)

    // Scaling up keeps login exact while clamping sidebar/header/compact safely
    assert.equal(resolveBrandLogoHeight(120, "login"), 120)
    assert.equal(resolveBrandLogoHeight(160, "login"), 160)
    assert.equal(resolveBrandLogoHeight(160, "sidebar"), 72)
    assert.equal(resolveBrandLogoHeight(160, "header"), 56)
    assert.equal(resolveBrandLogoHeight(160, "compact"), 48)
    assert.equal(resolveBrandLogoHeight(20, "login"), 20)
    assert.equal(resolveBrandLogoHeight(20, "sidebar"), 20)
  })
})

describe("BrandLogo SSR rendering", () => {
  it("renders custom logo with transparent background, object-contain, and chosen height", () => {
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(BrandLogo, {
        logoUrl: "data:image/png;base64,iVBORw0KGgo=",
        logoSize: 88,
        surface: "login",
        alt: "Custom Brand",
      })
    )

    assert.ok(html.includes('data-custom-logo="true"'))
    assert.ok(html.includes('data-logo-size="88"'))
    assert.ok(html.includes("bg-transparent"))
    assert.ok(html.includes("object-contain"))
    assert.ok(html.includes("height:88px"))
    assert.equal(html.includes("bg-primary"), false)
  })
})
