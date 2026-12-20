import { describe, it } from "node:test"
import assert from "node:assert"
import type { CreateApiKeyInput, ApiKey } from "./api-keys.types"
import {
  buildApiKeyPermissions,
  FALLBACK_RESOURCE_SCHEMAS,
  getSnippetResourcePath,
} from "../lib/api-key-policy"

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
      allowedResources: ["employees"],
      allowedMethods: {
        employees: ["GET"],
      },
    }

    const isGetEmployeeAllowed = apiKey.allowedMethods?.employees?.includes("GET")
    const isPostEmployeeAllowed = apiKey.allowedMethods?.employees?.includes("POST")

    assert.strictEqual(isGetEmployeeAllowed, true)
    assert.strictEqual(isPostEmployeeAllowed, false)
  })

  it("filters response fields according to projection allowlist", () => {
    const sampleEmployee = {
      id: "123",
      employeeCode: "EMP-0001",
      fullName: "Alice",
      gender: "FEMALE",
      dateOfBirth: "1990-01-01",
      nationalId: "CAM-001",
      phone: "+85512345678",
    }

    const allowedFields = ["employeeCode", "fullName", "gender"]
    const projected: Record<string, any> = {}

    for (const key of Object.keys(sampleEmployee)) {
      if (allowedFields.includes(key)) {
        projected[key] = (sampleEmployee as any)[key]
      }
    }

    assert.deepStrictEqual(projected, {
      employeeCode: "EMP-0001",
      fullName: "Alice",
      gender: "FEMALE",
    })
    assert.strictEqual((projected as Record<string, any>).dateOfBirth, undefined)
    assert.strictEqual((projected as Record<string, any>).nationalId, undefined)
    assert.strictEqual((projected as Record<string, any>).phone, undefined)
  })

  it("derives permissions for both employees and users resources", () => {
    const permissions = buildApiKeyPermissions(["employees", "users"], {
      employees: ["GET", "PUT"],
      users: ["GET", "POST", "DELETE"],
    })

    assert.deepStrictEqual(permissions, [
      "employee:read",
      "employee:write",
      "user:read",
      "user:write",
      "user:delete",
    ])
    assert.strictEqual(
      getSnippetResourcePath(["users"], FALLBACK_RESOURCE_SCHEMAS),
      "/users"
    )
    const empSchema = FALLBACK_RESOURCE_SCHEMAS.find((r) => r.resource === "employees")
    assert.ok(empSchema?.supportedMethods.includes("PUT"))
    const empFields = empSchema?.fields.map((f) => f.name) || []
    for (const expectedField of [
      "userId",
      "appCode",
      "employmentType",
      "managerId",
      "positions",
    ]) {
      assert.ok(empFields.includes(expectedField), `missing ${expectedField}`)
    }
  })
})
