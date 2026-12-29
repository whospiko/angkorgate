import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AngkorGateClient,
  AngkorGateError,
  buildAuthorizationUrl,
  buildEndSessionUrl,
  createPkceChallenge,
  exchangeAuthorizationCode,
  hasAllPermissions,
  hasAllRoles,
  hasAnyPermission,
  hasAnyRole,
  hasPermission,
  hasRole,
  isJwtUnexpired,
  isMfaChallenge,
  refreshAccessToken,
  resolveRbacMode,
  verifyWebhookSignature,
} from "./index";

describe("@angkorgate/sdk", () => {
  it("builds PKCE authorization and end-session URLs with extended OIDC params", async () => {
    const challenge = await createPkceChallenge("verifier-abc");
    assert.ok(challenge.length > 20);

    const { url, transaction } = await buildAuthorizationUrl({
      baseUrl: "http://localhost:8080/",
      clientId: "demo-app",
      redirectUri: "http://localhost:3001/callback",
      prompt: "none",
      resource: ["https://api.clinic.local", "https://hr.clinic.local"],
      login_hint: "piko@angkorgate.com",
      ui_locales: "km en",
      acr_values: "urn:angkorgate:mfa",
      extraParams: { custom_param: "v1", ignored: undefined },
    });

    const parsed = new URL(url);
    assert.equal(parsed.pathname, "/oidc/auth");
    assert.equal(parsed.searchParams.get("prompt"), "none");
    assert.equal(parsed.searchParams.get("state"), transaction.state);
    assert.deepEqual(parsed.searchParams.getAll("resource"), [
      "https://api.clinic.local",
      "https://hr.clinic.local",
    ]);
    assert.equal(parsed.searchParams.get("login_hint"), "piko@angkorgate.com");
    assert.equal(parsed.searchParams.get("ui_locales"), "km en");
    assert.equal(parsed.searchParams.get("acr_values"), "urn:angkorgate:mfa");
    assert.equal(parsed.searchParams.get("custom_param"), "v1");
    assert.equal(parsed.searchParams.has("ignored"), false);

    const logoutUrl = buildEndSessionUrl({
      baseUrl: "http://localhost:8080",
      postLogoutRedirectUri: "http://localhost:3001",
      idTokenHint: "id-tok",
      state: "logout-state-1",
      clientId: "demo-app",
    });
    const parsedLogout = new URL(logoutUrl);
    assert.equal(parsedLogout.pathname, "/oidc/session/end");
    assert.equal(
      parsedLogout.searchParams.get("post_logout_redirect_uri"),
      "http://localhost:3001"
    );
    assert.equal(parsedLogout.searchParams.get("id_token_hint"), "id-tok");
    assert.equal(parsedLogout.searchParams.get("state"), "logout-state-1");
    assert.equal(parsedLogout.searchParams.get("client_id"), "demo-app");
  });

  it("supports clientSecret Basic auth and throws AngkorGateError in OIDC token helpers", async () => {
    const requests: Array<{ auth: string | null; body: string }> = [];
    const mockFetch: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      const body = String(init?.body || "");
      requests.push({ auth: headers.get("authorization"), body });

      if (body.includes("code=bad-code")) {
        return new Response(
          JSON.stringify({
            error: "invalid_grant",
            error_description: "Code expired",
          }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      if (body.includes("refresh_token=bad-rt")) {
        return new Response(
          JSON.stringify({ message: "Refresh token revoked" }),
          { status: 401, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response(
        JSON.stringify({
          access_token: "oidc-at",
          refresh_token: "oidc-rt",
          expires_in: 300,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const tokens = await exchangeAuthorizationCode({
      baseUrl: "http://localhost:8080",
      clientId: "svc-app",
      clientSecret: "svc-secret",
      code: "good-code",
      redirectUri: "http://localhost:3001/cb",
      codeVerifier: "verif",
      fetchImpl: mockFetch,
    });
    assert.equal(tokens.access_token, "oidc-at");
    assert.equal(
      requests[0].auth,
      `Basic ${Buffer.from("svc-app:svc-secret").toString("base64")}`
    );
    assert.equal(requests[0].body.includes("client_id="), false);

    const refreshed = await refreshAccessToken({
      baseUrl: "http://localhost:8080",
      clientId: "svc-app",
      clientSecret: "svc-secret",
      refreshToken: "good-rt",
      fetchImpl: mockFetch,
    });
    assert.equal(refreshed.refresh_token, "oidc-rt");
    assert.equal(
      requests[1].auth,
      `Basic ${Buffer.from("svc-app:svc-secret").toString("base64")}`
    );

    await assert.rejects(
      () =>
        exchangeAuthorizationCode({
          baseUrl: "http://localhost:8080",
          clientId: "svc-app",
          code: "bad-code",
          redirectUri: "http://localhost:3001/cb",
          codeVerifier: "verif",
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof AngkorGateError &&
        err.status === 400 &&
        err.message === "Code expired"
    );

    await assert.rejects(
      () =>
        refreshAccessToken({
          baseUrl: "http://localhost:8080",
          clientId: "svc-app",
          refreshToken: "bad-rt",
          fetchImpl: mockFetch,
        }),
      (err: unknown) =>
        err instanceof AngkorGateError &&
        err.status === 401 &&
        err.message === "Refresh token revoked"
    );
  });

  it("evaluates RBAC roles and permissions including hasAllRoles and hasAllPermissions", () => {
    const user = {
      roles: ["ADMIN", "DOCTOR"],
      permissions: ["billing:read", "todos:write"],
    };
    assert.equal(hasRole(user, "admin"), true);
    assert.equal(hasAnyRole(user, ["GUEST", "ADMIN"]), true);
    assert.equal(hasAllRoles(user, ["admin", "doctor"]), true);
    assert.equal(hasAllRoles(user, ["admin", "nurse"]), false);
    assert.equal(hasAllRoles(null, ["admin"]), false);

    assert.equal(hasPermission(user, "billing:read"), true);
    assert.equal(hasPermission(user, "billing:delete"), false);
    assert.equal(hasAnyPermission(user, ["todos:write"]), true);
    assert.equal(
      hasAllPermissions(user, ["billing:read", "todos:write"]),
      true
    );
    assert.equal(
      hasAllPermissions(user, ["billing:read", "billing:delete"]),
      false
    );
    assert.equal(hasAllPermissions(undefined, ["billing:read"]), false);
  });

  it("caches verified tokens by SHA-256 hash within TTL and clears on demand", async () => {
    let calls = 0;
    const mockFetch: typeof fetch = async (input) => {
      calls++;
      const url = String(input);
      if (url.endsWith("/oidc/me")) {
        return new Response(
          JSON.stringify({
            sub: "user-123",
            email: "piko@angkorgate.com",
            name: "Piko",
            roles: ["ADMIN"],
            permissions: ["users:read"],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      tokenCacheTtlMs: 30_000,
    });

    const first = await client.verifyToken("opaque-tok");
    const second = await client.verifyToken("opaque-tok");
    assert.equal(first?.id, "user-123");
    assert.equal(second?.id, "user-123");
    assert.equal(calls, 1);

    client.clearTokenCache();
    await client.verifyToken("opaque-tok");
    assert.equal(calls, 2);
  });

  it("maps UserProfileDto.isEmailVerified & extended user fields and throws AngkorGateError on 5xx in verifyRemotely", async () => {
    let mode: "auth-me" | "502-oidc" | "503-auth" | "401" = "auth-me";
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/oidc/me")) {
        if (mode === "502-oidc") {
          return new Response(JSON.stringify({ message: "OIDC down" }), {
            status: 502,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response("Unauthorized", { status: 401 });
      }
      if (url.endsWith("/auth/me")) {
        if (mode === "503-auth") {
          return new Response(JSON.stringify({ message: "DB unavailable" }), {
            status: 503,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (mode === "401") {
          return new Response("Unauthorized", { status: 401 });
        }
        return new Response(
          JSON.stringify({
            data: {
              id: "u-9",
              email: "dr@clinic.local",
              phone: "+85512345678",
              fullName: "Dr. Sok",
              roles: ["DOCTOR"],
              permissions: ["user:read"],
              isEmailVerified: true,
              isPhoneVerified: false,
              mfaEnabled: true,
              passkeysCount: 2,
              createdAt: "2026-01-01T00:00:00.000Z",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      tokenCacheTtlMs: 0,
    });

    const user = await client.verifyToken("core-jwt-tok");
    assert.equal(user?.id, "u-9");
    assert.equal(user?.name, "Dr. Sok");
    assert.equal(user?.emailVerified, true);
    assert.equal(user?.phone, "+85512345678");
    assert.equal(user?.phoneVerified, false);
    assert.equal(user?.mfaEnabled, true);
    assert.equal(user?.passkeysCount, 2);
    assert.deepEqual(user?.permissions, ["user:read"]);

    mode = "401";
    assert.equal(await client.verifyToken("bad-tok"), null);

    mode = "502-oidc";
    await assert.rejects(
      () => client.verifyToken("any-tok"),
      (err: unknown) => err instanceof AngkorGateError && err.status === 502
    );

    mode = "503-auth";
    await assert.rejects(
      () => client.verifyToken("any-tok"),
      (err: unknown) => err instanceof AngkorGateError && err.status === 503
    );
  });

  it("verifies RS256, PS256, and ES256 JWTs locally against /oidc/jwks with issuer and audience checks", async () => {
    // 1. RS256
    const rsPair = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"]
    );
    const rsJwk = (await crypto.subtle.exportKey(
      "jwk",
      rsPair.publicKey
    )) as JsonWebKey & { kid?: string; alg?: string; use?: string };
    rsJwk.kid = "rs-key-1";
    rsJwk.alg = "RS256";
    rsJwk.use = "sig";

    // 2. PS256
    const psPair = await crypto.subtle.generateKey(
      {
        name: "RSA-PSS",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"]
    );
    const psJwk = (await crypto.subtle.exportKey(
      "jwk",
      psPair.publicKey
    )) as JsonWebKey & { kid?: string; alg?: string; use?: string };
    psJwk.kid = "ps-key-1";
    psJwk.alg = "PS256";
    psJwk.use = "sig";

    // 3. ES256
    const esPair = await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"]
    );
    const esJwk = (await crypto.subtle.exportKey(
      "jwk",
      esPair.publicKey
    )) as JsonWebKey & { kid?: string; alg?: string; use?: string };
    esJwk.kid = "es-key-1";
    esJwk.alg = "ES256";
    esJwk.use = "sig";

    const signJwt = async (
      alg: string,
      kid: string,
      privateKey: CryptoKey,
      signAlg: AlgorithmIdentifier | RsaPssParams | EcdsaParams,
      claims: Record<string, unknown>
    ) => {
      const header = Buffer.from(
        JSON.stringify({ alg, typ: "JWT", kid })
      ).toString("base64url");
      const payload = Buffer.from(JSON.stringify(claims)).toString("base64url");
      const sigBuf = await crypto.subtle.sign(
        signAlg,
        privateKey,
        new TextEncoder().encode(`${header}.${payload}`)
      );
      return `${header}.${payload}.${Buffer.from(sigBuf).toString("base64url")}`;
    };

    const exp = Math.floor(Date.now() / 1000) + 600;
    const validRsJwt = await signJwt("RS256", "rs-key-1", rsPair.privateKey, "RSASSA-PKCS1-v1_5", {
      sub: "jwt-user-1",
      email: "jwt@angkorgate.com",
      iss: "http://localhost:8080/oidc",
      aud: "clinic-api",
      roles: ["ADMIN"],
      permissions: ["todos:read:all"],
      exp,
    });
    const validPsJwt = await signJwt(
      "PS256",
      "ps-key-1",
      psPair.privateKey,
      { name: "RSA-PSS", saltLength: 32 },
      {
        sub: "ps-user-1",
        iss: "http://localhost:8080/oidc",
        aud: ["clinic-api", "other-api"],
        exp,
      }
    );
    const validEsJwt = await signJwt(
      "ES256",
      "es-key-1",
      esPair.privateKey,
      { name: "ECDSA", hash: "SHA-256" },
      {
        sub: "es-user-1",
        iss: "http://localhost:8080/oidc",
        aud: "clinic-api",
        exp,
      }
    );
    const wrongAudJwt = await signJwt(
      "ES256",
      "es-key-1",
      esPair.privateKey,
      { name: "ECDSA", hash: "SHA-256" },
      {
        sub: "es-user-1",
        iss: "http://localhost:8080/oidc",
        aud: "wrong-api",
        exp,
      }
    );
    const tamperedJwt = `${validRsJwt.split(".").slice(0, 2).join(".")}.invalidSignature`;

    let meCalls = 0;
    let jwksCalls = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/oidc/jwks")) {
        jwksCalls++;
        return new Response(
          JSON.stringify({ keys: [rsJwk, psJwk, esJwk] }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/oidc/me")) {
        meCalls++;
      }
      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
      useJwks: true,
      issuer: "http://localhost:8080/oidc",
      audience: "clinic-api",
    });

    const verifiedRs = await client.verifyToken(validRsJwt);
    assert.equal(verifiedRs?.id, "jwt-user-1");
    assert.equal(verifiedRs?.email, "jwt@angkorgate.com");
    assert.deepEqual(verifiedRs?.roles, ["ADMIN"]);
    assert.equal(jwksCalls, 1);
    assert.equal(meCalls, 0);

    const verifiedPs = await client.verifyToken(validPsJwt);
    assert.equal(verifiedPs?.id, "ps-user-1");

    const verifiedEs = await client.verifyToken(validEsJwt);
    assert.equal(verifiedEs?.id, "es-user-1");

    assert.equal(await client.verifyToken(wrongAudJwt), null);
    assert.equal(await client.verifyToken(tamperedJwt), null);
    assert.equal(meCalls, 0);
  });

  it("falls back to /oidc/introspect for opaque M2M tokens and verifies ag_live_/ag_test_ API keys", async () => {
    const seenHeaders: Array<{ url: string; apiKey: string | null }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      seenHeaders.push({ url, apiKey: headers.get("x-api-key") });

      if (url.endsWith("/oidc/me") || url.endsWith("/auth/me")) {
        return new Response("Unauthorized", { status: 401 });
      }
      if (url.endsWith("/oidc/introspect")) {
        const body = String(init?.body || "");
        if (body.includes("token=m2m-opaque-1")) {
          return new Response(
            JSON.stringify({
              active: true,
              client_id: "clinic-backend",
              scope: "openid roles",
              exp: Math.floor(Date.now() / 1000) + 300,
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        }
        return new Response(JSON.stringify({ active: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.includes("/users?limit=1")) {
        const key = headers.get("x-api-key");
        if (key === "ag_live_valid_emp") {
          return new Response(JSON.stringify({ data: { data: [], total: 0 } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        if (key === "ag_test_user_only") {
          return new Response("Forbidden", { status: 403 });
        }
        return new Response("Unauthorized", { status: 401 });
      }
      if (url.includes("/rbac/roles?limit=1")) {
        const key = headers.get("x-api-key");
        if (key === "ag_test_user_only") {
          return new Response(JSON.stringify({ data: { data: [], total: 0 } }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response("Unauthorized", { status: 401 });
      }
      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      clientId: "clinic-backend",
      clientSecret: "secret-123",
      fetchImpl: mockFetch,
      tokenCacheTtlMs: 0,
    });

    const m2mUser = await client.verifyToken("m2m-opaque-1");
    assert.equal(m2mUser?.id, "clinic-backend");
    assert.equal(m2mUser?.claims.active, true);

    assert.equal(await client.verifyToken("m2m-opaque-revoked"), null);

    const empKeyUser = await client.verifyToken("ag_live_valid_emp");
    assert.equal(empKeyUser?.id, "apikey:ag_live_vali");
    assert.deepEqual(empKeyUser?.roles, ["DEVELOPER", "API_KEY"]);

    const userKeyUser = await client.verifyToken("ag_test_user_only");
    assert.equal(userKeyUser?.id, "apikey:ag_test_user");

    assert.equal(await client.verifyToken("ag_live_invalid"), null);
    assert.ok(
      seenHeaders.some(
        (h) => h.url.includes("/users?limit=1") && h.apiKey === "ag_live_valid_emp"
      )
    );
  });

  it("validates JWT expiration helper", () => {
    const valid = `h.${Buffer.from(
      JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 600 })
    ).toString("base64url")}.s`;
    assert.equal(isJwtUnexpired(valid), true);
    assert.equal(isJwtUnexpired("not-a-jwt"), false);
  });

  it("handles MFA login challenge + loginMfa() and refreshes sessions", async () => {
    const calls: Array<{
      url: string;
      method: string;
      auth: string | null;
      body?: string;
    }> = [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const method = init?.method || "GET";
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        method,
        auth: headers.get("authorization"),
        body: init?.body ? String(init.body) : undefined,
      });

      if (url.endsWith("/auth/login") && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              mfaRequired: true,
              mfaToken: "mfa-pending-jwt",
              backupCodesRemaining: 8,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/auth/login/mfa") && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              accessToken: "final-at",
              refreshToken: "final-rt",
              accessTokenExpiresIn: 900,
              refreshTokenExpiresIn: 604800,
              mfaUsed: "totp",
              backupCodesRemaining: 8,
              user: {
                id: "u1",
                email: "piko@angkorgate.com",
                phone: null,
                roles: ["ADMIN"],
                mustChangePassword: false,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/auth/refresh") && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              accessToken: "new-at",
              refreshToken: "new-rt",
              accessTokenExpiresIn: 900,
              refreshTokenExpiresIn: 604800,
              user: {
                id: "u1",
                email: "piko@angkorgate.com",
                phone: null,
                roles: ["ADMIN"],
                mustChangePassword: false,
              },
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/auth/sessions?") && method === "GET") {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "s1",
                familyId: "fam-1",
                browser: "Chrome 131",
                os: "macOS 10.15",
                deviceType: "desktop",
                ipAddress: "203.0.113.10",
                lastActiveAt: "2026-11-26T12:00:00.000Z",
                createdAt: "2026-11-26T11:00:00.000Z",
                expiresAt: "2026-12-03T11:00:00.000Z",
                isCurrent: true,
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/auth/sessions/revoke-others") && method === "POST") {
        return new Response(
          JSON.stringify({ data: { revokedCount: 2 } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.endsWith("/auth/sessions/s2") && method === "DELETE") {
        return new Response(null, { status: 204 });
      }

      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });

    const loginRes = await client.login({
      email: "piko@angkorgate.com",
      password: "Password123!",
    });
    assert.equal(isMfaChallenge(loginRes), true);
    if (isMfaChallenge(loginRes)) {
      const mfaRes = await client.loginMfa(loginRes.mfaToken, "123456");
      assert.equal(mfaRes.accessToken, "final-at");
      assert.equal(mfaRes.mfaUsed, "totp");
      assert.equal(calls[1].auth, "Bearer mfa-pending-jwt");
    }

    const refreshed = await client.refresh("old-rt");
    assert.equal(refreshed.refreshToken, "new-rt");

    const sessions = await client.listSessions("new-at", "new-rt");
    assert.equal(sessions.length, 1);
    assert.equal(sessions[0].browser, "Chrome 131");
    assert.equal(sessions[0].os, "macOS 10.15");
    assert.equal(sessions[0].isCurrent, true);

    const revoked = await client.revokeOtherSessions("new-at", "new-rt");
    assert.equal(revoked.revokedCount, 2);

    await client.revokeSession("new-at", "s2");
    assert.equal(calls.length, 6);
  });

  it("queries Users Open API with field projection", async () => {
    const requestedUrls: string[] = [];
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      requestedUrls.push(url);

      if (url.includes("/employees/by-code/EMP-0001")) {
        return new Response(
          JSON.stringify({
            data: {
              id: "emp-1",
              employeeCode: "EMP-0001",
              fullName: "Sok Dara",
              employmentStatus: "ACTIVE",
              employmentType: "FULL_TIME",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/employees/emp-1/direct-reports")) {
        return new Response(
          JSON.stringify({
            data: [
              {
                id: "emp-2",
                employeeCode: "EMP-0002",
                fullName: "Bopha Chan",
                employmentStatus: "ACTIVE",
                employmentType: "PART_TIME",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/departments?")) {
        return new Response(
          JSON.stringify({
            data: [{ id: "d1", code: "ORTHO", name: "Orthopedics", isActive: true }],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/employees?")) {
        return new Response(
          JSON.stringify({
            data: {
              data: [
                {
                  id: "emp-1",
                  employeeCode: "EMP-0001",
                  fullName: "Sok Dara",
                  employmentStatus: "ACTIVE",
                  employmentType: "FULL_TIME",
                },
              ],
              total: 1,
              page: 1,
              limit: 10,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/schedules/availability")) {
        return new Response(
          JSON.stringify({ data: { available: false, reason: "Public Holiday" } }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/users?")) {
        return new Response(
          JSON.stringify({
            data: {
              data: [
                {
                  id: "u1",
                  email: "alice@clinic.local",
                  fullName: "Alice",
                  roles: ["EMPLOYEE"],
                  isActive: true,
                },
              ],
              total: 1,
              page: 1,
              limit: 10,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("/users/u1")) {
        return new Response(
          JSON.stringify({
            data: {
              id: "u1",
              email: "alice@clinic.local",
              isActive: true,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });

    const users = await client.listUsers("ag_test_123", {
      fields: ["id", "email", "roles"],
      limit: 10,
    });
    assert.equal(users.total, 1);
    assert.equal(users.data[0].email, "alice@clinic.local");
    assert.ok(
      requestedUrls.some((u) => u.includes("/users?") && u.includes("fields=id%2Cemail%2Croles"))
    );

    const singleUser = await client.getUser("ag_test_123", "u1", ["id", "email"]);
    assert.equal(singleUser.id, "u1");
    assert.ok(
      requestedUrls.some((u) => u.includes("/users/u1") && u.includes("fields=id%2Cemail"))
    );
  });

  it("covers expanded Core namespaces: users, oauthProviders, rbac, webhooks, audit, apiKeys, apps, scopes, system", async () => {
    const requests: Array<{ method: string; path: string; isFormData: boolean }> =
      [];
    const mockFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method || "GET";
      requests.push({
        method,
        path: `${url.pathname}${url.search}`,
        isFormData:
          typeof FormData !== "undefined" && init?.body instanceof FormData,
      });

      if (url.pathname === "/attribute-schemas/seed" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: [{ id: "sch-1", targetType: "EMPLOYEE_POSITION", domain: "CLINIC", key: "license_no", label: "License", dataType: "string" }],
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/admin/oauth/providers/settings" && method === "GET") {
        return new Response(
          JSON.stringify({ data: { oauthEnabled: true, callbackBaseUrl: null, webUrl: "http://localhost:4000" } }),
          { status: 200 }
        );
      }
      if (url.pathname === "/employees" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "emp-1",
              employeeCode: "EMP-0001",
              fullName: "Dr. Bopha",
              employmentStatus: "ACTIVE",
              employmentType: "FULL_TIME",
              annualLeaveQuota: 18,
            },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/employees/emp-1/leave-balance") {
        return new Response(
          JSON.stringify({
            data: {
              year: 2026,
              annualLeaveQuota: 18,
              sickLeaveQuota: 10,
              usedAnnualDays: 2,
              usedSickDays: 0,
              remainingAnnualDays: 16,
              remainingSickDays: 10,
              items: [],
            },
          }),
          { status: 200 }
        );
      }
      if (url.pathname === "/employees/holidays" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "hol-1",
              date: "2026-04-14",
              name: "Khmer New Year",
              isRecurring: true,
            },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/employees/emp-1/documents" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "doc-1",
              employeeId: "emp-1",
              title: "Contract 2026",
              docType: "contract",
              fileName: "contract.pdf",
              mimeType: "application/pdf",
              fileSize: 4,
              expiryDate: "2027-06-30",
              notes: null,
              uploadedBy: "u1",
              createdAt: "2026-12-01T00:00:00.000Z",
            },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/employees/emp-1/documents/doc-1/file") {
        return new Response(new Uint8Array([37, 80, 68, 70]), {
          status: 200,
          headers: {
            "Content-Type": "application/pdf",
            "Content-Disposition": 'inline; filename="contract.pdf"',
          },
        });
      }
      if (url.pathname === "/employees/me/attendance/clock-in" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "att-1",
              employeeId: "emp-1",
              clockInAt: "2026-12-07T08:00:00.000Z",
              source: "WEB",
              status: "ON_TIME",
            },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/users/invite" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              userId: "u-2",
              email: "new@clinic.local",
              expiresAt: "2026-12-10T00:00:00.000Z",
            },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/rbac/roles/assign" && method === "POST") {
        return new Response(null, { status: 204 });
      }
      if (url.pathname === "/webhooks" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "wh-1",
              name: "HIS Sync",
              url: "https://his.local/wh",
              events: ["user.created"],
              isActive: true,
              createdAt: "2026-12-01T00:00:00.000Z",
              updatedAt: "2026-12-01T00:00:00.000Z",
            },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/audit-logs") {
        return new Response(
          JSON.stringify({ data: { data: [], total: 0, page: 1, limit: 20 } }),
          { status: 200 }
        );
      }
      if (url.pathname === "/admin/api-keys" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "ak-1",
              name: "Clinic Backend",
              secretKey: "ag_live_secret",
            },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/admin/apps/clinic/reveal-secret") {
        return new Response(
          JSON.stringify({
            data: {
              clientSecret: "sec-1",
              secondaryClientSecret: null,
              secondarySecretExpiresAt: null,
            },
          }),
          { status: 200 }
        );
      }
      if (url.pathname === "/admin/scopes" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: { id: "sc-1", name: "read:patients" },
          }),
          { status: 201 }
        );
      }
      if (url.pathname === "/") {
        return new Response(
          JSON.stringify({
            status: "ok",
            cache: {
              provider: "redis",
              connected: true,
              enabled: true,
              prefix: "angkorgate:",
            },
          }),
          { status: 200 }
        );
      }

      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });

    const oauthSettings = await client.oauthProviders.getSettings("jwt-tok");
    assert.equal(oauthSettings.oauthEnabled, true);

    const invite = await client.users.invite("jwt-tok", {
      email: "new@clinic.local",
      roles: ["DOCTOR"],
    });
    assert.equal(invite.userId, "u-2");

    await client.rbac.assignRole("jwt-tok", "u-2", "DOCTOR");

    const wh = await client.webhooks.createEndpoint("jwt-tok", {
      name: "HIS Sync",
      url: "https://his.local/wh",
      events: ["user.created"],
    });
    assert.equal(wh.id, "wh-1");

    const logs = await client.audit.query("jwt-tok", { entity: "user", page: 1 });
    assert.equal(logs.total, 0);

    const createdKey = await client.apiKeys.create("jwt-tok", {
      name: "Clinic Backend",
      environment: "live",
    });
    assert.equal(createdKey.secretKey, "ag_live_secret");

    const revealed = await client.apps.revealSecret("jwt-tok", "clinic");
    assert.equal(revealed.clientSecret, "sec-1");

    const scope = await client.scopes.create("jwt-tok", {
      name: "read:patients",
    });
    assert.equal(scope.name, "read:patients");

    const health = await client.system.health();
    assert.equal(health.status, "ok");
    assert.equal(health.cache.provider, "redis");
  });

  it("supports createUser, getOpenApiSpec, and verifyWebhookSignature", async () => {
    const mockFetch: typeof fetch = async (input, init) => {
      const url = typeof input === "string" ? input : input.toString();
      if (url.endsWith("/users") && init?.method === "POST") {
        const body = JSON.parse(String(init.body));
        return new Response(
          JSON.stringify({
            id: "u-9",
            email: body.email,
            isActive: true,
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }
      if (url.endsWith("/api-json")) {
        return new Response(
          JSON.stringify({
            openapi: "3.0.0",
            info: { title: "AngkorGate IAM Core", version: "1.0" },
            paths: { "/users": {}, "/employees": {} },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });

    const created = await client.createUser("ag_test_123", {
      email: "sokha@clinic.local",
      password: "StrongPassword123!",
    });
    assert.equal(created.id, "u-9");

    const spec = await client.getOpenApiSpec();
    assert.equal(spec.openapi, "3.0.0");
    assert.ok(spec.paths["/users"]);

    const payload = JSON.stringify({ event: "user.created", id: "u-9" });
    const { createHmac } = await import("node:crypto");
    const sig = `sha256=${createHmac("sha256", "whsec_demo").update(payload).digest("hex")}`;
    assert.equal(await verifyWebhookSignature(payload, sig, "whsec_demo"), true);
    assert.equal(
      await verifyWebhookSignature(payload, "sha256=deadbeef", "whsec_demo"),
      false
    );
  });

  it("supports Per-App User Access Assignment (requireAppAssignment, apps.listUsers/setUsers/assignUser/removeUser, users.listApps/setApps, appCodes on create/invite)", async () => {
    const requests: Array<{
      method: string;
      path: string;
      auth: string | null;
      body?: unknown;
    }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const method = init?.method || "GET";
      const headers = new Headers(init?.headers);
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({
        method,
        path: url.pathname,
        auth: headers.get("x-api-key") ?? headers.get("authorization"),
        body,
      });

      if (url.pathname === "/admin/apps" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "app-1",
              appCode: body.appCode,
              name: body.name,
              requireAppAssignment: body.requireAppAssignment ?? false,
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.pathname === "/admin/apps/clinic" && method === "PATCH") {
        return new Response(
          JSON.stringify({
            data: {
              id: "app-1",
              appCode: "clinic",
              name: "Clinic Portal",
              requireAppAssignment: body.requireAppAssignment,
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.pathname === "/admin/apps/clinic/users" && method === "GET") {
        return new Response(
          JSON.stringify({
            data: {
              appCode: "clinic",
              requireAppAssignment: true,
              users: [
                {
                  id: "u-1",
                  email: "dr@clinic.local",
                  phone: null,
                  fullName: "Dr. Sok",
                  isActive: true,
                  assignedAt: "2026-12-16T10:00:00.000Z",
                  assignedBy: "admin-1",
                },
              ],
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.pathname === "/admin/apps/clinic/users" && method === "PUT") {
        return new Response(
          JSON.stringify({
            data: {
              appCode: "clinic",
              requireAppAssignment: true,
              users: (body.userIds as string[]).map((id) => ({
                id,
                email: `${id}@clinic.local`,
                phone: null,
                fullName: id,
                isActive: true,
                assignedAt: "2026-12-16T10:05:00.000Z",
                assignedBy: "admin-1",
              })),
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (
        url.pathname === "/admin/apps/clinic/users/u-2" &&
        method === "POST"
      ) {
        return new Response(
          JSON.stringify({
            data: {
              appCode: "clinic",
              userId: "u-2",
              assigned: true,
              assignedAt: "2026-12-16T10:06:00.000Z",
              assignedBy: "admin-1",
            },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (
        url.pathname === "/admin/apps/clinic/users/u-2" &&
        method === "DELETE"
      ) {
        return new Response(null, { status: 204 });
      }

      if (url.pathname === "/users/u-1/apps" && method === "GET") {
        return new Response(
          JSON.stringify({
            data: [
              {
                appId: "app-1",
                appCode: "clinic",
                name: "Clinic Portal",
                description: null,
                requireAppAssignment: true,
                assignedAt: "2026-12-16T10:00:00.000Z",
                assignedBy: "admin-1",
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.pathname === "/users/u-1/apps" && method === "PUT") {
        return new Response(
          JSON.stringify({
            data: (body.appCodes as string[]).map((appCode, idx) => ({
              appId: `app-${idx + 1}`,
              appCode,
              name: appCode,
              description: null,
              requireAppAssignment: true,
              assignedAt: "2026-12-16T10:10:00.000Z",
              assignedBy: "admin-1",
            })),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.pathname === "/users" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              id: "u-3",
              email: body.email,
              isActive: true,
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.pathname === "/users/invite" && method === "POST") {
        return new Response(
          JSON.stringify({
            data: {
              userId: "u-4",
              email: body.email,
              expiresAt: "2026-12-19T10:00:00.000Z",
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } }
        );
      }

      return new Response("Not Found", { status: 404 });
    };

    const client = new AngkorGateClient({
      baseUrl: "http://localhost:8080",
      fetchImpl: mockFetch,
    });

    const createdApp = await client.apps.create("jwt-admin", {
      appCode: "clinic",
      name: "Clinic Portal",
      requireAppAssignment: true,
    });
    assert.equal(createdApp.requireAppAssignment, true);

    const updatedApp = await client.apps.update("jwt-admin", "clinic", {
      requireAppAssignment: false,
    });
    assert.equal(updatedApp.requireAppAssignment, false);

    const appUsers = await client.apps.listUsers("jwt-admin", "clinic");
    assert.equal(appUsers.appCode, "clinic");
    assert.equal(appUsers.requireAppAssignment, true);
    assert.equal(appUsers.users[0].id, "u-1");

    const replacedUsers = await client.apps.setUsers("jwt-admin", "clinic", [
      "u-1",
      "u-2",
    ]);
    assert.equal(replacedUsers.users.length, 2);
    assert.deepEqual(requests[3].body, { userIds: ["u-1", "u-2"] });

    const assigned = await client.apps.assignUser("jwt-admin", "clinic", "u-2");
    assert.equal(assigned.assigned, true);
    assert.equal(assigned.userId, "u-2");

    await client.apps.removeUser("jwt-admin", "clinic", "u-2");
    assert.equal(requests[5].method, "DELETE");
    assert.equal(requests[5].path, "/admin/apps/clinic/users/u-2");

    const userApps = await client.users.listApps("ag_test_key", "u-1");
    assert.equal(userApps.length, 1);
    assert.equal(userApps[0].appCode, "clinic");
    assert.equal(requests[6].auth, "ag_test_key");

    const updatedUserApps = await client.setUserApps("jwt-admin", "u-1", [
      "clinic",
      "shortcourse",
    ]);
    assert.deepEqual(
      updatedUserApps.map((a) => a.appCode),
      ["clinic", "shortcourse"]
    );
    assert.deepEqual(requests[7].body, { appCodes: ["clinic", "shortcourse"] });

    const listedViaConvenience = await client.listUserApps("jwt-admin", "u-1");
    assert.equal(listedViaConvenience[0].appCode, "clinic");

    await client.createUser("ag_test_key", {
      email: "assigned@clinic.local",
      password: "StrongPassword123!",
      appCodes: ["clinic"],
    });
    assert.deepEqual(requests[9].body, {
      email: "assigned@clinic.local",
      password: "StrongPassword123!",
      appCodes: ["clinic"],
    });

    await client.inviteUser("jwt-admin", {
      email: "invited@clinic.local",
      roles: ["DOCTOR"],
      appCodes: ["clinic", "shortcourse"],
    });
    assert.deepEqual(requests[10].body, {
      email: "invited@clinic.local",
      roles: ["DOCTOR"],
      appCodes: ["clinic", "shortcourse"],
    });
  });

  it("resolves rbacMode from user claims, supports wildcard permissions, and calls app-scoped RBAC APIs", async () => {
    const requests: Array<{ method: string; path: string; body?: unknown }> = [];
    const client = new AngkorGateClient({
      baseUrl: "https://iam.angkorgate.test",
      clientId: "angkorsmile-web",
      fetchImpl: async (input, init) => {
        const url = new URL(String(input));
        const method = (init?.method ?? "GET").toUpperCase();
        const body = init?.body ? JSON.parse(String(init.body)) : undefined;
        requests.push({ method, path: url.pathname + url.search, body });

        if (url.pathname === "/oidc/clients/angkorsmile-web/rbac-mode") {
          return new Response(JSON.stringify({ appCode: "angkorsmile-web", rbacMode: "CENTRALIZED" }), { status: 200 });
        }
        if (url.pathname === "/rbac/permissions/bulk") {
          return new Response(JSON.stringify({ created: 1, skipped: 0, permissions: [] }), { status: 201 });
        }
        if (url.pathname === "/rbac/export") {
          return new Response(
            JSON.stringify({
              version: "1",
              exportedAt: "2026-12-16T00:00:00Z",
              appCode: "angkorsmile-web",
              permissions: [],
              roles: [],
            }),
            { status: 200 }
          );
        }
        if (url.pathname === "/rbac/import") {
          return new Response(
            JSON.stringify({
              permissionsCreated: 1,
              permissionsSkipped: 0,
              rolesCreated: 1,
              rolesUpdated: 0,
              rolesSynced: 1,
              skippedSystemRoles: [],
            }),
            { status: 200 }
          );
        }
        if (url.pathname === "/rbac/permissions") {
          return new Response(JSON.stringify([]), { status: 200 });
        }
        return new Response(
          JSON.stringify({
            sub: "u-1",
            email: "doc@clinic.local",
            roles: ["DOCTOR"],
            permissions: ["clinic:patients:*", "clinic:billing:read"],
            rbac_mode: "CENTRALIZED",
          }),
          { status: 200 }
        );
      },
    });

    const user = await client.verifyToken("opaque-tok");
    assert.equal(user?.rbacMode, "CENTRALIZED");
    assert.equal(resolveRbacMode(user), "CENTRALIZED");
    assert.equal(hasPermission(user, "clinic:patients:write"), true);
    assert.equal(hasPermission(user, "clinic:billing:read"), true);
    assert.equal(hasPermission(user, "clinic:settings:manage"), false);

    assert.equal(await client.getClientRbacMode(), "CENTRALIZED");
    await client.rbac.listPermissions("admin-tok", "angkorsmile-web");
    await client.rbac.createPermissionsBulk("admin-tok", [
      { code: "clinic:patients:read", appCode: "angkorsmile-web", resource: "patients", action: "read" },
    ]);
    await client.rbac.exportBundle("admin-tok", "angkorsmile-web");
    await client.rbac.importBundle("admin-tok", {
      permissions: [{ code: "clinic:patients:read", appCode: "angkorsmile-web", resource: "patients", action: "read" }],
      roles: [{ code: "CLINIC_DOC", name: "Clinic Doctor", appCode: "angkorsmile-web", permissions: ["clinic:patients:read"] }],
    });

    assert.equal(requests.some((r) => r.path === "/rbac/permissions?appCode=angkorsmile-web"), true);
    assert.equal(requests.some((r) => r.method === "POST" && r.path === "/rbac/permissions/bulk"), true);
    assert.equal(requests.some((r) => r.method === "GET" && r.path === "/rbac/export?appCode=angkorsmile-web"), true);
    assert.equal(requests.some((r) => r.method === "POST" && r.path === "/rbac/import"), true);
  });

  it("supports multi-tenant X-Tenant-Id / X-Tenant-Slug headers, forTenant(), and client.tenants APIs", async () => {
    const requests: Array<{
      method: string;
      path: string;
      tenantId: string | null;
      tenantSlug: string | null;
      body?: unknown;
    }> = [];

    const mockFetch: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      const headers = new Headers(init?.headers);
      const method = (init?.method ?? "GET").toUpperCase();
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      requests.push({
        method,
        path: url.pathname + url.search,
        tenantId: headers.get("x-tenant-id"),
        tenantSlug: headers.get("x-tenant-slug"),
        body,
      });

      if (url.pathname === "/tenants" && method === "GET") {
        return new Response(
          JSON.stringify({
            success: true,
            data: [
              {
                id: "5b581bff-c558-4f0d-99af-604c92cc0720",
                slug: "sokha-labs",
                name: "Sokha Labs",
                description: null,
                ownerUserId: "u-sokha",
                isDefault: false,
                isActive: true,
                allowSelfRegistration: true,
                requireEmailVerification: null,
                memberRole: "OWNER",
              },
            ],
          }),
          { status: 200 }
        );
      }

      if (url.pathname === "/tenants" && method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "5b581bff-c558-4f0d-99af-604c92cc0720",
              slug: "sokha-labs",
              name: "Sokha Labs",
              description: null,
              ownerUserId: "u-sokha",
              isDefault: false,
              isActive: true,
              allowSelfRegistration: true,
              requireEmailVerification: null,
              memberRole: "OWNER",
            },
          }),
          { status: 201 }
        );
      }

      if (url.pathname === "/tenants/sokha-labs/members" && method === "POST") {
        return new Response(
          JSON.stringify({
            success: true,
            data: {
              id: "tm-1",
              tenantId: "5b581bff-c558-4f0d-99af-604c92cc0720",
              userId: "u-dev",
              role: "DEVELOPER",
              invitedByUserId: "u-sokha",
              createdAt: "2026-12-20T00:00:00Z",
            },
          }),
          { status: 201 }
        );
      }

      if (url.pathname === "/system/auth-methods") {
        return new Response(
          JSON.stringify({
            passkeyEnabled: false,
            magicLinkEnabled: false,
            emailOtpEnabled: false,
            smsOtpEnabled: false,
          }),
          { status: 200 }
        );
      }

      return new Response(JSON.stringify({ success: true, data: [] }), {
        status: 200,
      });
    };

    const baseClient = new AngkorGateClient({
      baseUrl: "https://iam.angkorgate.test",
      fetchImpl: mockFetch,
    });

    const workspaces = await baseClient.tenants.list("jwt-sokha");
    assert.equal(workspaces[0].slug, "sokha-labs");

    await baseClient.tenants.create("jwt-sokha", {
      slug: "sokha-labs",
      name: "Sokha Labs",
      allowSelfRegistration: true,
    });

    const member = await baseClient.tenants.addMember("jwt-sokha", "sokha-labs", {
      email: "friend@sokha.com",
      role: "DEVELOPER",
    });
    assert.equal(member.role, "DEVELOPER");

    const uuidScoped = baseClient.forTenant("5b581bff-c558-4f0d-99af-604c92cc0720");
    await uuidScoped.apps.list("jwt-sokha");

    const slugScoped = baseClient.forTenant("sokha-labs");
    await slugScoped.apps.list("jwt-sokha");
    await slugScoped.system.getAuthMethods("sokha-pos");

    assert.equal(
      requests.find((r) => r.path === "/admin/apps" && r.tenantId !== null)?.tenantId,
      "5b581bff-c558-4f0d-99af-604c92cc0720"
    );
    assert.equal(
      requests.find((r) => r.path === "/admin/apps" && r.tenantSlug !== null)?.tenantSlug,
      "sokha-labs"
    );
    assert.equal(
      requests.some((r) => r.path === "/system/auth-methods?app=sokha-pos"),
      true
    );
  });

  it("rejects 403 API key bypass, unsafe paths, missing sha256= prefix, and reserved OIDC extraParams", async () => {
    const mockFetch: typeof fetch = async () =>
      new Response("Forbidden", { status: 403 });

    const client = new AngkorGateClient({
      baseUrl: "https://iam.angkorgate.test",
      fetchImpl: mockFetch,
      tokenCacheTtlMs: 0,
    });

    assert.equal(await client.verifyToken("ag_live_forbidden_everywhere"), null);
    assert.equal(
      await client.verifyToken("ag_live_custom_forbidden", {
        apiKeyVerifyPath: "/custom/check",
      }),
      null
    );
    await assert.rejects(
      () =>
        client.verifyToken("ag_live_bad_path", {
          apiKeyVerifyPath: "//evil.example/steal",
        }),
      /relative path/i
    );
    await assert.rejects(
      () => client.getOpenApiSpec("//evil.example/spec"),
      /relative path/i
    );
    await assert.rejects(
      () => client.getOpenApiSpec("/api\\evil"),
      /relative path/i
    );
    await assert.rejects(
      () => client.getOpenApiSpec("/api\r\nX-Test: 1"),
      /relative path/i
    );
    await assert.rejects(
      () =>
        client.verifyToken("ag_live_ctrl_path", {
          apiKeyVerifyPath: "/users\nX-Test: 1",
        }),
      /relative path/i
    );

    const payload = JSON.stringify({ event: "user.created" });
    const { createHmac } = await import("node:crypto");
    const bareHex = createHmac("sha256", "whsec_demo").update(payload).digest("hex");
    assert.equal(await verifyWebhookSignature(payload, bareHex, "whsec_demo"), false);
    assert.equal(
      await verifyWebhookSignature(payload, `sha256=${bareHex}`, "whsec_demo"),
      true
    );

    const { url, transaction } = await buildAuthorizationUrl({
      baseUrl: "https://iam.angkorgate.test",
      clientId: "real-client",
      redirectUri: "https://app.example/cb",
      scope: "openid profile",
      extraParams: {
        client_id: "evil-client",
        redirect_uri: "https://evil.example/cb",
        response_type: "token",
        state: "forged-state",
        nonce: "forged-nonce",
        code_challenge: "forged-challenge",
        code_challenge_method: "plain",
        scope: "openid admin",
        ui_locales: "km",
      },
    });
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("client_id"), "real-client");
    assert.equal(parsed.searchParams.get("redirect_uri"), "https://app.example/cb");
    assert.equal(parsed.searchParams.get("response_type"), "code");
    assert.equal(parsed.searchParams.get("state"), transaction.state);
    assert.equal(parsed.searchParams.get("nonce"), transaction.nonce);
    assert.equal(parsed.searchParams.get("code_challenge_method"), "S256");
    assert.equal(parsed.searchParams.get("scope"), "openid profile");
    assert.equal(parsed.searchParams.get("ui_locales"), "km");
  });

  it("hardens JWKS verification: requires alg & exp, rejects wrong kty/use/crv, and fails closed", async () => {
    const { generateKeyPairSync, sign } = await import("node:crypto");
    const { publicKey, privateKey } = generateKeyPairSync("rsa", {
      modulusLength: 2048,
    });
    const rsaJwk = {
      ...publicKey.export({ format: "jwk" }),
      kid: "rsa-hardening-1",
      use: "sig",
      alg: "RS256",
    };

    const signJwt = (header: Record<string, unknown>, payload: Record<string, unknown>) => {
      const h = Buffer.from(JSON.stringify(header)).toString("base64url");
      const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
      const s = sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url");
      return `${h}.${p}.${s}`;
    };

    let meCalls = 0;
    let jwksCalls = 0;
    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith("/oidc/jwks")) {
        jwksCalls++;
        return new Response(JSON.stringify({ keys: [rsaJwk] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (url.endsWith("/oidc/me") || url.endsWith("/auth/me")) {
        meCalls++;
      }
      return new Response(JSON.stringify({ sub: "should-not-hit" }), { status: 200 });
    };

    const client = new AngkorGateClient({
      baseUrl: "https://iam.angkorgate.test",
      fetchImpl: mockFetch,
      useJwks: true,
      tokenCacheTtlMs: 0,
    });

    const missingAlg = signJwt(
      { kid: "rsa-hardening-1" },
      { sub: "u1", exp: Math.floor(Date.now() / 1000) + 300 }
    );
    const missingExp = signJwt({ alg: "RS256", kid: "rsa-hardening-1" }, { sub: "u1" });
    const unknownKid1 = signJwt(
      { alg: "RS256", kid: "unknown-a" },
      { sub: "u1", exp: Math.floor(Date.now() / 1000) + 300 }
    );
    const unknownKid2 = signJwt(
      { alg: "RS256", kid: "unknown-b" },
      { sub: "u1", exp: Math.floor(Date.now() / 1000) + 300 }
    );

    assert.equal(await client.verifyToken(missingAlg), null);
    assert.equal(await client.verifyToken(missingExp), null);
    assert.equal(await client.verifyToken(unknownKid1), null);
    assert.equal(await client.verifyToken(unknownKid2), null);
    assert.equal(meCalls, 0);
    // Initial fetch + at most 1 force refresh due to 5s cooldown
    assert.equal(jwksCalls, 2);
  });
});
