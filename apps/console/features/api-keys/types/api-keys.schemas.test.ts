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
      allowedResources: ["users"],
      allowedMethods: {
        users: ["GET"],
      },
    }

    const isGetUserAllowed = apiKey.allowedMethods?.users?.includes("GET")
    const isPostUserAllowed = apiKey.allowedMethods?.users?.includes("POST")

    assert.strictEqual(isGetUserAllowed, true)
    assert.strictEqual(isPostUserAllowed, false)
  })

  it("filters response fields according to projection allowlist", () => {
    const sampleUser = {
      id: "123",
      email: "alice@angkorgate.local",
      fullName: "Alice",
      isActive: true,
      phone: "+85512345678",
      failedAttempts: 0,
    }

    const allowedFields = ["id", "fullName", "isActive"]
    const projected: Record<string, any> = {}

    for (const key of Object.keys(sampleUser)) {
      if (allowedFields.includes(key)) {
        projected[key] = (sampleUser as any)[key]
      }
    }

    assert.deepStrictEqual(projected, {
      id: "123",
      fullName: "Alice",
      isActive: true,
    })
    assert.strictEqual((projected as Record<string, any>).email, undefined)
    assert.strictEqual((projected as Record<string, any>).phone, undefined)
    assert.strictEqual((projected as Record<string, any>).failedAttempts, undefined)
  })

  it("derives permissions for pure IAM users, roles, and permissions resources", () => {
    const permissions = buildApiKeyPermissions(
      ["users", "roles", "permissions"],
      {
        users: ["GET", "POST", "DELETE"],
        roles: ["GET", "POST"],
        permissions: ["GET", "DELETE"],
      }
    )

    assert.deepStrictEqual(permissions, [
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
    assert.strictEqual(
      FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "employees"),
      undefined
    )

    const rolesSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "roles")
    const permsSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "permissions")
    assert.ok(rolesSchema && resolveResourceEndpoints(rolesSchema).some((e) => e.path === "/rbac/roles/assign" && e.method === "POST"))
    assert.ok(permsSchema && resolveResourceEndpoints(permsSchema).some((e) => e.path === "/rbac/export" && e.method === "GET"))
    assert.ok(DEFAULT_RESOURCE_PROJECTIONS.users.includes("email"))
    assert.ok(DEFAULT_RESOURCE_PROJECTIONS.roles.includes("code"))
    assert.ok(DEFAULT_RESOURCE_PROJECTIONS.permissions.includes("code"))
  })

  it("resolves, filters, and renders resource API endpoint catalogs cleanly", () => {
    const usersSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "users")!
    const rolesSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "roles")!

    const userEndpoints = resolveResourceEndpoints(usersSchema)
    const roleEndpoints = resolveResourceEndpoints(rolesSchema)

    assert.ok(userEndpoints.some((e) => e.path === "/users/invite" && e.method === "POST"))
    assert.ok(userEndpoints.some((e) => e.path === "/users/:id/apps" && e.method === "PUT"))
    assert.ok(roleEndpoints.some((e) => e.path === "/rbac/roles/assign" && e.method === "POST"))

    const postUsers = filterResourceEndpoints(userEndpoints, "POST", "invite")
    assert.ok(postUsers.length >= 1)
    assert.ok(postUsers.every((e) => e.method === "POST"))

    const html = renderToStaticMarkup(
      React.createElement(ResourceEndpointsPanel, {
        resourceTitle: usersSchema.title,
        endpoints: userEndpoints,
        supportedMethods: usersSchema.supportedMethods,
        activeMethods: ["GET"],
        isResourceEnabled: true,
      })
    )
    assert.ok(html.includes("/users/invite"))
    assert.ok(html.includes("User Directory"))
    assert.ok(html.includes("Roles, Apps &amp; Sessions"))
  })

  it("supports group-level and endpoint-level granular scope selection", () => {
    const usersSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "users")!
    const userEndpoints = resolveResourceEndpoints(usersSchema)
    const groups = groupResourceEndpoints(userEndpoints)
    const directory = groups.find(([g]) => g === "User Directory")?.[1] ?? []
    assert.ok(directory.length > 0)

    const directoryOnly = toggleEndpointGroup([], directory, true)
    assert.strictEqual(directoryOnly.length, directory.length)
    assert.ok(directoryOnly.some((s) => s === "GET /users"))
    assert.ok(!directoryOnly.some((s) => s.includes("/sessions")))

    const toggledOffOne = toggleSingleEndpoint(directoryOnly, "DELETE /users/:id")
    assert.strictEqual(toggledOffOne.length, directory.length - 1)

    const derivedMethods = deriveAllowedMethodsFromEndpoints([
      "GET /users",
      "POST /users",
    ])
    assert.deepStrictEqual(derivedMethods, ["GET", "POST"])

    const effectiveMethods = buildEffectiveAllowedMethods(
      ["users"],
      { users: ["GET", "POST", "PATCH", "DELETE"] },
      { users: ["GET /users", "GET /users/:id"] }
    )
    assert.deepStrictEqual(effectiveMethods, { users: ["GET"] })

    const selectorHtml = renderToStaticMarkup(
      React.createElement(EndpointScopeSelector, {
        resourceTitle: usersSchema.title,
        endpoints: userEndpoints,
        supportedMethods: usersSchema.supportedMethods,
        selectedEndpoints: ["GET /users", "GET /users/:id"],
        onChange: () => {},
      })
    )
    assert.ok(selectorHtml.includes("2 / "))
    assert.ok(selectorHtml.includes("User Directory"))
    assert.ok(selectorHtml.includes("/users/:id"))
  })
})
