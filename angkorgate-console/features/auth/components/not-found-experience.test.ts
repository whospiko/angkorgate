import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import { NotFoundExperienceShell } from "./not-found-experience"
import { resolveEffectiveCustomization } from "../types/login-customization"
import { LOGIN_TEMPLATE_IDS } from "../types/login-templates"

describe("features/auth: NotFoundExperience across all 5 login templates", () => {
  test("renders all 5 templates cleanly with cardX/cardY positioning and custom hex accent", () => {
    for (const templateId of LOGIN_TEMPLATE_IDS) {
      const customization = resolveEffectiveCustomization(templateId, {
        [templateId]: {
          splitDirection: "showcase-right",
          style: {
            accentColor: "#06b6d4",
            cardRadius: "pill",
            buttonStyle: "outline",
            cardX: 85,
            cardY: 20,
          },
        },
      })

      const html = ReactDOMServer.renderToStaticMarkup(
        React.createElement(NotFoundExperienceShell, {
          activeTemplate: templateId,
          customization,
          pathname: "/docs",
          branding: {
            appName: "AngkorGate",
            organizationName: "Phnom Penh Edge",
            supportEmail: "sec@angkorgate.dev",
            footerText: "Zero Trust Gateway",
          },
        })
      )

      assert.ok(
        html.includes(`data-not-found-template="${templateId}"`),
        `expected data-not-found-template="${templateId}"`
      )
      assert.ok(html.includes("--primary:#06b6d4"), `expected accent CSS var on ${templateId}`)
      assert.ok(html.includes("--card-x-left:85"), `expected cardX flex spacer on ${templateId}`)
      assert.ok(html.includes("--card-y-top:20"), `expected cardY flex spacer on ${templateId}`)
      assert.ok(html.includes("/docs"), `expected missing pathname /docs on ${templateId}`)
      assert.ok(html.includes("404"), `expected 404 indicator on ${templateId}`)
      assert.ok(html.includes("Back to Dashboard"), `expected dashboard CTA on ${templateId}`)
    }
  })

  test("renders embedded dashboard 404 card cleanly with active theme style", () => {
    const customization = resolveEffectiveCustomization("terminal-cyber", {
      "terminal-cyber": {
        style: {
          accentColor: "#10b981",
          cardRadius: "sharp",
          buttonStyle: "gradient",
        },
      },
    })

    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(NotFoundExperienceShell, {
        activeTemplate: "terminal-cyber",
        customization,
        pathname: "/settings/unknown",
        embedded: true,
        branding: {
          appName: "AngkorGate",
        },
      })
    )

    assert.ok(html.includes('data-not-found-embedded="true"'))
    assert.ok(html.includes('data-not-found-template="terminal-cyber"'))
    assert.ok(html.includes("--primary:#10b981"))
    assert.ok(html.includes("/settings/unknown"))
  })

  test("renders custom logo on transparent background with configured logoSize and no bg-primary wrapper", () => {
    const customization = resolveEffectiveCustomization("minimal", null)
    const html = ReactDOMServer.renderToStaticMarkup(
      React.createElement(NotFoundExperienceShell, {
        activeTemplate: "minimal",
        customization,
        pathname: "/missing",
        branding: {
          appName: "AngkorGate",
          logoUrl: "https://cdn.example.com/animal.png",
          logoSize: 72,
        },
      })
    )

    assert.ok(html.includes('data-custom-logo="true"'))
    assert.ok(html.includes('data-logo-size="72"'))
    assert.ok(html.includes("height:72px"))
    assert.ok(html.includes("bg-transparent object-contain"))

    const brandMarkMatch = html.match(/<a[^>]*href="\/"[^>]*>[\s\S]*?<\/a>/)
    assert.ok(brandMarkMatch, "expected NotFoundBrandMark anchor")
    assert.ok(brandMarkMatch[0].includes("bg-transparent"))
    assert.equal(brandMarkMatch[0].includes("bg-primary"), false)
  })
})
