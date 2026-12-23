import test, { describe } from "node:test"
import assert from "node:assert/strict"
import type { User } from "../types/users.types"
import {
  buildUsersUrl,
  buildUserScopeItems,
  collectDistinctUserRoles,
  filterDirectoryUsers,
  getRoleBadgeTone,
} from "./users-directory.helpers"

describe("features/users: users-directory.helpers", () => {
  const sampleUsers: User[] = [
    {
      id: "u-1",
      email: "admin@angkorgate.local",
      fullName: "System Admin",
      isActive: true,
      isEmailVerified: true,
      roles: ["ADMIN"],
      appCodes: [],
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    },
    {
      id: "u-2",
      email: "cashier@sokha.com",
      fullName: "Sokha Cashier",
      isActive: true,
      isEmailVerified: false,
      roles: ["CASHIER"],
      appCodes: ["sokha-pos"],
      primaryTenantId: "t-sokha",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    },
    {
      id: "u-3",
      email: "inactive@clinic.local",
      isActive: false,
      isEmailVerified: true,
      roles: [],
      appCodes: ["clinic-app"],
      primaryTenantId: "t-clinic",
      createdAt: "2026-12-01T00:00:00Z",
      updatedAt: "2026-12-01T00:00:00Z",
    },
  ]

  test("buildUsersUrl omits default 'all' param cleanly", () => {
    assert.equal(buildUsersUrl(), "/users")
    assert.equal(buildUsersUrl("all"), "/users")
    assert.equal(buildUsersUrl("_global"), "/users?app=_global")
    assert.equal(buildUsersUrl("sokha-pos"), "/users?app=sokha-pos")
  })

  test("filterDirectoryUsers filters by app scope, status, verification, role, and search", () => {
    assert.equal(filterDirectoryUsers(sampleUsers, { selectedApp: "_global" }).length, 1)
    assert.equal(filterDirectoryUsers(sampleUsers, { selectedApp: "sokha-pos" }).length, 1)
    assert.equal(filterDirectoryUsers(sampleUsers, { statusFilter: "unverified" }).length, 1)
    assert.equal(filterDirectoryUsers(sampleUsers, { statusFilter: "inactive" }).length, 1)
    assert.equal(filterDirectoryUsers(sampleUsers, { roleFilter: "CUSTOMER" }).length, 1)
    assert.equal(filterDirectoryUsers(sampleUsers, { search: "cashier" }).length, 1)
    assert.equal(filterDirectoryUsers(sampleUsers, { workspaceFilter: "t-clinic" }).length, 1)
    assert.equal(filterDirectoryUsers(sampleUsers, { workspaceFilter: "_global" }).length, 1)
  })

  test("buildUserScopeItems aggregates counts and extra appCodes safely", () => {
    const items = buildUserScopeItems([], sampleUsers)
    assert.deepEqual(
      items.map((i) => ({ code: i.code, userCount: i.userCount })),
      [
        { code: "clinic-app", userCount: 1 },
        { code: "sokha-pos", userCount: 1 },
      ]
    )
    assert.deepEqual(collectDistinctUserRoles(sampleUsers), ["ADMIN", "CASHIER"])
    assert.equal(getRoleBadgeTone("SUPER_ADMIN"), "privileged")
    assert.equal(getRoleBadgeTone("HR"), "system")
    assert.equal(getRoleBadgeTone("CASHIER"), "custom")
  })
})
