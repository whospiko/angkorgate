import test, { describe } from "node:test"
import assert from "node:assert/strict"
import { CreatePermissionSchema } from "./rbac.types"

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
