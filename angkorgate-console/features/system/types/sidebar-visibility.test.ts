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
    key: "directory",
    title: "Directory",
    url: "/employees",
    icon: "directory",
    isErpHr: true,
    items: [
      { title: "Staff Directory", url: "/employees", requiredPermissions: ["employee:read"] },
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
    key: "hr",
    title: "HR & Workforce",
    url: "/attendance",
    icon: "hr",
    isErpHr: true,
    items: [
      { title: "Attendance & Policies", url: "/attendance", requiredPermissions: ["employee:read"] },
      { title: "Leave Queue", url: "/employees?tab=leaves", requiredPermissions: ["employee:read"] },
    ],
  },
  {
    key: "api",
    title: "API & Docs",
    url: "/docs",
    icon: "api",
    items: [
      { title: "API Keys & Integrations", url: "/api-keys", requiredPermissions: ["apikey:read"] },
      { title: "Documentation", url: "/docs" },
    ],
  },
]

const SAMPLE_SECONDARY: SecondaryNavItemConfig<string>[] = [
  { title: "Account Portal", url: "/account", icon: "account" },
  { title: "Core API Health", url: "/system/health", icon: "health", requiredPermissions: ["app:read"] },
]

describe("sidebar-visibility", () => {
  it("shows only HR-permitted sections and items for an HR user", () => {
    const visible = filterNavGroups(SAMPLE_GROUPS, {
      userRoles: ["HR"],
      userPermissions: ["user:read", "user:write", "employee:read", "employee:write"],
      enableErpHrModules: true,
    })

    assert.deepEqual(
      visible.map((g) => g.key),
      ["overview", "identity", "directory", "hr", "api"]
    )
    const identity = visible.find((g) => g.key === "identity")
    assert.deepEqual(
      identity?.items.map((i) => i.title),
      ["User Accounts"]
    )
    const api = visible.find((g) => g.key === "api")
    assert.deepEqual(
      api?.items.map((i) => i.title),
      ["Documentation"]
    )
  })

  it("enforces admin-configured sidebarGroupRoles on top of permissions", () => {
    const visible = filterNavGroups(SAMPLE_GROUPS, {
      userRoles: ["MANAGER"],
      userPermissions: ["user:read", "role:read", "employee:read", "audit:read"],
      enableErpHrModules: true,
      sidebarGroupRoles: {
        identity: ["ADMIN"], // MANAGER excluded from Identity & Access
        operations: ["ADMIN"], // MANAGER excluded from Operations & Branding
        hr: ["ADMIN", "MANAGER", "HR"],
      },
    })

    assert.deepEqual(
      visible.map((g) => g.key),
      ["overview", "directory", "hr", "api"]
    )
  })

  it("hides ERP & HR groups when enableErpHrModules is false", () => {
    const visible = filterNavGroups(SAMPLE_GROUPS, {
      userRoles: ["ADMIN"],
      userPermissions: ["app:read", "app:write", "user:read", "employee:read", "audit:read", "apikey:read"],
      enableErpHrModules: false,
    })

    assert.deepEqual(
      visible.map((g) => g.key),
      ["overview", "identity", "operations", "api"]
    )
  })

  it("allows SUPER_ADMIN to see permitted sections even with restrictive sidebarGroupRoles", () => {
    const visible = filterNavGroups(SAMPLE_GROUPS, {
      userRoles: ["SUPER_ADMIN"],
      userPermissions: ["app:read", "app:write", "user:read", "employee:read", "audit:read", "apikey:read"],
      enableErpHrModules: true,
      sidebarGroupRoles: {
        operations: ["ADMIN"],
      },
    })

    assert.ok(visible.some((g) => g.key === "operations"))
  })

  it("filters secondary nav items by permission", () => {
    assert.deepEqual(
      filterSecondaryNavItems(SAMPLE_SECONDARY, ["employee:read"]).map((i) => i.title),
      ["Account Portal"]
    )
    assert.deepEqual(
      filterSecondaryNavItems(SAMPLE_SECONDARY, ["app:read"]).map((i) => i.title),
      ["Account Portal", "Core API Health"]
    )
  })
})
