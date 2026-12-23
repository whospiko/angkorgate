import test, { describe } from "node:test"
import assert from "node:assert/strict"
import type { Permission, Role } from "../types/rbac.types"
import {
  buildRbacScopeItems,
  buildRbacUrl,
  filterRbacPermissions,
  filterRbacRoles,
  resolveRbacTab,
} from "./rbac-view.helpers"

describe("features/rbac: rbac-view.helpers", () => {
  const sampleRoles: Role[] = [
    { id: "r-1", code: "ADMIN", name: "Administrator", appCode: null, tenantId: null, isSystem: true, permissions: ["users:read"] },
    { id: "r-2", code: "CASHIER", name: "Cashier", appCode: "sokha-pos", tenantId: "t-sokha", isSystem: false, permissions: [] },
  ]

  const samplePermissions: Permission[] = [
    { id: "p-1", code: "users:read", resource: "users", action: "read", appCode: null, tenantId: null },
    { id: "p-2", code: "pos:checkout", resource: "pos", action: "write", appCode: "sokha-pos", tenantId: "t-sokha" },
  ]

  test("resolveRbacTab and buildRbacUrl normalize defaults cleanly", () => {
    assert.equal(resolveRbacTab(undefined), "roles")
    assert.equal(resolveRbacTab("permissions"), "permissions")
    assert.equal(buildRbacUrl("roles", "all"), "/rbac")
    assert.equal(buildRbacUrl("roles", "sokha-pos"), "/rbac?app=sokha-pos")
    assert.equal(buildRbacUrl("permissions", "_global"), "/rbac?tab=permissions&app=_global")
  })

  test("buildRbacScopeItems tracks per-app role and permission counts", () => {
    const items = buildRbacScopeItems([], sampleRoles, samplePermissions)
    assert.deepEqual(
      items.map((i) => ({ code: i.code, roles: i.roleCount, perms: i.permissionCount })),
      [{ code: "sokha-pos", roles: 1, perms: 1 }]
    )
  })

  test("filterRbacRoles and filterRbacPermissions respect app scope, resource, action, and query", () => {
    assert.equal(filterRbacRoles(sampleRoles, "_global").length, 1)
    assert.equal(filterRbacRoles(sampleRoles, "sokha-pos").length, 1)
    assert.equal(filterRbacRoles(sampleRoles, "all", "cash").length, 1)
    assert.equal(filterRbacPermissions(samplePermissions, "sokha-pos", "pos").length, 1)
    assert.equal(filterRbacPermissions(samplePermissions, "_global", "all", "users:read").length, 1)
    assert.equal(filterRbacPermissions(samplePermissions, "all", "all", "", "write").length, 1)
    assert.equal(filterRbacRoles(sampleRoles, "all", "", "t-sokha").length, 1)
    assert.equal(filterRbacRoles(sampleRoles, "all", "", "_global").length, 1)
    assert.equal(filterRbacPermissions(samplePermissions, "all", "all", "", "all", "t-sokha").length, 1)
    assert.equal(filterRbacPermissions(samplePermissions, "all", "all", "", "all", "_global").length, 1)
  })
})
