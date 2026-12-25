import test, { describe } from "node:test"
import assert from "node:assert/strict"
import React from "react"
import ReactDOMServer from "react-dom/server"
import type { Role } from "@/features/rbac/types/rbac.types"
import type { AppSetting } from "@/features/apps/types/apps.types"
import type { User, UserAppAssignment } from "../types/users.types"
import {
  GLOBAL_ROLE_SCOPE,
  buildAppTokenClaimPreviews,
  groupRolesByAppScope,
} from "./user-role-scopes.helpers"
import { UserAssignTab } from "../components/user-assign-tab"

describe("features/users: per-app role grouping & token claim preview", () => {
  const apps: AppSetting[] = [
    { appCode: "clinic-app", name: "Clinic App" } as AppSetting,
    { appCode: "sc-app", name: "Short Course" } as AppSetting,
    { appCode: "krongdevs-app", name: "KrongDevs" } as AppSetting,
  ]

  const roles: Role[] = [
    { id: "r1", code: "SUPER_ADMIN", name: "Super Admin", permissions: [], isSystem: true },
    { id: "r2", code: "CLINIC_ADMIN", name: "Clinic Admin", appCode: "clinic-app", permissions: ["clinic:read"], isSystem: false },
    { id: "r3", code: "SC_VIEWER", name: "SC Viewer", appCode: "sc-app", permissions: ["sc:read"], isSystem: false },
    { id: "r4", code: "KRONGDEVS_ADMIN", name: "KD Admin", appCode: "krongdevs-app", permissions: [], isSystem: false },
  ]

  const assignedApps: UserAppAssignment[] = [
    { appId: "a1", appCode: "clinic-app", name: "Clinic App", requireAppAssignment: true, assignedAt: "2026-12-25T00:00:00Z" },
    { appId: "a2", appCode: "sc-app", name: "Short Course", requireAppAssignment: true, assignedAt: "2026-12-25T00:00:00Z" },
  ]

  test("groupRolesByAppScope orders Platform Global first and counts selections per app", () => {
    const groups = groupRolesByAppScope(
      roles,
      ["SUPER_ADMIN", "CLINIC_ADMIN", "SC_VIEWER"],
      apps,
      assignedApps
    )
    assert.deepStrictEqual(
      groups.map((g) => g.scopeKey),
      [GLOBAL_ROLE_SCOPE, "clinic-app", "krongdevs-app", "sc-app"]
    )
    assert.equal(groups[0].selectedCount, 1)
    assert.equal(groups[1].label, "Clinic App")
    assert.equal(groups[1].userHasAppAccess, true)
    assert.equal(groups[2].userHasAppAccess, false)
    assert.equal(groups[3].selectedCount, 1)
  })

  test("buildAppTokenClaimPreviews isolates app_roles and combines global + app roles", () => {
    const previews = buildAppTokenClaimPreviews(
      roles,
      ["SUPER_ADMIN", "CLINIC_ADMIN", "SC_VIEWER", "KRONGDEVS_ADMIN"],
      apps,
      assignedApps
    )
    assert.equal(previews.length, 3)

    const clinic = previews.find((p) => p.appCode === "clinic-app")!
    assert.deepStrictEqual(clinic.appRoles, ["CLINIC_ADMIN"])
    assert.deepStrictEqual(clinic.effectiveRoles, ["SUPER_ADMIN", "CLINIC_ADMIN"])
    assert.equal(clinic.userHasAppAccess, true)

    const sc = previews.find((p) => p.appCode === "sc-app")!
    assert.deepStrictEqual(sc.appRoles, ["SC_VIEWER"])
    assert.deepStrictEqual(sc.effectiveRoles, ["SUPER_ADMIN", "SC_VIEWER"])

    const kd = previews.find((p) => p.appCode === "krongdevs-app")!
    assert.deepStrictEqual(kd.appRoles, ["KRONGDEVS_ADMIN"])
    assert.deepStrictEqual(kd.effectiveRoles, ["SUPER_ADMIN", "KRONGDEVS_ADMIN"])
    assert.equal(kd.userHasAppAccess, false)
  })

  test("UserAssignTab renders grouped scopes and OIDC token claim preview on SSR", () => {
    const user: User = {
      id: "u-1",
      email: "hengkakada@krongdevs.org",
      isActive: true,
      isEmailVerified: true,
      roles: ["SUPER_ADMIN", "CLINIC_ADMIN", "SC_VIEWER"],
      createdAt: "2026-12-25T00:00:00Z",
    } as User

    const html = ReactDOMServer.renderToString(
      React.createElement(UserAssignTab, {
        user,
        allRoles: roles,
        allPermissions: [],
        allApps: apps,
        assignedApps,
      })
    )
    assert.ok(html.includes("Platform Global"))
    assert.ok(html.includes("Clinic App"))
    assert.ok(html.includes("Short Course"))
    assert.ok(html.includes("OIDC Token Claim Preview per Application"))
    assert.ok(html.includes("CLINIC_ADMIN"))
    assert.ok(html.includes("SC_VIEWER"))
  })
})
