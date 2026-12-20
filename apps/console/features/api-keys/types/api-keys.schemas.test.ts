import { describe, it } from "node:test"
import assert from "node:assert"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { CreateApiKeyInput, ApiKey } from "./api-keys.types"
import {
  buildApiKeyPermissions,
  FALLBACK_RESOURCE_SCHEMAS,
  filterResourceEndpoints,
  getSnippetResourcePath,
  resolveResourceEndpoints,
} from "../lib/api-key-policy"
import { ResourceEndpointsPanel } from "../components/resource-endpoints-panel"

describe("features/api-keys: API Key Types & Logic", () => {
  it("formats key prefix and masked key correctly", () => {
    const rawSecret = "ag_live_7c4e09f83a21b4d6e90218a5bcdef0123456789a"
    const prefix = rawSecret.slice(0, 12)
    const lastFour = rawSecret.slice(-4)
    const masked = `${prefix}••••••••${lastFour}`

    assert.strictEqual(prefix, "ag_live_7c4e")
    assert.strictEqual(lastFour, "789a")
    assert.strictEqual(masked, "ag_live_7c4e••••••••789a")
  })

  it("evaluates granular method permissions for API Key", () => {
    const apiKey: Partial<ApiKey> = {
      allowedResources: ["employees"],
      allowedMethods: {
        employees: ["GET"],
      },
    }

    const isGetEmployeeAllowed = apiKey.allowedMethods?.employees?.includes("GET")
    const isPostEmployeeAllowed = apiKey.allowedMethods?.employees?.includes("POST")

    assert.strictEqual(isGetEmployeeAllowed, true)
    assert.strictEqual(isPostEmployeeAllowed, false)
  })

  it("filters response fields according to projection allowlist", () => {
    const sampleEmployee = {
      id: "123",
      employeeCode: "EMP-0001",
      fullName: "Alice",
      gender: "FEMALE",
      dateOfBirth: "1990-01-01",
      nationalId: "CAM-001",
      phone: "+85512345678",
    }

    const allowedFields = ["employeeCode", "fullName", "gender"]
    const projected: Record<string, any> = {}

    for (const key of Object.keys(sampleEmployee)) {
      if (allowedFields.includes(key)) {
        projected[key] = (sampleEmployee as any)[key]
      }
    }

    assert.deepStrictEqual(projected, {
      employeeCode: "EMP-0001",
      fullName: "Alice",
      gender: "FEMALE",
    })
    assert.strictEqual((projected as Record<string, any>).dateOfBirth, undefined)
    assert.strictEqual((projected as Record<string, any>).nationalId, undefined)
    assert.strictEqual((projected as Record<string, any>).phone, undefined)
  })

  it("derives permissions for both employees and users resources", () => {
    const permissions = buildApiKeyPermissions(["employees", "users"], {
      employees: ["GET", "PUT"],
      users: ["GET", "POST", "DELETE"],
    })

    assert.deepStrictEqual(permissions, [
      "employee:read",
      "employee:write",
      "user:read",
      "user:write",
      "user:delete",
    ])
    assert.strictEqual(
      getSnippetResourcePath(["users"], FALLBACK_RESOURCE_SCHEMAS),
      "/users"
    )
    const empSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "employees")
    assert.ok(empSchema?.supportedMethods.includes("PUT"))
    const empFields = empSchema?.fields.map((f) => f.name) || []
    for (const expectedField of [
      "userId",
      "appCode",
      "employmentType",
      "managerId",
      "positions",
    ]) {
      assert.ok(empFields.includes(expectedField), `missing ${expectedField}`)
    }
  })

  it("resolves, filters, and renders resource API endpoint catalogs cleanly", () => {
    const empSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "employees")!
    const usersSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "users")!

    const empEndpoints = resolveResourceEndpoints(empSchema)
    const userEndpoints = resolveResourceEndpoints(usersSchema)

    assert.ok(empEndpoints.some((e) => e.path === "/employees/by-code/:code" && e.method === "GET"))
    assert.ok(empEndpoints.some((e) => e.path === "/departments" && e.method === "GET"))
    assert.ok(userEndpoints.some((e) => e.path === "/users/invite" && e.method === "POST"))
    assert.ok(userEndpoints.some((e) => e.path === "/users/:id/apps" && e.method === "PUT"))

    const postDepts = filterResourceEndpoints(empEndpoints, "POST", "departments")
    assert.ok(postDepts.length >= 2)
    assert.ok(postDepts.every((e) => e.method === "POST"))

    const html = renderToStaticMarkup(
      React.createElement(ResourceEndpointsPanel, {
        resourceTitle: empSchema.title,
        endpoints: empEndpoints,
        supportedMethods: empSchema.supportedMethods,
        activeMethods: ["GET"],
        isResourceEnabled: true,
      })
    )
    assert.ok(html.includes("/employees/by-code/:code"))
    assert.ok(html.includes("Staff Directory"))
    assert.ok(html.includes("Departments &amp; Titles"))
  })
})
