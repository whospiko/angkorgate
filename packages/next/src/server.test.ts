import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { NextRequest, NextResponse } from "next/server";
import {
  AngkorGateAuthError,
  AngkorGateUpstreamError,
  angkorgateMiddleware,
  auth,
  clearJwksCache,
  createRouteMatcher,
  currentUser,
  requireAuth,
  verifyAngkorGateRequest,
  verifyAngkorGateToken,
  withAngkorGateAuth,
} from "./server";
import * as nextIndexExports from "./index";

async function generateRsaTestKey(kid = "test-kid-1") {
  const keyPair = await globalThis.crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );
  const publicJwk = (await globalThis.crypto.subtle.exportKey(
    "jwk",
    keyPair.publicKey
  )) as Record<string, unknown>;
  return {
    kid,
    privateKey: keyPair.privateKey,
    publicJwk: {
      ...publicJwk,
      kid,
      use: "sig",
      alg: "RS256",
    },
  };
}

function toBase64Url(input: string | Uint8Array): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf-8") : Buffer.from(input);
  return buf.toString("base64url");
}

async function signTestJwt(
  payload: Record<string, unknown>,
  privateKey: CryptoKey,
  headerOverrides: Record<string, unknown> = {}
): Promise<string> {
  const header = { alg: "RS256", typ: "JWT", ...headerOverrides };
  const headerB64 = toBase64Url(JSON.stringify(header));
  const payloadB64 = toBase64Url(JSON.stringify(payload));
  const signingInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
  const sig = await globalThis.crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    privateKey,
    signingInput
  );
  return `${headerB64}.${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

describe("@angkorgate/nextjs server", () => {
  const originalFetch = globalThis.fetch;
  const originalAngkorGateUrl = process.env.ANGKORGATE_URL;
  const originalPublicUrl = process.env.NEXT_PUBLIC_ANGKORGATE_URL;

  beforeEach(() => {
    clearJwksCache();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    clearJwksCache();
    if (originalAngkorGateUrl === undefined) {
      delete process.env.ANGKORGATE_URL;
    } else {
      process.env.ANGKORGATE_URL = originalAngkorGateUrl;
    }
    if (originalPublicUrl === undefined) {
      delete process.env.NEXT_PUBLIC_ANGKORGATE_URL;
    } else {
      process.env.NEXT_PUBLIC_ANGKORGATE_URL = originalPublicUrl;
    }
  });

  it("matches routes accurately with createRouteMatcher (root, globs, trailing slashes, regex escaping)", () => {
    const rootMatcher = createRouteMatcher(["/"]);
    assert.equal(rootMatcher(new NextRequest("http://localhost:3001/")), true);
    assert.equal(
      rootMatcher(new NextRequest("http://localhost:3001/dashboard")),
      false
    );

    const globMatcher = createRouteMatcher(["/*"]);
    assert.equal(globMatcher(new NextRequest("http://localhost:3001/")), true);
    assert.equal(
      globMatcher(new NextRequest("http://localhost:3001/dashboard/settings")),
      true
    );

    const escapedAndTrailing = createRouteMatcher([
      "/dashboard/",
      "/api/v1.0",
      "/tenants/*/settings",
    ]);
    assert.equal(
      escapedAndTrailing(new NextRequest("http://localhost:3001/dashboard")),
      true
    );
    assert.equal(
      escapedAndTrailing(new NextRequest("http://localhost:3001/dashboard/")),
      true
    );
    assert.equal(
      escapedAndTrailing(new NextRequest("http://localhost:3001/dashboard-v2")),
      false
    );
    assert.equal(
      escapedAndTrailing(new NextRequest("http://localhost:3001/api/v1.0/users")),
      true
    );
    assert.equal(
      escapedAndTrailing(new NextRequest("http://localhost:3001/api/v1X0/users")),
      false
    );
    assert.equal(
      escapedAndTrailing(
        new NextRequest("http://localhost:3001/tenants/acme/settings/billing")
      ),
      true
    );
  });

  it("verifies RS256 JWTs locally via /oidc/jwks with key caching and rotation, and rejects forged/expired/alg=none tokens", async () => {
    const key1 = await generateRsaTestKey("kid-1");
    const key2 = await generateRsaTestKey("kid-2");
    let activeKeys = [key1.publicJwk];
    let jwksCalls = 0;
    let meCalls = 0;

    const mockFetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith("/oidc/jwks")) {
        jwksCalls += 1;
        return new Response(JSON.stringify({ keys: activeKeys }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/oidc/me")) {
        meCalls += 1;
        return new Response(JSON.stringify({ sub: "should-not-hit" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const validJwt = await signTestJwt(
      {
        sub: "u-jwks-1",
        iss: "https://auth.example.com",
        aud: "demo-app",
        email: "jwks@example.com",
        roles: ["ADMIN"],
        permissions: ["patients:read"],
        exp: futureExp,
      },
      key1.privateKey,
      { kid: "kid-1" }
    );

    const user1 = await verifyAngkorGateToken(validJwt, {
      baseUrl: "https://auth.example.com",
      issuer: "https://auth.example.com",
      audience: "demo-app",
      fetchImpl: mockFetch,
    });
    assert.equal(user1?.id, "u-jwks-1");
    assert.deepEqual(user1?.roles, ["ADMIN"]);
    assert.deepEqual(user1?.permissions, ["patients:read"]);
    assert.equal(jwksCalls, 1);
    assert.equal(meCalls, 0);

    // Second verification reuses cached JWKS key
    const user2 = await verifyAngkorGateToken(validJwt, {
      baseUrl: "https://auth.example.com",
      fetchImpl: mockFetch,
    });
    assert.equal(user2?.id, "u-jwks-1");
    assert.equal(jwksCalls, 1);

    // Forged signature must fail immediately without calling /oidc/me
    const parts = validJwt.split(".");
    const tamperedJwt = `${parts[0]}.${parts[1]}.tampered_sig`;
    const forgedUser = await verifyAngkorGateToken(tamperedJwt, {
      baseUrl: "https://auth.example.com",
      fetchImpl: mockFetch,
    });
    assert.equal(forgedUser, null);
    assert.equal(meCalls, 0);

    // alg: none must be rejected
    const algNoneJwt = `${toBase64Url(JSON.stringify({ alg: "none", typ: "JWT" }))}.${toBase64Url(
      JSON.stringify({ sub: "u1", exp: futureExp })
    )}.sig`;
    assert.equal(
      await verifyAngkorGateToken(algNoneJwt, {
        baseUrl: "https://auth.example.com",
        fetchImpl: mockFetch,
      }),
      null
    );

    // Audience mismatch must be rejected
    assert.equal(
      await verifyAngkorGateToken(validJwt, {
        baseUrl: "https://auth.example.com",
        audience: "other-app",
        fetchImpl: mockFetch,
      }),
      null
    );

    // Expired JWT must be rejected
    const expiredJwt = await signTestJwt(
      { sub: "u1", exp: Math.floor(Date.now() / 1000) - 120 },
      key1.privateKey,
      { kid: "kid-1" }
    );
    assert.equal(
      await verifyAngkorGateToken(expiredJwt, {
        baseUrl: "https://auth.example.com",
        fetchImpl: mockFetch,
      }),
      null
    );

    // Key rotation: kid-2 is not in cache -> refreshes JWKS once
    activeKeys = [key1.publicJwk, key2.publicJwk];
    const rotatedJwt = await signTestJwt(
      { sub: "u-rotated", exp: futureExp },
      key2.privateKey,
      { kid: "kid-2" }
    );
    const rotatedUser = await verifyAngkorGateToken(rotatedJwt, {
      baseUrl: "https://auth.example.com",
      fetchImpl: mockFetch,
    });
    assert.equal(rotatedUser?.id, "u-rotated");
    assert.equal(jwksCalls, 2);
  });

  it("supports /oidc/introspect strategy and preserves phone, phoneVerified in /auth/me fallback", async () => {
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/oidc/introspect")) {
        const body = String(init?.body || "");
        if (body.includes("token=active-opaque")) {
          return new Response(
            JSON.stringify({
              active: true,
              sub: "u-introspect",
              email: "intro@example.com",
              roles: ["STAFF"],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ active: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/oidc/me")) {
        return new Response(null, { status: 404 });
      }
      if (url.endsWith("/auth/me")) {
        return new Response(
          JSON.stringify({
            data: {
              id: "u-me-1",
              email: "me@clinic.kh",
              fullName: "Dr. Sokha",
              phone: "+85512345678",
              isPhoneVerified: true,
              isEmailVerified: true,
              roles: ["DOCTOR"],
              permissions: ["records:write"],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const introspectUser = await verifyAngkorGateToken("active-opaque", {
      baseUrl: "https://auth.example.com",
      strategy: "introspect",
      clientId: "demo-app",
      clientSecret: "sec",
      fetchImpl: mockFetch,
    });
    assert.equal(introspectUser?.id, "u-introspect");
    assert.deepEqual(introspectUser?.roles, ["STAFF"]);

    const inactiveUser = await verifyAngkorGateToken("revoked-opaque", {
      baseUrl: "https://auth.example.com",
      strategy: "introspect",
      fetchImpl: mockFetch,
    });
    assert.equal(inactiveUser, null);

    const authMeUser = await verifyAngkorGateToken("opaque-auth-me", {
      baseUrl: "https://auth.example.com",
      fetchImpl: mockFetch,
    });
    assert.equal(authMeUser?.id, "u-me-1");
    assert.equal(authMeUser?.name, "Dr. Sokha");
    assert.equal(authMeUser?.phone, "+85512345678");
    assert.equal(authMeUser?.phoneVerified, true);
    assert.equal(authMeUser?.emailVerified, true);
  });

  it("verifies requests and auth() using env defaults, Bearer fallback, and RBAC helpers", async () => {
    const key = await generateRsaTestKey("auth-kid");
    const jwt = await signTestJwt(
      {
        sub: "u-auth-1",
        email: "auth@clinic.kh",
        roles: ["DOCTOR", "ADMIN"],
        permissions: ["patients:read", "billing:write"],
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      key.privateKey,
      { kid: "auth-kid" }
    );

    process.env.ANGKORGATE_URL = "https://env-auth.example.com";
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/oidc/jwks")) {
        return new Response(JSON.stringify({ keys: [key.publicJwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const req = new NextRequest("http://localhost:3001/api/me", {
      headers: { Authorization: `Bearer ${jwt}` },
    });
    const reqUser = await verifyAngkorGateRequest(req);
    assert.equal(reqUser?.id, "u-auth-1");

    // auth() with Bearer fallback
    const authRes = await auth({
      headers: new Headers({ Authorization: `Bearer ${jwt}` }),
      cookies: { get: () => undefined },
    });
    assert.equal(authRes.userId, "u-auth-1");
    assert.equal(authRes.token, jwt);
    assert.equal(authRes.hasRole("doctor"), true);
    assert.equal(authRes.hasAnyRole(["NURSE", "ADMIN"]), true);
    assert.equal(authRes.hasAllRoles(["DOCTOR", "ADMIN"]), true);
    assert.equal(authRes.hasAllRoles(["DOCTOR", "OWNER"]), false);
    assert.equal(authRes.hasPermission("patients:read"), true);
    assert.equal(authRes.hasAnyPermission(["billing:write", "x:y"]), true);
    assert.equal(authRes.hasAllPermissions(["patients:read", "billing:write"]), true);

    const userOnly = await currentUser({
      headers: new Headers({ Authorization: `Bearer ${jwt}` }),
      cookies: { get: () => undefined },
    });
    assert.equal(userOnly?.email, "auth@clinic.kh");

    await assert.rejects(
      () =>
        requireAuth({
          headers: new Headers(),
          cookies: { get: () => undefined },
        }),
      (err: unknown) =>
        err instanceof AngkorGateAuthError && err.status === 401
    );

    await assert.rejects(
      () =>
        requireAuth({
          headers: new Headers({ Authorization: `Bearer ${jwt}` }),
          cookies: { get: () => undefined },
          role: "SUPERADMIN",
        }),
      (err: unknown) =>
        err instanceof AngkorGateAuthError && err.status === 403
    );
  });

  it("enforces auth and RBAC in withAngkorGateAuth route handler wrapper", async () => {
    const key = await generateRsaTestKey("handler-kid");
    const jwt = await signTestJwt(
      {
        sub: "u-handler",
        roles: ["DOCTOR"],
        permissions: ["todos:write"],
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      key.privateKey,
      { kid: "handler-kid" }
    );

    const mockFetch = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/oidc/jwks")) {
        return new Response(JSON.stringify({ keys: [key.publicJwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const handler = withAngkorGateAuth<{ id: string }>(
      async (_req, ctx) =>
        NextResponse.json({
          userId: ctx.userId,
          todoId: ctx.params.id,
          canWrite: ctx.hasPermission("todos:write"),
        }),
      {
        baseUrl: "https://auth.example.com",
        roles: ["DOCTOR"],
        permission: "todos:write",
        fetchImpl: mockFetch,
      }
    );

    // Unauthenticated -> 401 JSON
    const unauthRes = await handler(
      new NextRequest("http://localhost:3001/api/todos/42"),
      { params: Promise.resolve({ id: "42" }) }
    );
    assert.equal(unauthRes.status, 401);

    // Authenticated with matching role & permission -> 200 JSON + resolved params
    const okRes = await handler(
      new NextRequest("http://localhost:3001/api/todos/42", {
        headers: { Authorization: `Bearer ${jwt}` },
      }),
      { params: Promise.resolve({ id: "42" }) }
    );
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), {
      userId: "u-handler",
      todoId: "42",
      canWrite: true,
    });

    // Forbidden role -> 403 JSON
    const adminHandler = withAngkorGateAuth(
      async () => NextResponse.json({ ok: true }),
      {
        baseUrl: "https://auth.example.com",
        role: "ADMIN",
        fetchImpl: mockFetch,
      }
    );
    const forbiddenRes = await adminHandler(
      new NextRequest("http://localhost:3001/api/admin", {
        headers: { Authorization: `Bearer ${jwt}` },
      })
    );
    assert.equal(forbiddenRes.status, 403);
  });

  it("rejects arbitrary opaque tokens and unverified JWTs in angkorgateMiddleware, and accepts JWKS-verified JWTs and cached /oidc/me opaque tokens", async () => {
    const key = await generateRsaTestKey("mw-kid");
    const validJwt = await signTestJwt(
      {
        sub: "u-mw-jwt",
        roles: ["USER"],
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      key.privateKey,
      { kid: "mw-kid" }
    );
    const unverifiedIdJwt = `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(
      JSON.stringify({ sub: "u1", exp: Math.floor(Date.now() / 1000) + 3600 })
    ).toString("base64url")}.fake_sig`;

    // 1. Without baseUrl/jwksUrl, arbitrary opaque tokens & unverified JWTs must be rejected (fail-closed)
    const noBaseMw = angkorgateMiddleware({ protectedRoutes: ["/dashboard"] });
    const rejectedNoBase = await noBaseMw(
      new NextRequest("http://localhost:3001/dashboard", {
        headers: {
          cookie: `angkorgate_oidc_token=arbitrary_opaque; angkorgate_oidc_id_token=${unverifiedIdJwt}`,
        },
      })
    );
    assert.equal(rejectedNoBase.status, 307);

    // 2. With baseUrl, valid RS256 JWT passes via JWKS; forged JWT is rejected; opaque token validated via /oidc/me with short-lived cache
    let meCalls = 0;
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith("/oidc/jwks")) {
        return new Response(JSON.stringify({ keys: [key.publicJwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/oidc/me")) {
        meCalls += 1;
        const authHdr = new Headers(init?.headers).get("authorization");
        if (authHdr === "Bearer valid-opaque-tok") {
          return new Response(JSON.stringify({ sub: "u-opaque", roles: ["USER"] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(null, { status: 401 });
      }
      return new Response(null, { status: 404 });
    }) as typeof fetch;

    const mw = angkorgateMiddleware({
      protectedRoutes: ["/dashboard"],
      baseUrl: "https://mw-auth.example.com",
      fetchImpl: mockFetch,
    });

    // Valid JWKS-signed JWT
    const jwtRes = await mw(
      new NextRequest("http://localhost:3001/dashboard", {
        headers: { cookie: `angkorgate_oidc_token=${validJwt}` },
      })
    );
    assert.equal(jwtRes.status, 200);
    assert.equal(meCalls, 0);

    // Forged JWT rejected
    const forgedRes = await mw(
      new NextRequest("http://localhost:3001/dashboard", {
        headers: { cookie: `angkorgate_oidc_token=${unverifiedIdJwt}` },
      })
    );
    assert.equal(forgedRes.status, 307);

    // Arbitrary opaque token rejected
    const badOpaqueRes = await mw(
      new NextRequest("http://localhost:3001/dashboard", {
        headers: { cookie: "angkorgate_oidc_token=arbitrary_opaque" },
      })
    );
    assert.equal(badOpaqueRes.status, 307);
    assert.equal(meCalls, 1);

    // Valid opaque token accepted and cached on second request
    const okOpaque1 = await mw(
      new NextRequest("http://localhost:3001/dashboard", {
        headers: { cookie: "angkorgate_oidc_token=valid-opaque-tok" },
      })
    );
    assert.equal(okOpaque1.status, 200);
    assert.equal(meCalls, 2);

    const okOpaque2 = await mw(
      new NextRequest("http://localhost:3001/dashboard/settings", {
        headers: { cookie: "angkorgate_oidc_token=valid-opaque-tok" },
      })
    );
    assert.equal(okOpaque2.status, 200);
    assert.equal(meCalls, 2); // served from short-lived cache
  });

  it("propagates upstream 5xx cleanly in angkorgateMiddleware without wiping cookies", async () => {
    const mw = angkorgateMiddleware({
      protectedRoutes: ["/dashboard", "/api/*"],
      baseUrl: "https://down-auth.example.com",
      fetchImpl: (async () =>
        new Response("Bad Gateway", { status: 503 })) as typeof fetch,
    });

    const pageRes = await mw(
      new NextRequest("http://localhost:3001/dashboard", {
        headers: { cookie: "angkorgate_oidc_token=some-opaque-token" },
      })
    );
    assert.equal(pageRes.status, 503);
    assert.equal(pageRes.headers.getSetCookie().length, 0);

    const apiRes = await mw(
      new NextRequest("http://localhost:3001/api/patients", {
        headers: { cookie: "angkorgate_oidc_token=some-opaque-token" },
      })
    );
    assert.equal(apiRes.status, 503);
    const body = (await apiRes.json()) as { error: string; status: number };
    assert.equal(body.status, 503);
    assert.equal(apiRes.headers.getSetCookie().length, 0);
  });

  it("supports publicRoutes, auto-exempts loginPath & callbackPath, returns 401 JSON for /api/*, honors safe ?redirect=, and runs afterAuth", async () => {
    const key = await generateRsaTestKey("mw-ux-kid");
    const validJwt = await signTestJwt(
      {
        sub: "u-ux",
        roles: ["NURSE"],
        exp: Math.floor(Date.now() / 1000) + 3600,
      },
      key.privateKey,
      { kid: "mw-ux-kid" }
    );

    const mw = angkorgateMiddleware({
      protectedRoutes: ["/*"],
      publicRoutes: ["/", "/pricing"],
      loginPath: "/login",
      callbackPath: "/callback",
      afterSignInPath: "/dashboard",
      baseUrl: "https://ux-auth.example.com",
      fetchImpl: (async (input: RequestInfo | URL) => {
        if (String(input).endsWith("/oidc/jwks")) {
          return new Response(JSON.stringify({ keys: [key.publicJwk] }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(null, { status: 404 });
      }) as typeof fetch,
      afterAuth(ctx, req) {
        if (
          ctx.isAuthenticated &&
          req.nextUrl.pathname.startsWith("/admin") &&
          !ctx.hasRole("ADMIN")
        ) {
          return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
      },
    });

    // Public root, /pricing, /login, /callback allowed without auth even with protectedRoutes: ["/*"]
    assert.equal((await mw(new NextRequest("http://localhost:3001/"))).status, 200);
    assert.equal(
      (await mw(new NextRequest("http://localhost:3001/pricing"))).status,
      200
    );
    assert.equal(
      (await mw(new NextRequest("http://localhost:3001/login"))).status,
      200
    );
    assert.equal(
      (await mw(new NextRequest("http://localhost:3001/callback?code=123"))).status,
      200
    );

    // /api/* unauthenticated -> 401 JSON (not 307 redirect)
    const apiUnauth = await mw(
      new NextRequest("http://localhost:3001/api/todos")
    );
    assert.equal(apiUnauth.status, 401);
    assert.deepEqual(await apiUnauth.json(), { error: "Unauthorized" });

    // Signed-in user on /login honors safe ?redirect=
    const safeBounce = await mw(
      new NextRequest("http://localhost:3001/login?redirect=%2Fbilling%3Ftab%3D2", {
        headers: { cookie: `angkorgate_oidc_token=${validJwt}` },
      })
    );
    assert.equal(safeBounce.status, 307);
    assert.equal(
      safeBounce.headers.get("location"),
      "http://localhost:3001/billing?tab=2"
    );

    // Signed-in user on /login blocks open redirect
    const unsafeBounce = await mw(
      new NextRequest("http://localhost:3001/login?redirect=//evil.com", {
        headers: { cookie: `angkorgate_oidc_token=${validJwt}` },
      })
    );
    assert.equal(unsafeBounce.status, 307);
    assert.equal(
      unsafeBounce.headers.get("location"),
      "http://localhost:3001/dashboard"
    );

    // afterAuth RBAC enforcement
    const adminForbidden = await mw(
      new NextRequest("http://localhost:3001/admin/users", {
        headers: { cookie: `angkorgate_oidc_token=${validJwt}` },
      })
    );
    assert.equal(adminForbidden.status, 403);
  });

  it("ignores Console HttpOnly angkorgate_token cookie to avoid localhost port collision", async () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const consoleJwt = `eyJhbGciOiJIUzI1NiJ9.${Buffer.from(
      JSON.stringify({ sub: "u1", exp: futureExp })
    ).toString("base64url")}.sig`;

    const mw = angkorgateMiddleware({ protectedRoutes: ["/dashboard"] });
    const req = new NextRequest("http://localhost:3001/dashboard", {
      headers: {
        cookie: `angkorgate_token=${consoleJwt}`,
      },
    });
    const res = await mw(req);
    assert.equal(res.status, 307);
    assert.equal(
      res.headers.get("location"),
      "http://localhost:3001/login?redirect=%2Fdashboard"
    );
  });

  it("refreshes expired token, fixes idCookie maxAge, writes updated_at cookie, encodes cookie header, and respects isHttps on http://localhost even in production", async () => {
    const key = await generateRsaTestKey("refresh-kid");
    const expiredJwt = await signTestJwt(
      { sub: "u1", exp: Math.floor(Date.now() / 1000) - 60 },
      key.privateKey,
      { kid: "refresh-kid" }
    );
    const freshJwt = await signTestJwt(
      { sub: "u1", exp: Math.floor(Date.now() / 1000) + 1800 },
      key.privateKey,
      { kid: "refresh-kid" }
    );

    const originalNodeEnv = process.env.NODE_ENV;
    (process.env as Record<string, string | undefined>).NODE_ENV = "production";

    try {
      const mw = angkorgateMiddleware({
        protectedRoutes: ["/dashboard"],
        baseUrl: "http://localhost:8080",
        clientId: "demo-app",
        fetchImpl: (async (input: RequestInfo | URL) => {
          const url = String(input);
          if (url.endsWith("/oidc/jwks")) {
            return new Response(JSON.stringify({ keys: [key.publicJwk] }), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          }
          if (url.endsWith("/oidc/token")) {
            return new Response(
              JSON.stringify({
                access_token: freshJwt,
                refresh_token: "rotated+rt=1;2",
                id_token: freshJwt,
                expires_in: 1800,
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
          return new Response(null, { status: 404 });
        }) as typeof fetch,
      });

      // http://localhost should NOT set Secure even when NODE_ENV === "production"
      const httpReq = new NextRequest("http://localhost:3001/dashboard", {
        headers: {
          cookie: `angkorgate_oidc_token=${expiredJwt}; angkorgate_oidc_refresh_token=old-rt`,
        },
      });
      const httpRes = await mw(httpReq);
      assert.equal(httpRes.status, 200);
      const setCookies = httpRes.headers.getSetCookie();

      const accessCookieStr = setCookies.find((c) =>
        c.startsWith("angkorgate_oidc_token=")
      );
      const idCookieStr = setCookies.find((c) =>
        c.startsWith("angkorgate_oidc_id_token=")
      );
      const updatedAtStr = setCookies.find((c) =>
        c.startsWith("angkorgate_oidc_updated_at=")
      );
      assert.ok(accessCookieStr?.includes("Max-Age=1800"));
      assert.ok(idCookieStr?.includes("Max-Age=1800"));
      assert.ok(updatedAtStr && /angkorgate_oidc_updated_at=\d+/.test(updatedAtStr));
      assert.ok(!accessCookieStr?.includes("; Secure"));

      // Forwarded cookie header should encode special characters
      const forwardedCookie = httpRes.headers.get(
        "x-middleware-request-cookie"
      );
      assert.ok(
        forwardedCookie?.includes(
          `angkorgate_oidc_refresh_token=${encodeURIComponent("rotated+rt=1;2")}`
        )
      );

      // x-forwarded-proto: https SHOULD set Secure
      const httpsReq = new NextRequest("http://localhost:3001/dashboard", {
        headers: {
          "x-forwarded-proto": "https",
          cookie: `angkorgate_oidc_token=${expiredJwt}; angkorgate_oidc_refresh_token=old-rt`,
        },
      });
      const httpsRes = await mw(httpsReq);
      assert.equal(httpsRes.status, 200);
      const httpsAccessCookie = httpsRes.headers
        .getSetCookie()
        .find((c) => c.startsWith("angkorgate_oidc_token="));
      assert.ok(httpsAccessCookie?.includes("Secure"));
    } finally {
      (process.env as Record<string, string | undefined>).NODE_ENV =
        originalNodeEnv;
    }
  });

  it("re-exports all @angkorgate/react hooks, components, and helpers from src/index.tsx", () => {
    const expectedExports = [
      "AngkorGateProvider",
      "useAngkorGate",
      "useAuth",
      "useUser",
      "useSession",
      "useRequireAuth",
      "useAuthFetch",
      "SignInButton",
      "SignOutButton",
      "SignedIn",
      "SignedOut",
      "AuthLoading",
      "RedirectToSignIn",
      "OidcCallback",
      "Protect",
      "UserProfile",
      "UserButton",
      "createAuthFetch",
      "claimsToAngkorGateUser",
      "resolveOidcCookieNames",
      "sanitizeRedirectTo",
    ];
    for (const key of expectedExports) {
      assert.ok(
        key in nextIndexExports,
        `Expected ${key} to be exported from @angkorgate/nextjs`
      );
    }
  });

  it("propagates AngkorGateUpstreamError from verifyAngkorGateToken when throwOnUpstreamError is enabled", async () => {
    await assert.rejects(
      () =>
        verifyAngkorGateToken("some-opaque-token", {
          baseUrl: "https://down.example.com",
          throwOnUpstreamError: true,
          fetchImpl: (async () =>
            new Response("Internal Error", { status: 502 })) as typeof fetch,
        }),
      (err: unknown) =>
        err instanceof AngkorGateUpstreamError && err.status === 502
    );
  });

  it("verifies x-api-key and Bearer ag_live_ keys in verifyAngkorGateRequest and withAngkorGateAuth with /rbac/roles?limit=1 fallback", async () => {
    const mockFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const apiKey = new Headers(init?.headers).get("x-api-key");

      if (url.endsWith("/users?limit=1")) {
        if (apiKey === "ag_live_emp_key") {
          return new Response(JSON.stringify({ data: { data: [], total: 0 } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (apiKey === "ag_test_users_only") {
          return new Response("Forbidden", { status: 403 });
        }
        return new Response("Unauthorized", { status: 401 });
      }
      if (url.endsWith("/rbac/roles?limit=1")) {
        if (apiKey === "ag_test_users_only") {
          return new Response(JSON.stringify({ data: { data: [], total: 0 } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response("Unauthorized", { status: 401 });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const empReq = new NextRequest("http://localhost:3001/api/sync", {
      headers: { "x-api-key": "ag_live_emp_key" },
    });
    const empUser = await verifyAngkorGateRequest(empReq, {
      baseUrl: "https://auth.example.com",
      fetchImpl: mockFetch,
    });
    assert.equal(empUser?.id, "apikey:ag_live_emp_");
    assert.deepEqual(empUser?.roles, ["DEVELOPER", "API_KEY"]);

    const handler = withAngkorGateAuth(
      async (_req, ctx) =>
        Response.json({ actor: ctx.userId, roles: ctx.user.roles }),
      {
        baseUrl: "https://auth.example.com",
        role: "API_KEY",
        fetchImpl: mockFetch,
      }
    );

    const userKeyRes = await handler(
      new NextRequest("http://localhost:3001/api/users", {
        headers: { Authorization: "Bearer ag_test_users_only" },
      })
    );
    assert.equal(userKeyRes.status, 200);

    const disabledHandler = withAngkorGateAuth(
      async () => Response.json({ ok: true }),
      {
        baseUrl: "https://auth.example.com",
        allowApiKey: false,
        fetchImpl: mockFetch,
      }
    );
    const rejectedRes = await disabledHandler(
      new NextRequest("http://localhost:3001/api/sync", {
        headers: { "x-api-key": "ag_live_emp_key" },
      })
    );
    assert.equal(rejectedRes.status, 401);

    const forbiddenFetch = (async () =>
      new Response("Forbidden", { status: 403 })) as typeof fetch;

    const deniedFallback = await verifyAngkorGateRequest(
      new NextRequest("http://localhost:3001/api/sync", {
        headers: { "x-api-key": "ag_live_forbid_all" },
      }),
      {
        baseUrl: "https://auth.example.com",
        fetchImpl: forbiddenFetch,
      }
    );
    assert.equal(deniedFallback, null);

    const deniedCustom = await verifyAngkorGateRequest(
      new NextRequest("http://localhost:3001/api/sync", {
        headers: { "x-api-key": "ag_live_forbid_custom" },
      }),
      {
        baseUrl: "https://auth.example.com",
        apiKeyVerifyPath: "/custom/verify",
        fetchImpl: forbiddenFetch,
      }
    );
    assert.equal(deniedCustom, null);

    await assert.rejects(
      () =>
        verifyAngkorGateRequest(
          new NextRequest("http://localhost:3001/api/sync", {
            headers: { "x-api-key": "ag_live_bad_path" },
          }),
          {
            baseUrl: "https://auth.example.com",
            apiKeyVerifyPath: "//evil.example/steal",
            fetchImpl: forbiddenFetch,
          }
        ),
      /relative path/i
    );
    await assert.rejects(
      () =>
        verifyAngkorGateRequest(
          new NextRequest("http://localhost:3001/api/sync", {
            headers: { "x-api-key": "ag_live_ctrl_path" },
          }),
          {
            baseUrl: "https://auth.example.com",
            apiKeyVerifyPath: "/users\r\nX-Evil: 1",
            fetchImpl: forbiddenFetch,
          }
        ),
      /relative path/i
    );
  });

  it("verifyAngkorGateToken rejects JWKS JWTs missing numeric exp claim", async () => {
    const { generateKeyPairSync, sign } = await import("node:crypto");
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const jwk = {
      ...publicKey.export({ format: "jwk" }),
      kid: "next-exp-test",
      use: "sig",
      alg: "RS256",
    };
    const h = Buffer.from(
      JSON.stringify({ alg: "RS256", kid: "next-exp-test" })
    ).toString("base64url");
    const p = Buffer.from(JSON.stringify({ sub: "user-no-exp" })).toString(
      "base64url"
    );
    const s = sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString(
      "base64url"
    );
    const noExpToken = `${h}.${p}.${s}`;

    const mockFetch = (async (input: RequestInfo | URL) => {
      if (String(input).endsWith("/oidc/jwks")) {
        return new Response(JSON.stringify({ keys: [jwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("Not Found", { status: 404 });
    }) as typeof fetch;

    const user = await verifyAngkorGateToken(noExpToken, {
      baseUrl: "https://auth-noexp.example.com",
      strategy: "jwks",
      fetchImpl: mockFetch,
    });
    assert.equal(user, null);
  });
});
