import test, { describe } from "node:test"
import assert from "node:assert/strict"
import { NextRequest } from "next/server"
import { middleware } from "@/middleware"

function makeJwt(expOffsetSec: number): string {
  const payload = {
    sub: "user-123",
    exp: Math.floor(Date.now() / 1000) + expOffsetSec,
  }
  return `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.sig`
}

describe("middleware: /login OIDC interaction preservation", () => {
  test("preserves /login?interaction=... when Console session cookie is valid", async () => {
    const validToken = makeJwt(3600)
    const req = new NextRequest("http://localhost:4000/login?interaction=uid-123", {
      headers: {
        cookie: `angkorgate_token=${validToken}`,
      },
    })

    const res = await middleware(req)
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.headers.get("location"), null)
  })

  test("preserves /login?error=access_denied when Console session cookie is valid", async () => {
    const validToken = makeJwt(3600)
    const req = new NextRequest(
      "http://localhost:4000/login?error=access_denied&error_description=Not+assigned",
      {
        headers: {
          cookie: `angkorgate_token=${validToken}`,
        },
      }
    )

    const res = await middleware(req)
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.headers.get("location"), null)
  })

  test("still redirects plain /login to /dashboard when Console session cookie is valid", async () => {
    const validToken = makeJwt(3600)
    const req = new NextRequest("http://localhost:4000/login", {
      headers: {
        cookie: `angkorgate_token=${validToken}`,
      },
    })

    const res = await middleware(req)
    assert.strictEqual(res.status, 307)
    assert.strictEqual(res.headers.get("location"), "http://localhost:4000/dashboard")
  })
})
