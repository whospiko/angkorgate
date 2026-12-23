import assert from "node:assert/strict"
import test, { describe } from "node:test"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { HrAppScopeBadge, HrAppScopeBar } from "./components/hr-app-scope-bar"
import {
  CreateDepartmentSchema,
  CreateEmployeeSchema,
  CreateJobTitleSchema,
  CreatePublicHolidaySchema,
} from "./types/employees.schemas"

describe("features/employees: HR App Scoping Schemas & UI", () => {
  test("Zod schemas accept optional and nullable appCode", () => {
    const emp = CreateEmployeeSchema.parse({
      fullName: "Dr. Sokha",
      appCode: "clinic-app",
    })
    assert.equal(emp.appCode, "clinic-app")

    const dept = CreateDepartmentSchema.parse({
      code: "ORTHO",
      name: "Orthopedics",
      appCode: null,
    })
    assert.equal(dept.appCode, null)

    const jt = CreateJobTitleSchema.parse({
      code: "DOCTOR",
      name: "Doctor",
      appCode: "clinic-app",
    })
    assert.equal(jt.appCode, "clinic-app")

    const hol = CreatePublicHolidaySchema.parse({
      date: "2026-04-14",
      name: "Khmer New Year",
      appCode: null,
    })
    assert.equal(hol.appCode, null)
  })

  test("HrAppScopeBar renders active Scope badge and cross-links", () => {
    const html = renderToStaticMarkup(
      React.createElement(HrAppScopeBar, {
        apps: [
          {
            id: "a1",
            appCode: "clinic-app",
            name: "Clinic Portal",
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
            rbacMode: "CENTRALIZED",
            oauthEnabled: false,
            enabledProviders: [],
            passwordLoginEnabled: true,
            registrationEnabled: true,
            emailVerificationRequired: true,
            allowedRedirectUrls: [],
          },
        ],
        selectedApp: "clinic-app",
        onSelectApp: () => {},
        activeCount: 12,
      })
    )

    assert.match(html, /Scope:/)
    assert.match(html, /Clear scope/)
    assert.match(html, /clinic-app/)
    assert.match(html, /\/users\?app=clinic-app/)
    assert.match(html, /\/rbac\?app=clinic-app/)
    assert.match(html, /\/apps\/clinic-app/)

    const globalHtml = renderToStaticMarkup(
      React.createElement(HrAppScopeBar, {
        apps: [],
        selectedApp: "_global",
        onSelectApp: () => {},
      })
    )
    assert.match(globalHtml, /Shared \/ Global/)
  })

  test("HrAppScopeBadge distinguishes Global vs appCode", () => {
    const globalHtml = renderToStaticMarkup(
      React.createElement(HrAppScopeBadge, { appCode: null })
    )
    const appHtml = renderToStaticMarkup(
      React.createElement(HrAppScopeBadge, { appCode: "hotel-app" })
    )
    assert.match(globalHtml, /Global/)
    assert.match(appHtml, /hotel-app/)
  })
})
