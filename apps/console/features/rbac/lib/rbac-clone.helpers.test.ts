import test, { describe } from "node:test"
import assert from "node:assert/strict"
import type { Permission, Role } from "../types/rbac.types"
import {
  buildClonedPermissionCode,
  buildClonedPermissionInputs,
  buildDuplicateRoleCode,
  buildDuplicateRoleName,
  collectSourcePermissions,
  resolveClonedPermissionsForTargetApp,
  suggestPermissionPrefix,
} from "./rbac-clone.helpers"

describe("features/rbac: rbac-clone.helpers", () => {
  const permissions: Permission[] = [
    {
      id: "p-1",
      code: "clinic:patients:read",
      appCode: "clinic-app",
      resource: "patients",
      action: "read",
      description: "View patients",
    },
    {
      id: "p-2",
      code: "clinic:patients:write",
      appCode: "clinic-app",
      resource: "patients",
      action: "write",
      description: "Edit patients",
    },
    {
      id: "p-3",
      code: "sokha:patients:read",
      appCode: "sokha-clinic",
      resource: "patients",
      action: "read",
      description: "View patients",
    },
    {
      id: "p-4",
      code: "audit:read",
      appCode: null,
      resource: "audit",
      action: "read",
      description: "Read audit logs",
    },
  ]

  const roles: Role[] = [
    {
      id: "r-1",
      code: "CLINIC_DOCTOR",
      name: "Clinic Doctor",
      appCode: "clinic-app",
      permissions: ["clinic:patients:read", "clinic:patients:write"],
    },
    {
      id: "r-2",
      code: "AUDITOR",
      name: "Auditor",
      appCode: null,
      permissions: ["audit:read"],
    },
  ]

  test("suggestPermissionPrefix derives concise app prefixes", () => {
    assert.equal(suggestPermissionPrefix("clinic-app"), "clinic")
    assert.equal(suggestPermissionPrefix("short-course-web"), "sc")
    assert.equal(suggestPermissionPrefix("angkorgate-console"), "angkorgate")
    assert.equal(suggestPermissionPrefix(""), "")
  })

  test("buildClonedPermissionCode and buildClonedPermissionInputs map permissions with duplicate detection", () => {
    assert.equal(
      buildClonedPermissionCode({ resource: "patients", action: "read" }, "sokha"),
      "sokha:patients:read"
    )
    assert.equal(
      buildClonedPermissionCode({ resource: "audit", action: "read" }, ""),
      "audit:read"
    )

    const items = buildClonedPermissionInputs([permissions[0], permissions[1]], {
      targetAppCode: "sokha-clinic",
      targetPrefix: "sokha",
      existingCodes: ["sokha:patients:read"],
    })

    assert.equal(items.length, 2)
    assert.equal(items[0].code, "sokha:patients:read")
    assert.equal(items[0].appCode, "sokha-clinic")
    assert.equal(items[0].alreadyExists, true)
    assert.equal(items[1].code, "sokha:patients:write")
    assert.equal(items[1].alreadyExists, false)
  })

  test("buildDuplicateRoleCode avoids collisions and respects 50-char limit", () => {
    assert.equal(buildDuplicateRoleCode("MANAGER", ["MANAGER"]), "MANAGER_COPY")
    assert.equal(
      buildDuplicateRoleCode("MANAGER", ["MANAGER", "MANAGER_COPY"]),
      "MANAGER_COPY_2"
    )
    const longCode = "VERY_LONG_ROLE_CODE_NAME_THAT_EXCEEDS_STANDARD_LENGTH"
    const dup = buildDuplicateRoleCode(longCode, [])
    assert.ok(dup.length <= 50)
    assert.ok(dup.endsWith("_COPY"))
    assert.equal(buildDuplicateRoleName("Clinic Doctor"), "Clinic Doctor (Copy)")
  })

  test("resolveClonedPermissionsForTargetApp remaps matching resource:action into target app", () => {
    const resolved = resolveClonedPermissionsForTargetApp(
      ["clinic:patients:read", "audit:read"],
      permissions,
      "sokha-clinic"
    )
    assert.deepEqual(resolved.matchedCodes, ["sokha:patients:read", "audit:read"])
    assert.equal(resolved.mappedCount, 1)
  })

  test("collectSourcePermissions filters by app scope or role membership", () => {
    const fromRole = collectSourcePermissions({
      sourceType: "role",
      sourceScope: "all",
      sourceRoleId: "r-1",
      allPermissions: permissions,
      roles,
    })
    assert.deepEqual(
      fromRole.map((p) => p.code),
      ["clinic:patients:read", "clinic:patients:write"]
    )

    const fromGlobal = collectSourcePermissions({
      sourceType: "scope",
      sourceScope: "_global",
      sourceRoleId: "",
      allPermissions: permissions,
      roles,
    })
    assert.deepEqual(
      fromGlobal.map((p) => p.code),
      ["audit:read"]
    )
  })
})
