import test, { describe } from "node:test"
import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import React from "react"
import ReactDOMServer from "react-dom/server"
import {
  DEFAULT_UI_THEME,
  UI_THEMES,
  getColorModePreloadScript,
  getUiThemePreloadScript,
  isColorModeId,
  isUiThemeId,
  resolveColorModeId,
  resolveUiThemeId,
} from "./ui-themes"
import {
  InterfaceThemeGallery,
  InterfaceThemeSwitcher,
} from "@/components/interface-theme-switcher"

describe("lib/ui-themes & InterfaceThemeSwitcher", () => {
  test("provides 5 curated themes including Entra Slate and 4 modern presets", () => {
    assert.equal(UI_THEMES.length, 5)
    assert.deepStrictEqual(
      UI_THEMES.map((t) => t.id),
      [
        "entra-slate",
        "linear-midnight",
        "tokyo-night",
        "catppuccin",
        "supabase-emerald",
      ]
    )
  })

  test("isUiThemeId and resolveUiThemeId validate theme IDs safely", () => {
    assert.equal(isUiThemeId("tokyo-night"), true)
    assert.equal(isUiThemeId("catppuccin"), true)
    assert.equal(isUiThemeId("unknown-theme"), false)
    assert.equal(resolveUiThemeId("  linear-midnight  "), "linear-midnight")
    assert.equal(resolveUiThemeId("invalid"), DEFAULT_UI_THEME)
    assert.equal(resolveUiThemeId(null), DEFAULT_UI_THEME)
  })

  test("getUiThemePreloadScript includes storage key and valid theme IDs", () => {
    const script = getUiThemePreloadScript()
    assert.ok(script.includes("angkorgate_ui_theme"))
    assert.ok(script.includes("tokyo-night"))
    assert.ok(script.includes("catppuccin"))

    const serverScript = getUiThemePreloadScript("catppuccin")
    assert.ok(serverScript.includes('dataset.uiTheme="catppuccin"'))
    assert.ok(serverScript.includes('localStorage.setItem("angkorgate_ui_theme","catppuccin")'))
  })

  test("color mode helpers validate and generate authoritative preload script", () => {
    assert.equal(isColorModeId("light"), true)
    assert.equal(isColorModeId("dark"), true)
    assert.equal(isColorModeId("system"), true)
    assert.equal(isColorModeId("purple"), false)
    assert.equal(resolveColorModeId("  LIGHT "), "light")
    assert.equal(resolveColorModeId("invalid"), "dark")

    const modeScript = getColorModePreloadScript("light")
    assert.ok(modeScript.includes('var m="light"'))
    assert.ok(modeScript.includes('localStorage.setItem("theme",m)'))
    assert.ok(modeScript.includes("prefers-color-scheme: dark"))
  })

  test("renders InterfaceThemeSwitcher and InterfaceThemeGallery cleanly on SSR", () => {
    const switcherHtml = ReactDOMServer.renderToString(
      React.createElement(InterfaceThemeSwitcher)
    )
    assert.ok(switcherHtml.includes("Entra Slate"))

    const galleryHtml = ReactDOMServer.renderToString(
      React.createElement(InterfaceThemeGallery)
    )
    assert.ok(galleryHtml.includes("Entra Slate"))
    assert.ok(galleryHtml.includes("Linear Midnight"))
    assert.ok(galleryHtml.includes("Tokyo Night"))
    assert.ok(galleryHtml.includes("Catppuccin"))
    assert.ok(galleryHtml.includes("Supabase Emerald"))
  })

  test("ThemeProvider does not re-run initial server sync when next-themes recreates setTheme", () => {
    const providerSource = fs.readFileSync(
      path.resolve(process.cwd(), "components/theme-provider.tsx"),
      "utf8"
    )
    // next-themes recreates `setTheme` whenever its internal `theme` state changes.
    // Putting `setTheme` in the server-sync useEffect dependency array immediately reverts user clicks.
    assert.ok(providerSource.includes("const setThemeRef = React.useRef(setTheme)"))
    assert.equal(
      providerSource.includes("[normalizedInitial, setTheme]"),
      false
    )
    assert.equal(
      /setAppearance\(normalizedInitial\)[\s\S]{0,120}\[normalizedInitial,\s*setTheme\]/.test(
        providerSource
      ),
      false
    )
    assert.ok(providerSource.includes("}, [normalizedInitial])"))
  })
})
