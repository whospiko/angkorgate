import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  DEFAULT_UI_FONT,
  DEFAULT_UI_MONO_FONT,
  UI_FONTS,
  UI_MONO_FONTS,
  getUiFontPreloadScript,
  isUiFontId,
  isUiMonoFontId,
  resolveUiFontId,
  resolveUiMonoFontId,
} from "./ui-fonts"
import { InterfaceFontGallery } from "@/components/interface-font-switcher"
import { InterfaceThemeSwitcher } from "@/components/interface-theme-switcher"

describe("lib/ui-fonts & InterfaceFontGallery", () => {
  test("provides 6 curated UI fonts and 4 monospace fonts", () => {
    assert.equal(UI_FONTS.length, 6)
    assert.deepStrictEqual(
      UI_FONTS.map((f) => f.id),
      [
        "google-sans",
        "inter",
        "geist",
        "plus-jakarta",
        "ibm-plex",
        "kantumruy-pro",
      ]
    )

    assert.equal(UI_MONO_FONTS.length, 4)
    assert.deepStrictEqual(
      UI_MONO_FONTS.map((f) => f.id),
      ["jetbrains-mono", "geist-mono", "fira-code", "ibm-plex-mono"]
    )
  })

  test("validators and resolvers sanitize unknown font IDs safely", () => {
    assert.equal(isUiFontId("inter"), true)
    assert.equal(isUiFontId("kantumruy-pro"), true)
    assert.equal(isUiFontId("comic-sans"), false)
    assert.equal(resolveUiFontId("  geist  "), "geist")
    assert.equal(resolveUiFontId("unknown"), DEFAULT_UI_FONT)
    assert.equal(resolveUiFontId(null), DEFAULT_UI_FONT)

    assert.equal(isUiMonoFontId("fira-code"), true)
    assert.equal(isUiMonoFontId("ibm-plex-mono"), true)
    assert.equal(isUiMonoFontId("courier"), false)
    assert.equal(resolveUiMonoFontId("  geist-mono "), "geist-mono")
    assert.equal(resolveUiMonoFontId("unknown"), DEFAULT_UI_MONO_FONT)
    assert.equal(resolveUiMonoFontId(undefined), DEFAULT_UI_MONO_FONT)
  })

  test("getUiFontPreloadScript includes storage keys and valid font IDs", () => {
    const script = getUiFontPreloadScript()
    assert.ok(script.includes("angkorgate_ui_font"))
    assert.ok(script.includes("angkorgate_ui_mono_font"))
    assert.ok(script.includes("kantumruy-pro"))
    assert.ok(script.includes("ibm-plex-mono"))
    assert.ok(script.includes("data-ui-font") === false)
    assert.ok(script.includes("dataset.uiFont"))
    assert.ok(script.includes("dataset.uiMonoFont"))

    const serverScript = getUiFontPreloadScript("kantumruy-pro", "fira-code")
    assert.ok(serverScript.includes('dataset.uiFont="kantumruy-pro"'))
    assert.ok(serverScript.includes('dataset.uiMonoFont="fira-code"'))
    assert.ok(serverScript.includes('localStorage.setItem("angkorgate_ui_font","kantumruy-pro")'))
    assert.ok(serverScript.includes('localStorage.setItem("angkorgate_ui_mono_font","fira-code")'))
  })

  test("renders InterfaceFontGallery and InterfaceThemeSwitcher cleanly on SSR", () => {
    const galleryHtml = ReactDOMServer.renderToString(
      React.createElement(InterfaceFontGallery)
    )
    assert.ok(galleryHtml.includes("LIVE PREVIEW"))
    assert.ok(galleryHtml.includes("Google Sans"))
    assert.ok(galleryHtml.includes("Inter"))
    assert.ok(galleryHtml.includes("Geist"))
    assert.ok(galleryHtml.includes("Plus Jakarta Sans"))
    assert.ok(galleryHtml.includes("IBM Plex Sans"))
    assert.ok(galleryHtml.includes("Kantumruy Pro"))
    assert.ok(galleryHtml.includes("JetBrains Mono"))
    assert.ok(galleryHtml.includes("Geist Mono"))
    assert.ok(galleryHtml.includes("Fira Code"))
    assert.ok(galleryHtml.includes("IBM Plex Mono"))

    const switcherHtml = ReactDOMServer.renderToString(
      React.createElement(InterfaceThemeSwitcher)
    )
    assert.ok(switcherHtml.includes("Entra Slate"))
  })
})
