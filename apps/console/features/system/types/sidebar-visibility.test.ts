import { describe, it } from "node:test"
import assert from "node:assert/strict"
import {
  filterNavGroups,
  filterSecondaryNavItems,
  type NavGroupConfig,
  type SecondaryNavItemConfig,
} from "../../../lib/sidebar-visibility"

const SAMPLE_GROUPS: NavGroupConfig<string>[] = [
  {
    key: "overview",
    title: "Overview",
    url: "/dashboard",
    icon: "overview",
    isActive: true,
    items: [{ title: "System & Metrics", url: "/dashboard" }],
  },
  {
    key: "identity",
    title: "Identity & Access",
    url: "/apps",
    icon: "identity",
    isActive: true,
    items: [
      { title: "Client Applications", url: "/apps", requiredPermissions: ["app:read"] },
      { title: "User Accounts", url: "/users", requiredPermissions: ["user:read"] },
      { title: "Roles & Permissions", url: "/rbac", requiredPermissions: ["role:read", "permission:read"] },
    ],
  },
  {
    key: "operations",
    title: "Operations & Branding",
    url: "/audit",
    icon: "operations",
    items: [
      { title: "Audit Logs", url: "/audit", requiredPermissions: ["audit:read"] },
      { title: "Content Management", url: "/settings/content", requiredPermissions: ["app:write"] },
    ],
  },
  {
    key: "api",
    title: "Developer & API",
    url: "/api-keys",
    icon: "api",
    items: [
      { title: "API Keys & Integrations", url: "/api-keys", requiredPermissions: ["apikey:read"] },
      { title: "Swagger API Explorer", url: "/api-explorer", requiredPermissions: ["app:read", "apikey:read"] },
    ],
  },
]

const SAMPLE_SECONDARY: SecondaryNavItemConfig<string>[] = [
  { title: "Account Portal", url: "/account", icon: "account" },
  { title: "Core API Health", url: "/system/health", icon: "health", requiredPermissions: ["app:read"] },
]

describe("sidebar-visibility (pure IAM)", () => {
  it("shows only permitted IAM sections and items", () => {
    const visible = filterNavGroups(SAMPLE_GROUPS, {
      userRoles: ["DEVELOPER"],
      userPermissions: ["user:read", "app:read", "apikey:read"],
    })

    assert.deepEqual(
      visible.map((g) => g.key),
      ["overview", "identity", "api"]
    )
    const identity = visible.find((g) => g.key === "identity")
    assert.deepEqual(
      identity?.items.map((i) => i.title),
      ["Client Applications", "User Accounts"]
    )
  })

  it("enforces admin-configured sidebarGroupRoles on top of permissions", () => {
    const visible = filterNavGroups(SAMPLE_GROUPS, {
      userRoles: ["MANAGER"],
      userPermissions: ["user:read", "role:read", "audit:read"],
      sidebarGroupRoles: {
        identity: ["ADMIN"],
        operations: ["ADMIN"],
      },
    })

    assert.deepEqual(
      visible.map((g) => g.key),
      ["overview"]
    )
  })

  it("allows SUPER_ADMIN to see permitted sections even with restrictive sidebarGroupRoles", () => {
    const visible = filterNavGroups(SAMPLE_GROUPS, {
      userRoles: ["SUPER_ADMIN"],
      userPermissions: ["app:read", "app:write", "user:read", "audit:read", "apikey:read"],
      sidebarGroupRoles: {
        operations: ["ADMIN"],
      },
    })

    assert.ok(visible.some((g) => g.key === "operations"))
  })

  it("filters secondary nav items by permission", () => {
    assert.deepEqual(
      filterSecondaryNavItems(SAMPLE_SECONDARY, ["user:read"]).map((i) => i.title),
      ["Account Portal"]
    )
    assert.deepEqual(
      filterSecondaryNavItems(SAMPLE_SECONDARY, ["app:read"]).map((i) => i.title),
      ["Account Portal", "Core API Health"]
    )
  })
})
