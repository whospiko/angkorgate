import test, { describe } from "node:test"
import assert from "node:assert/strict"
import { CreatePermissionSchema, CreateRoleSchema, UpdateRoleSchema } from "./rbac.types"

describe("features/rbac: CreatePermissionSchema", () => {
  test("accepts standard resource:action format", () => {
    const parsed = CreatePermissionSchema.parse({
      code: "patient:read",
      resource: "patient",
      action: "read",
    })
    assert.strictEqual(parsed.code, "patient:read")
    assert.strictEqual(parsed.appCode, undefined)
  })

  test("accepts app:resource:action format with appCode", () => {
    const parsed = CreatePermissionSchema.parse({
      code: "clinic:patients:read",
      appCode: "angkorsmile-web",
      resource: "patients",
      action: "read",
      description: "Read clinic patients",
    })
    assert.strictEqual(parsed.code, "clinic:patients:read")
    assert.strictEqual(parsed.appCode, "angkorsmile-web")
  })

  test("rejects malformed permission code", () => {
    assert.throws(() => {
      CreatePermissionSchema.parse({
        code: "INVALID",
        resource: "patients",
        action: "read",
      })
    })
  })
})

describe("features/rbac: CreateRoleSchema & UpdateRoleSchema", () => {
  test("accepts global role with null/empty appCode", () => {
    const parsed = CreateRoleSchema.parse({
      code: "PLATFORM_OPS",
      name: "Platform Ops",
      appCode: null,
    })
    assert.strictEqual(parsed.appCode, null)
  })

  test("accepts app-scoped role with valid appCode", () => {
    const parsed = CreateRoleSchema.parse({
      code: "CLINIC_DOCTOR",
      name: "Clinic Doctor",
      appCode: "clinic-app",
    })
    assert.strictEqual(parsed.appCode, "clinic-app")
  })

  test("rejects invalid appCode format on role schemas", () => {
    assert.throws(() => {
      CreateRoleSchema.parse({
        code: "BAD_APP_ROLE",
        name: "Bad App Role",
        appCode: "Invalid_App",
      })
    })
    assert.throws(() => {
      UpdateRoleSchema.parse({
        appCode: "Invalid_App",
      })
    })
  })
})
