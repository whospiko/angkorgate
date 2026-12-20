import { describe, it } from "node:test"
import assert from "node:assert"
import React from "react"
import { renderToStaticMarkup } from "react-dom/server"
import type { CreateApiKeyInput, ApiKey } from "./api-keys.types"
import {
  buildApiKeyPermissions,
  buildEffectiveAllowedMethods,
  DEFAULT_RESOURCE_PROJECTIONS,
  deriveAllowedMethodsFromEndpoints,
  FALLBACK_RESOURCE_SCHEMAS,
  filterResourceEndpoints,
  getSnippetResourcePath,
  groupResourceEndpoints,
  resolveResourceEndpoints,
  toggleEndpointGroup,
  toggleSingleEndpoint,
} from "../lib/api-key-policy"
import { EndpointScopeSelector } from "../components/endpoint-scope-selector"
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

  it("derives permissions for employees, users, roles, and permissions resources", () => {
    const permissions = buildApiKeyPermissions(
      ["employees", "users", "roles", "permissions"],
      {
        employees: ["GET", "PUT"],
        users: ["GET", "POST", "DELETE"],
        roles: ["GET", "POST"],
        permissions: ["GET", "DELETE"],
      }
    )

    assert.deepStrictEqual(permissions, [
      "employee:read",
      "employee:write",
      "user:read",
      "user:write",
      "user:delete",
      "role:read",
      "role:write",
      "permission:read",
      "permission:write",
    ])
    assert.strictEqual(
      getSnippetResourcePath(["users"], FALLBACK_RESOURCE_SCHEMAS),
      "/users"
    )
    assert.strictEqual(
      getSnippetResourcePath(["roles"], FALLBACK_RESOURCE_SCHEMAS),
      "/rbac/roles"
    )
    assert.strictEqual(
      getSnippetResourcePath(["permissions"], FALLBACK_RESOURCE_SCHEMAS),
      "/rbac/permissions"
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

    const rolesSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "roles")
    const permsSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "permissions")
    assert.ok(rolesSchema && resolveResourceEndpoints(rolesSchema).some((e) => e.path === "/rbac/roles/assign" && e.method === "POST"))
    assert.ok(permsSchema && resolveResourceEndpoints(permsSchema).some((e) => e.path === "/rbac/export" && e.method === "GET"))
    assert.ok(DEFAULT_RESOURCE_PROJECTIONS.roles.includes("code"))
    assert.ok(DEFAULT_RESOURCE_PROJECTIONS.permissions.includes("code"))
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

  it("supports group-level and endpoint-level granular scope selection", () => {
    const empSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "employees")!
    const empEndpoints = resolveResourceEndpoints(empSchema)
    const groups = groupResourceEndpoints(empEndpoints)
    const staffDirectory = groups.find(([g]) => g === "Staff Directory")?.[1] ?? []
    assert.ok(staffDirectory.length > 0)

    const staffOnly = toggleEndpointGroup([], staffDirectory, true)
    assert.strictEqual(staffOnly.length, staffDirectory.length)
    assert.ok(staffOnly.some((s) => s === "GET /employees"))
    assert.ok(!staffOnly.some((s) => s.includes("/attendance-policies")))

    const toggledOffOne = toggleSingleEndpoint(staffOnly, "DELETE /employees/:id")
    assert.strictEqual(toggledOffOne.length, staffDirectory.length - 1)

    const derivedMethods = deriveAllowedMethodsFromEndpoints([
      "GET /employees",
      "POST /employees",
    ])
    assert.deepStrictEqual(derivedMethods, ["GET", "POST"])

    const effectiveMethods = buildEffectiveAllowedMethods(
      ["employees"],
      { employees: ["GET", "POST", "PATCH", "DELETE"] },
      { employees: ["GET /employees", "GET /employees/:id"] }
    )
    assert.deepStrictEqual(effectiveMethods, { employees: ["GET"] })

    const selectorHtml = renderToStaticMarkup(
      React.createElement(EndpointScopeSelector, {
        resourceTitle: empSchema.title,
        endpoints: empEndpoints,
        supportedMethods: empSchema.supportedMethods,
        selectedEndpoints: ["GET /employees", "GET /employees/by-code/:code"],
        onChange: () => {},
      })
    )
    assert.ok(selectorHtml.includes("2 / "))
    assert.ok(selectorHtml.includes("Staff Directory"))
    assert.ok(selectorHtml.includes("/employees/by-code/:code"))
  })
})
