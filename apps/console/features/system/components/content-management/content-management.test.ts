import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import { ContentManagementForm } from "../content-management-form"
import {
  extractContentSnapshot,
  getContentSectionBadge,
  hasContentUnsavedChanges,
  resolveContentSection,
} from "./content-management.helpers"
import type { BrandingConfig } from "../../types/branding.types"
import type { Role } from "@/features/rbac/types/rbac.types"

describe("features/system: ContentManagementForm & Helpers", () => {
  const sampleBranding: BrandingConfig = {
    appName: "AngkorGate",
    appDescription: "Enterprise IAM",
    logoUrl: "https://example.com/logo.svg",
    logoSize: 48,
    sidebarLogoSize: 32,
    faviconUrl: null,
    organizationName: "KrongDevs",
    supportEmail: "support@krongdevs.org",
    footerText: "© 2026 KrongDevs",
    loginTemplate: "split-editorial",
    allowedDashboardRoles: ["SUPER_ADMIN", "ADMIN"],
    allowSelfRegistration: true,
    requireEmailVerificationOnRegister: true,
    defaultRegisterRoles: ["GUEST"],
    enableErpHrModules: true,
    sidebarGroupRoles: {
      identity: ["SUPER_ADMIN", "ADMIN"],
    },
  }

  const sampleRoles: Role[] = [
    {
      id: "r1",
      code: "SUPER_ADMIN",
      name: "Super Administrator",
      description: "Full platform access",
      permissions: ["*"],
      isSystem: true,
    },
    {
      id: "r2",
      code: "ADMIN",
      name: "Administrator",
      description: "Admin access",
      permissions: ["user:read"],
      isSystem: true,
    },
    {
      id: "r3",
      code: "GUEST",
      name: "Guest",
      description: "Self-service portal",
      permissions: [],
      isSystem: true,
    },
  ]

  test("resolveContentSection normalizes section params cleanly", () => {
    assert.equal(resolveContentSection(undefined), "identity")
    assert.equal(resolveContentSection("unknown"), "identity")
    assert.equal(resolveContentSection("APPEARANCE"), "appearance")
    assert.equal(resolveContentSection("LOGIN"), "login")
    assert.equal(resolveContentSection(" access "), "access")
    assert.equal(resolveContentSection("modules"), "modules")
  })

  test("hasContentUnsavedChanges detects edits accurately", () => {
    const saved = extractContentSnapshot(sampleBranding)
    const clean = extractContentSnapshot(sampleBranding)
    assert.equal(hasContentUnsavedChanges(clean, saved), false)

    assert.equal(
      hasContentUnsavedChanges({ ...clean, appName: "KrongGate" }, saved),
      true
    )
    assert.equal(
      hasContentUnsavedChanges({ ...clean, sidebarLogoSize: 40 }, saved),
      true
    )
    assert.equal(
      hasContentUnsavedChanges(
        { ...clean, allowSelfRegistration: false },
        saved
      ),
      true
    )
    assert.equal(
      hasContentUnsavedChanges(
        {
          ...clean,
          sidebarGroupRoles: { identity: ["ADMIN", "SUPER_ADMIN"] },
        },
        saved
      ),
      false
    )
  })

  test("getContentSectionBadge formats live summary badges", () => {
    const snap = extractContentSnapshot(sampleBranding)
    assert.equal(getContentSectionBadge("identity", snap), "Logo set")
    assert.equal(getContentSectionBadge("appearance", snap), "5 Themes · 6 Fonts")
    assert.equal(getContentSectionBadge("login", snap), "Editorial")
    assert.equal(getContentSectionBadge("access", snap), "2 roles · Open")
    assert.equal(getContentSectionBadge("modules", snap), "Pure IAM")
  })

  test("renders each ContentManagementForm section cleanly on SSR while keeping all serialized form inputs", () => {
    const sections = ["identity", "appearance", "login", "access", "modules"] as const
    for (const section of sections) {
      const html = ReactDOMServer.renderToString(
        React.createElement(ContentManagementForm, {
          initialBranding: sampleBranding,
          allRoles: sampleRoles,
          defaultSection: section,
        })
      )
      assert.ok(html.includes('name="appName"'))
      assert.ok(html.includes('name="loginTemplate"'))
      assert.ok(html.includes('name="uiTheme"'))
      assert.ok(html.includes('name="uiFont"'))
      assert.ok(html.includes('name="uiMonoFont"'))
      assert.ok(html.includes('name="colorMode"'))
      assert.ok(html.includes('name="allowedDashboardRoles"'))
      assert.ok(html.includes('name="enableErpHrModules"'))
      assert.ok(html.includes('name="sidebarGroupRoles"'))
      assert.ok(html.includes("Save Changes"))
    }

    const identityHtml = ReactDOMServer.renderToString(
      React.createElement(ContentManagementForm, {
        initialBranding: sampleBranding,
        allRoles: sampleRoles,
        defaultSection: "identity",
      })
    )
    assert.ok(identityHtml.includes("Application Identity"))
    assert.ok(identityHtml.includes("Live Brand Preview"))

    const appearanceHtml = ReactDOMServer.renderToString(
      React.createElement(ContentManagementForm, {
        initialBranding: sampleBranding,
        allRoles: sampleRoles,
        defaultSection: "appearance",
      })
    )
    assert.ok(appearanceHtml.includes("Console Interface Themes"))
    assert.ok(appearanceHtml.includes("Synced Globally"))
    assert.ok(appearanceHtml.includes("Tokyo Night"))
    assert.ok(appearanceHtml.includes("Catppuccin"))
    assert.ok(appearanceHtml.includes("Typography &amp; Font Styles"))
    assert.ok(appearanceHtml.includes("Kantumruy Pro"))
    assert.ok(appearanceHtml.includes("Fira Code"))

    const loginHtml = ReactDOMServer.renderToString(
      React.createElement(ContentManagementForm, {
        initialBranding: sampleBranding,
        allRoles: sampleRoles,
        defaultSection: "login",
      })
    )
    assert.ok(loginHtml.includes("Login Screen Experience"))

    const accessHtml = ReactDOMServer.renderToString(
      React.createElement(ContentManagementForm, {
        initialBranding: sampleBranding,
        allRoles: sampleRoles,
        defaultSection: "access",
      })
    )
    assert.ok(accessHtml.includes("Console Dashboard Access Roles"))
    assert.ok(accessHtml.includes("Self-Registration &amp; Default Roles"))

    const modulesHtml = ReactDOMServer.renderToString(
      React.createElement(ContentManagementForm, {
        initialBranding: sampleBranding,
        allRoles: sampleRoles,
        defaultSection: "modules",
      })
    )
    assert.ok(modulesHtml.includes("Pure IAM Scope"))
    assert.ok(modulesHtml.includes("AngkorHR"))
    assert.ok(modulesHtml.includes("Portal &amp; Sidebar Visibility by Role"))
  })
})
