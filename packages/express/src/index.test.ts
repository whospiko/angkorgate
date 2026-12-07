import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { describe, it } from "node:test";
import type { NextFunction, Response } from "express";
import {
  AngkorGateClient,
  AngkorGateError,
  angkorgateAuth,
  angkorgateWebhook,
  createAngkorGateExpress,
  hasAllPermissions,
  hasAllRoles,
  requireAllPermissions,
  requireAllRoles,
  requirePermission,
  requireRole,
  requireRoleOrPermission,
  verifyWebhookSignature,
  type AngkorGateRequest,
  type WebhookPayload,
} from "./index";

function createMockReq(init: {
  headers?: Record<string, string | string[] | undefined>;
  body?: unknown;
  rawBody?: Buffer | Uint8Array | string;
} = {}): AngkorGateRequest {
  return {
    headers: init.headers ?? {},
    body: init.body,
    rawBody: init.rawBody,
  } as unknown as AngkorGateRequest;
}

function createMockRes() {
  const state: {
    statusCode: number;
    body: unknown;
    headersSent: boolean;
  } = {
    statusCode: 200,
    body: undefined,
    headersSent: false,
  };
  const res = {
    get headersSent() {
      return state.headersSent;
    },
    status(code: number) {
      state.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      state.body = payload;
      state.headersSent = true;
      return this;
    },
  } as unknown as Response;
  return { res, state };
}

function signWebhookBody(rawBody: string | Buffer, secret: string): string {
  const hex = createHmac("sha256", secret).update(rawBody).digest("hex");
  return `sha256=${hex}`;
}

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

async function createSignedJwt(
  payload: Record<string, unknown>,
  kid = "test-key-1"
): Promise<{ token: string; publicJwk: JsonWebKey & { kid: string; use: string; alg: string } }> {
  const { publicKey, privateKey } = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"]
  );

  const exported = (await crypto.subtle.exportKey("jwk", publicKey)) as JsonWebKey;
  const publicJwk = {
    ...exported,
    kid,
    use: "sig",
    alg: "RS256",
  };

  const headerPart = toBase64Url(JSON.stringify({ alg: "RS256", typ: "JWT", kid }));
  const payloadPart = toBase64Url(JSON.stringify(payload));
  const signingInput = new TextEncoder().encode(`${headerPart}.${payloadPart}`);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", privateKey, signingInput);
  const sigPart = toBase64Url(Buffer.from(signature));

  return {
    token: `${headerPart}.${payloadPart}.${sigPart}`,
    publicJwk,
  };
}

describe("@angkorgate/express middleware", () => {
  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = (init?.headers || {}) as Record<string, string>;
    const auth = headers.Authorization;
    const apiKey = headers["x-api-key"];

    if (url.endsWith("/oidc/me") && auth === "Bearer valid-admin") {
      return new Response(
        JSON.stringify({
          sub: "u-admin",
          email: "admin@angkorgate.local",
          roles: ["ADMIN", "AUDITOR"],
          permissions: ["todos:read:all", "todos:write"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.endsWith("/employees/me") && apiKey === "ag_live_secret_123456") {
      return new Response(
        JSON.stringify({
          sub: "svc-api-1",
          email: "bot@angkorgate.local",
          roles: ["DEVELOPER"],
          permissions: ["employees:read"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    if (url.endsWith("/custom/verify") && apiKey === "custom_key_abc") {
      return new Response(
        JSON.stringify({
          sub: "svc-custom",
          roles: ["SERVICE"],
          permissions: ["custom:access"],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }

    return new Response(JSON.stringify({ error: "Unauthorized" }), {
      status: 401,
    });
  };

  it("rejects missing credentials with 401 unless optional is true", async () => {
    const authMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });
    assert.ok(authMw.client instanceof AngkorGateClient);

    const req = { headers: {} } as AngkorGateRequest;
    const { res, state } = createMockRes();
    let nextCalled = false;

    await authMw(req, res, (() => {
      nextCalled = true;
    }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(state.statusCode, 401);

    const optMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      optional: true,
    });
    await optMw(req, res, (() => {
      nextCalled = true;
    }) as NextFunction);
    assert.equal(nextCalled, true);
    assert.equal(req.authUser, undefined);
  });

  it("parses Bearer header case-insensitively and returns 401 for invalid/expired tokens", async () => {
    const authMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      tokenCacheTtlMs: 0,
    });

    for (const headerValue of ["bearer valid-admin", "BEARER   valid-admin", "BeArEr valid-admin"]) {
      const req = { headers: { authorization: headerValue } } as AngkorGateRequest;
      const { res } = createMockRes();
      let nextCalled = false;

      await authMw(req, res, (() => {
        nextCalled = true;
      }) as NextFunction);

      assert.equal(nextCalled, true);
      assert.equal(req.authUser?.id, "u-admin");
    }

    // Invalid token -> 401
    const invalidReq = { headers: { authorization: "bearer expired-token" } } as AngkorGateRequest;
    const { res: invalidRes, state: invalidState } = createMockRes();
    let invalidNext = false;

    await authMw(invalidReq, invalidRes, (() => {
      invalidNext = true;
    }) as NextFunction);

    assert.equal(invalidNext, false);
    assert.equal(invalidState.statusCode, 401);
  });

  it("supports x-api-key and ag_live_/ag_test_ API keys and respects allowApiKey: false", async () => {
    const authMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      tokenCacheTtlMs: 0,
    });

    const req1 = {
      headers: { "x-api-key": "ag_live_secret_123456" },
    } as unknown as AngkorGateRequest;
    const { res: res1 } = createMockRes();
    let next1 = false;
    await authMw(req1, res1, (() => {
      next1 = true;
    }) as NextFunction);
    assert.equal(next1, true);
    assert.equal(req1.authUser?.id, "svc-api-1");

    // Bearer ag_live_ token also routed as API key
    const req2 = {
      headers: { authorization: "Bearer ag_live_secret_123456" },
    } as AngkorGateRequest;
    const { res: res2 } = createMockRes();
    let next2 = false;
    await authMw(req2, res2, (() => {
      next2 = true;
    }) as NextFunction);
    assert.equal(next2, true);
    assert.equal(req2.authUser?.id, "svc-api-1");

    // Custom header + verify path
    const customMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      apiKeyHeader: "x-service-key",
      apiKeyVerifyPath: "/custom/verify",
    });
    const req3 = {
      headers: { "x-service-key": "custom_key_abc" },
    } as unknown as AngkorGateRequest;
    const { res: res3 } = createMockRes();
    let next3 = false;
    await customMw(req3, res3, (() => {
      next3 = true;
    }) as NextFunction);
    assert.equal(next3, true);
    assert.equal(req3.authUser?.id, "svc-custom");

    // allowApiKey: false rejects both x-api-key and Bearer ag_live_
    const noApiKeyMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      allowApiKey: false,
    });
    const req4 = {
      headers: { "x-api-key": "ag_live_secret_123456" },
    } as unknown as AngkorGateRequest;
    const { res: res4, state: state4 } = createMockRes();
    await noApiKeyMw(req4, res4, (() => {}) as NextFunction);
    assert.equal(state4.statusCode, 401);

    const req5 = {
      headers: { authorization: "Bearer ag_live_secret_123456" },
    } as AngkorGateRequest;
    const { res: res5, state: state5 } = createMockRes();
    await noApiKeyMw(req5, res5, (() => {}) as NextFunction);
    assert.equal(state5.statusCode, 401);
  });

  it("propagates upstream 5xx errors as HTTP 502 and invokes custom onError/onUnauthorized", async () => {
    const failing5xxFetch: typeof fetch = async () =>
      new Response(JSON.stringify({ message: "Database down" }), { status: 503 });

    const authMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: failing5xxFetch,
      tokenCacheTtlMs: 0,
    });

    const req = { headers: { authorization: "Bearer some-token" } } as AngkorGateRequest;
    const { res, state } = createMockRes();
    let nextCalled = false;

    await authMw(req, res, (() => {
      nextCalled = true;
    }) as NextFunction);

    assert.equal(nextCalled, false);
    assert.equal(state.statusCode, 502);
    assert.deepEqual(state.body, { error: "Unable to reach AngkorGate SSO server" });

    // Custom onError receives AngkorGateError
    let capturedErr: unknown;
    const customErrMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: failing5xxFetch,
      tokenCacheTtlMs: 0,
      onError(err, _req, r) {
        capturedErr = err;
        r.status(504).json({ error: "Custom gateway timeout" });
      },
    });
    const { res: resErr, state: stateErr } = createMockRes();
    await customErrMw(req, resErr, (() => {}) as NextFunction);
    assert.ok(capturedErr instanceof AngkorGateError);
    assert.equal((capturedErr as AngkorGateError).status, 503);
    assert.equal(stateErr.statusCode, 504);

    // Custom onUnauthorized callback
    let unauthReason: string | undefined;
    const customUnauthMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      onUnauthorized(_req, r, _next, info) {
        unauthReason = info.reason;
        r.status(401).json({ custom: info.message });
      },
    });
    const { res: resUnauth, state: stateUnauth } = createMockRes();
    await customUnauthMw({ headers: {} } as AngkorGateRequest, resUnauth, (() => {}) as NextFunction);
    assert.equal(unauthReason, "missing_token");
    assert.equal(stateUnauth.statusCode, 401);
    assert.deepEqual(stateUnauth.body, {
      custom: "Missing or invalid Authorization Bearer token",
    });
  });

  it("enforces requireRole, requireAllRoles, requirePermission, requireAllPermissions, and requireRoleOrPermission (401/403/200)", async () => {
    const authMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });
    const req = { headers: { authorization: "Bearer valid-admin" } } as AngkorGateRequest;
    const { res } = createMockRes();
    await authMw(req, res, (() => {}) as NextFunction);

    // Unauthenticated 401 on all guards
    const unauthReq = { headers: {} } as AngkorGateRequest;
    for (const mw of [
      requireRole("ADMIN"),
      requireAllRoles(["ADMIN"]),
      requirePermission("todos:read:all"),
      requireAllPermissions(["todos:read:all"]),
      requireRoleOrPermission({ roles: ["ADMIN"] }),
    ]) {
      const { res: r, state: s } = createMockRes();
      let called = false;
      mw(unauthReq, r, (() => {
        called = true;
      }) as NextFunction);
      assert.equal(called, false);
      assert.equal(s.statusCode, 401);
    }

    // requireRole case-insensitive pass & 403 fail
    {
      let ok = false;
      const { res: r } = createMockRes();
      requireRole("admin")(req, r, (() => {
        ok = true;
      }) as NextFunction);
      assert.equal(ok, true);

      let deniedNext = false;
      const { res: rFail, state: sFail } = createMockRes();
      requireRole("SUPERUSER")(req, rFail, (() => {
        deniedNext = true;
      }) as NextFunction);
      assert.equal(deniedNext, false);
      assert.equal(sFail.statusCode, 403);
    }

    // requireAllRoles pass & 403 partial fail
    {
      let ok = false;
      const { res: r } = createMockRes();
      requireAllRoles(["admin", "AUDITOR"])(req, r, (() => {
        ok = true;
      }) as NextFunction);
      assert.equal(ok, true);

      let deniedNext = false;
      const { res: rFail, state: sFail } = createMockRes();
      requireAllRoles(["ADMIN", "FINANCE"])(req, rFail, (() => {
        deniedNext = true;
      }) as NextFunction);
      assert.equal(deniedNext, false);
      assert.equal(sFail.statusCode, 403);
    }

    // requirePermission pass & 403 fail
    {
      let ok = false;
      const { res: r } = createMockRes();
      requirePermission("todos:read:all")(req, r, (() => {
        ok = true;
      }) as NextFunction);
      assert.equal(ok, true);

      let deniedNext = false;
      const { res: rFail, state: sFail } = createMockRes();
      requirePermission("users:delete")(req, rFail, (() => {
        deniedNext = true;
      }) as NextFunction);
      assert.equal(deniedNext, false);
      assert.equal(sFail.statusCode, 403);
    }

    // requireAllPermissions pass & 403 partial fail
    {
      let ok = false;
      const { res: r } = createMockRes();
      requireAllPermissions(["todos:read:all", "todos:write"])(req, r, (() => {
        ok = true;
      }) as NextFunction);
      assert.equal(ok, true);

      let deniedNext = false;
      const { res: rFail, state: sFail } = createMockRes();
      requireAllPermissions(["todos:read:all", "todos:delete"])(req, rFail, (() => {
        deniedNext = true;
      }) as NextFunction);
      assert.equal(deniedNext, false);
      assert.equal(sFail.statusCode, 403);
    }

    // requireRoleOrPermission pass & 403 fail + onForbidden hook
    {
      let ok = false;
      const { res: r } = createMockRes();
      requireRoleOrPermission({
        roles: ["MANAGER"],
        permissions: ["todos:read:all"],
      })(req, r, (() => {
        ok = true;
      }) as NextFunction);
      assert.equal(ok, true);

      let deniedNext = false;
      const { res: rFail, state: sFail } = createMockRes();
      requireRoleOrPermission({
        roles: ["MANAGER"],
        permissions: ["billing:manage"],
        onForbidden(_req, resp, _next, info) {
          resp.status(403).json({ customForbidden: info.mode });
        },
      })(req, rFail, (() => {
        deniedNext = true;
      }) as NextFunction);
      assert.equal(deniedNext, false);
      assert.equal(sFail.statusCode, 403);
      assert.deepEqual(sFail.body, { customForbidden: "role_or_permission" });
    }
  });

  it("verifies JWTs locally via useJwks with issuer/audience checks", async () => {
    const nowSec = Math.floor(Date.now() / 1000);
    const { token: validJwt, publicJwk } = await createSignedJwt({
      sub: "u-jwks",
      email: "jwks@angkorgate.local",
      roles: ["DOCTOR"],
      permissions: ["patients:read"],
      iss: "http://localhost:8080",
      aud: "clinic-api",
      exp: nowSec + 300,
    });

    const { token: wrongAudJwt } = await createSignedJwt(
      {
        sub: "u-jwks",
        iss: "http://localhost:8080",
        aud: "other-api",
        exp: nowSec + 300,
      },
      "test-key-1"
    );

    let jwksCalls = 0;
    const jwksFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/oidc/jwks")) {
        jwksCalls += 1;
        return new Response(JSON.stringify({ keys: [publicJwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      throw new Error(`Unexpected remote call to ${url}`);
    };

    const authMw = angkorgateAuth({
      baseUrl: "http://localhost:8080",
      useJwks: true,
      issuer: "http://localhost:8080",
      audience: "clinic-api",
      fetchImpl: jwksFetch,
      tokenCacheTtlMs: 0,
    });

    const req = { headers: { authorization: `Bearer ${validJwt}` } } as AngkorGateRequest;
    const { res } = createMockRes();
    let nextCalled = false;
    await authMw(req, res, (() => {
      nextCalled = true;
    }) as NextFunction);

    assert.equal(nextCalled, true);
    assert.equal(jwksCalls, 1);
    assert.equal(req.authUser?.id, "u-jwks");
    assert.deepEqual(req.authUser?.roles, ["DOCTOR"]);

    // Wrong audience fails local verification and returns 401
    const badReq = { headers: { authorization: `Bearer ${wrongAudJwt}` } } as AngkorGateRequest;
    const { res: badRes, state: badState } = createMockRes();
    let badNext = false;
    await authMw(badReq, badRes, (() => {
      badNext = true;
    }) as NextFunction);
    assert.equal(badNext, false);
    assert.equal(badState.statusCode, 401);
  });

  it("verifies webhooks using rawBody or JSON fallback and handles missing/invalid signatures", async () => {
    const secret = "whsec_express_test_secret";
    const eventPayload: WebhookPayload = {
      id: "evt_1",
      event: "user.created",
      data: { userId: "u-1" },
    };
    const rawJson = JSON.stringify(eventPayload);
    const validSig = signWebhookBody(rawJson, secret);

    // Missing signature -> 401
    {
      const mw = angkorgateWebhook({ secret });
      const req = { headers: {}, body: eventPayload } as AngkorGateRequest;
      const { res, state } = createMockRes();
      let nextCalled = false;
      await mw(req, res, (() => {
        nextCalled = true;
      }) as NextFunction);
      assert.equal(nextCalled, false);
      assert.equal(state.statusCode, 401);
    }

    // Invalid signature -> 401
    {
      const mw = angkorgateWebhook({ secret });
      const req = {
        headers: { "x-angkorgate-signature": "sha256=deadbeef" },
        rawBody: Buffer.from(rawJson, "utf8"),
      } as unknown as AngkorGateRequest;
      const { res, state } = createMockRes();
      let nextCalled = false;
      await mw(req, res, (() => {
        nextCalled = true;
      }) as NextFunction);
      assert.equal(nextCalled, false);
      assert.equal(state.statusCode, 401);
    }

    // Missing body -> 400
    {
      const mw = angkorgateWebhook({ secret });
      const req = createMockReq({
        headers: { "x-angkorgate-signature": validSig },
      });
      const { res, state } = createMockRes();
      await mw(req, res, (() => {}) as NextFunction);
      assert.equal(state.statusCode, 400);
    }

    // Valid rawBody Buffer + onEvent side effect -> calls next() and attaches req.webhookEvent
    {
      let received: WebhookPayload | undefined;
      const mw = angkorgateWebhook({
        secret,
        onEvent: async (ev) => {
          received = ev;
        },
      });
      const req = {
        headers: { "X-AngkorGate-Signature": validSig },
        rawBody: Buffer.from(rawJson, "utf8"),
        body: eventPayload,
      } as unknown as AngkorGateRequest;
      const { res } = createMockRes();
      let nextCalled = false;
      await mw(req, res, (() => {
        nextCalled = true;
      }) as NextFunction);
      assert.equal(nextCalled, true);
      assert.deepEqual(received, eventPayload);
      assert.deepEqual(req.webhookEvent, eventPayload);
    }

    // Valid raw Buffer body (express.raw()) + onEvent sending response -> does not call next()
    {
      const mw = angkorgateWebhook({
        secret,
        onEvent: (ev, _req, r) => {
          r.status(202).json({ accepted: ev.event });
        },
      });
      const req = {
        headers: { "x-angkorgate-signature": validSig },
        body: Buffer.from(rawJson, "utf8"),
      } as unknown as AngkorGateRequest;
      const { res, state } = createMockRes();
      let nextCalled = false;
      await mw(req, res, (() => {
        nextCalled = true;
      }) as NextFunction);
      assert.equal(nextCalled, false);
      assert.equal(state.statusCode, 202);
      assert.deepEqual(state.body, { accepted: "user.created" });
    }

    // Valid JSON fallback (no rawBody)
    {
      const mw = angkorgateWebhook({ secret });
      const req = createMockReq({
        headers: { "x-angkorgate-signature": validSig },
        body: eventPayload,
      });
      const { res } = createMockRes();
      let nextCalled = false;
      await mw(req, res, (() => {
        nextCalled = true;
      }) as NextFunction);
      assert.equal(nextCalled, true);
      assert.deepEqual(req.webhookEvent, eventPayload);
    }

    // onError hook catches errors thrown inside onEvent
    {
      let captured: unknown;
      const mw = angkorgateWebhook({
        secret,
        onEvent: async () => {
          throw new Error("handler boom");
        },
        onError: (err, _req, r) => {
          captured = err;
          r.status(500).json({ error: "webhook handler failed" });
        },
      });
      const req = createMockReq({
        headers: { "x-angkorgate-signature": validSig },
        body: eventPayload,
      });
      const { res, state } = createMockRes();
      await mw(req, res, (() => {}) as NextFunction);
      assert.ok(captured instanceof Error);
      assert.equal(state.statusCode, 500);
    }
  });

  it("createAngkorGateExpress wires client, auth, RBAC guards, webhook, and shared callbacks", async () => {
    const secret = "whsec_factory_secret";
    const ag = createAngkorGateExpress({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      webhookSecret: secret,
      onForbidden(_req, res, _next, info) {
        res.status(403).json({ error: "Custom factory forbidden", mode: info.mode });
      },
    });

    assert.ok(ag.client instanceof AngkorGateClient);
    assert.equal(ag.auth.client, ag.client);

    // Re-exported SDK helpers work directly
    assert.equal(typeof verifyWebhookSignature, "function");
    assert.equal(hasAllRoles({ roles: ["ADMIN", "USER"] }, ["admin", "user"]), true);
    assert.equal(hasAllPermissions({ permissions: ["a:b"] }, ["a:b", "c:d"]), false);

    // Auth + requireAllRoles via factory
    const req = { headers: { authorization: "bearer valid-admin" } } as AngkorGateRequest;
    const { res } = createMockRes();
    let authed = false;
    await ag.auth(req, res, (() => {
      authed = true;
    }) as NextFunction);
    assert.equal(authed, true);

    const { res: resDeny, state: stateDeny } = createMockRes();
    let passed = false;
    ag.requireAllRoles(["ADMIN", "MISSING"])(req, resDeny, (() => {
      passed = true;
    }) as NextFunction);
    assert.equal(passed, false);
    assert.equal(stateDeny.statusCode, 403);
    assert.deepEqual(stateDeny.body, {
      error: "Custom factory forbidden",
      mode: "all_roles",
    });

    // Webhook via factory using default webhookSecret
    const payload = { event: "employee.updated", data: { id: "emp-1" } };
    const sig = signWebhookBody(JSON.stringify(payload), secret);
    const whReq = createMockReq({
      headers: { "x-angkorgate-signature": sig },
      body: payload,
    });
    const { res: whRes } = createMockRes();
    let whNext = false;
    await ag.webhook()(whReq, whRes, (() => {
      whNext = true;
    }) as NextFunction);
    assert.equal(whNext, true);
    assert.deepEqual(whReq.webhookEvent, payload);
  });
});
