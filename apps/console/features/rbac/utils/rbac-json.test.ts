import test, { describe } from "node:test"
import assert from "node:assert/strict"
import {
  buildRbacExportBundle,
  parseRbacImportJson,
  parsePermissionCodeSegments,
} from "./rbac-json"

describe("features/rbac: rbac-json helpers", () => {
  test("parses resource and action from 2-segment and 3-segment codes", () => {
    assert.deepEqual(parsePermissionCodeSegments("clinic:patients:read"), {
      resource: "patients",
      action: "read",
    })
    assert.deepEqual(parsePermissionCodeSegments("user:write"), {
      resource: "user",
      action: "write",
    })
    assert.equal(parsePermissionCodeSegments("invalid"), null)
  })

  test("parses full RBAC JSON bundle and string permission shorthand", () => {
    const raw = JSON.stringify({
      appCode: "clinic-app",
      permissions: [
        "clinic:patients:read",
        { code: "clinic:patients:write", description: "Edit patients" },
      ],
      roles: [
        {
          code: "clinic_manager",
          name: "Clinic Manager",
          permissions: ["clinic:patients:read", "clinic:patients:write"],
        },
      ],
    })

    const res = parseRbacImportJson(raw)
    assert.equal(res.ok, true)
    if (res.ok) {
      assert.equal(res.payload.permissions.length, 2)
      assert.equal(res.payload.permissions[0].appCode, "clinic-app")
      assert.equal(res.payload.permissions[0].resource, "patients")
      assert.equal(res.payload.roles[0].code, "CLINIC_MANAGER")
      assert.equal(res.payload.roles[0].appCode, "clinic-app")
    }
  })

  test("supports force_override scopeMode on import", () => {
    const raw = JSON.stringify([
      { code: "clinic:patients:read", appCode: "old-app", resource: "patients", action: "read" },
    ])
    const res = parseRbacImportJson(raw, {
      targetAppCode: "clinic-prod",
      scopeMode: "force_override",
    })
    assert.equal(res.ok, true)
    if (res.ok) {
      assert.equal(res.payload.permissions[0].appCode, "clinic-prod")
    }
  })

  test("exports sorted scoped bundle excluding system roles by default", () => {
    const bundle = buildRbacExportBundle({
      selectedApp: "clinic-app",
      includeSystemRoles: false,
      permissions: [
        {
          id: "1",
          code: "clinic:patients:write",
          appCode: "clinic-app",
          resource: "patients",
          action: "write",
        },
        {
          id: "2",
          code: "user:read",
          appCode: null,
          resource: "user",
          action: "read",
        },
      ],
      roles: [
        {
          id: "r1",
          code: "ADMIN",
          name: "Admin",
          appCode: null,
          isSystem: true,
          permissions: ["user:read"],
        },
        {
          id: "r2",
          code: "CLINIC_DOC",
          name: "Clinic Doc",
          appCode: "clinic-app",
          isSystem: false,
          permissions: ["clinic:patients:write"],
        },
      ],
    })

    assert.equal(bundle.appCode, "clinic-app")
    assert.equal(bundle.permissions.length, 1)
    assert.equal(bundle.permissions[0].code, "clinic:patients:write")
    assert.equal(bundle.roles.length, 1)
    assert.equal(bundle.roles[0].code, "CLINIC_DOC")
  })
})
