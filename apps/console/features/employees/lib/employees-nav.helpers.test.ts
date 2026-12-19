import test, { describe } from "node:test"
import assert from "node:assert/strict"
import { buildEmployeesUrl, resolveEmployeesTab } from "./employees-nav.helpers"

describe("features/employees: employees-nav.helpers", () => {
  test("resolveEmployeesTab accepts valid tabs and defaults to staff", () => {
    assert.strictEqual(resolveEmployeesTab("staff"), "staff")
    assert.strictEqual(resolveEmployeesTab("roster"), "roster")
    assert.strictEqual(resolveEmployeesTab("org-chart"), "org-chart")
    assert.strictEqual(resolveEmployeesTab("leaves"), "leaves")
    assert.strictEqual(resolveEmployeesTab("holidays"), "holidays")
    assert.strictEqual(resolveEmployeesTab("departments"), "departments")
    assert.strictEqual(resolveEmployeesTab("job-titles"), "job-titles")
    assert.strictEqual(resolveEmployeesTab("unknown"), "staff")
    assert.strictEqual(resolveEmployeesTab(null), "staff")
    assert.strictEqual(resolveEmployeesTab(undefined), "staff")
  })

  test("buildEmployeesUrl omits default staff/all/page=1 params cleanly", () => {
    assert.strictEqual(buildEmployeesUrl("/employees", { tab: "staff", app: "all", page: 1 }), "/employees")
    assert.strictEqual(
      buildEmployeesUrl("/employees", { tab: "leaves", app: "sokha-pos" }),
      "/employees?tab=leaves&app=sokha-pos"
    )
    assert.strictEqual(
      buildEmployeesUrl("/employees", {
        tab: "staff",
        app: "_global",
        search: "  dara  ",
        status: "ACTIVE",
        page: 2,
      }),
      "/employees?app=_global&search=dara&status=ACTIVE&page=2"
    )
  })
})
