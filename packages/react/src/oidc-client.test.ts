import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import {
  buildAuthorizationUrl,
  claimsToAngkorGateUser,
  computeTokenExpiresAt,
  createAuthFetch,
  createPkceChallenge,
  createTokenStore,
  decodeJwtPayload,
  exchangeAuthorizationCode,
  fetchOidcUser,
  isJwtUnexpired,
  refreshAccessToken,
  resolveOidcCookieNames,
  revokeOidcToken,
  sanitizeRedirectTo,
  validateIdTokenClaims,
} from "./oidc-client";

function makeJwt(payload: object): string {
  return `eyJhbGciOiJSUzI1NiJ9.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.sig`;
}

function installBrowserStorageMock(initialCookies = "") {
  const localMap = new Map<string, string>();
  const sessionMap = new Map<string, string>();
  const cookieMap = new Map<string, string>();

  if (initialCookies) {
    for (const part of initialCookies.split("; ")) {
      const idx = part.indexOf("=");
      if (idx > 0) {
        cookieMap.set(part.slice(0, idx), part.slice(idx + 1));
      }
    }
  }

  const createStorage = (map: Map<string, string>): Storage => ({
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  });

  const localStorageMock = createStorage(localMap);
  const sessionStorageMock = createStorage(sessionMap);

  const documentMock = {
    get cookie() {
      return Array.from(cookieMap.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    },
    set cookie(raw: string) {
      const [pair, ...attrs] = raw.split(";").map((s) => s.trim());
      const eq = pair.indexOf("=");
      if (eq <= 0) return;
      const name = pair.slice(0, eq);
      const val = pair.slice(eq + 1);
      const maxAgeAttr = attrs.find((a) => a.toLowerCase().startsWith("max-age="));
      if (maxAgeAttr && Number(maxAgeAttr.split("=")[1]) <= 0) {
        cookieMap.delete(name);
      } else {
        cookieMap.set(name, val);
      }
    },
  };

  const windowMock = {
    location: {
      protocol: "http:",
      origin: "http://localhost:3000",
      href: "http://localhost:3000/",
      pathname: "/",
      search: "",
    },
    localStorage: localStorageMock,
    sessionStorage: sessionStorageMock,
  };

  Object.defineProperty(globalThis, "window", {
    value: windowMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "document", {
    value: documentMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "localStorage", {
    value: localStorageMock,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "sessionStorage", {
    value: sessionStorageMock,
    configurable: true,
    writable: true,
  });

  return { localMap, sessionMap, cookieMap };
}

function uninstallBrowserMocks() {
  delete (globalThis as Record<string, unknown>).window;
  delete (globalThis as Record<string, unknown>).document;
  delete (globalThis as Record<string, unknown>).localStorage;
  delete (globalThis as Record<string, unknown>).sessionStorage;
}

describe("@angkorgate/react oidc-client", () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    uninstallBrowserMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    uninstallBrowserMocks();
  });

  it("generates S256 PKCE challenge and authorization URL with OIDC options", async () => {
    const challenge = await createPkceChallenge("test-verifier-123");
    assert.ok(challenge.length > 20);
    assert.ok(!challenge.includes("+") && !challenge.includes("/"));

    const { url, transaction } = await buildAuthorizationUrl({
      baseUrl: "http://localhost:8080/",
      clientId: "demo-app",
      redirectUri: "http://localhost:3001/callback",
      scope: "openid profile email permissions",
      redirectTo: "/dashboard?tab=patients",
      prompt: "none",
      loginHint: "dr@clinic.com",
      maxAge: 300,
      acrValues: "urn:mfa",
      extraParams: { custom_hint: "clinic-a" },
    });

    const parsed = new URL(url);
    assert.equal(parsed.origin, "http://localhost:8080");
    assert.equal(parsed.pathname, "/oidc/auth");
    assert.equal(parsed.searchParams.get("client_id"), "demo-app");
    assert.equal(parsed.searchParams.get("code_challenge_method"), "S256");
    assert.equal(parsed.searchParams.get("state"), transaction.state);
    assert.equal(parsed.searchParams.get("nonce"), transaction.nonce);
    assert.equal(parsed.searchParams.get("prompt"), "none");
    assert.equal(parsed.searchParams.get("login_hint"), "dr@clinic.com");
    assert.equal(parsed.searchParams.get("max_age"), "300");
    assert.equal(parsed.searchParams.get("acr_values"), "urn:mfa");
    assert.equal(parsed.searchParams.get("custom_hint"), "clinic-a");
    assert.equal(transaction.redirectTo, "/dashboard?tab=patients");
  });

  it("sanitizes redirectTo against open redirects", async () => {
    assert.equal(sanitizeRedirectTo("/patients?page=2#top"), "/patients?page=2#top");
    assert.equal(sanitizeRedirectTo("https://evil.com/phish"), "/");
    assert.equal(sanitizeRedirectTo("//evil.com/phish"), "/");
    assert.equal(sanitizeRedirectTo("/\\evil.com"), "/");
    assert.equal(sanitizeRedirectTo("/foo\r\nbar"), "/");
    assert.equal(sanitizeRedirectTo("", "/home"), "/home");

    const { transaction } = await buildAuthorizationUrl({
      baseUrl: "http://localhost:8080",
      clientId: "demo",
      redirectUri: "http://localhost:3000/callback",
      scope: "openid",
      redirectTo: "//evil.com",
    });
    assert.equal(transaction.redirectTo, "/");
  });

  it("decodes JWT payload and checks expiration", () => {
    const futureExp = Math.floor(Date.now() / 1000) + 3600;
    const pastExp = Math.floor(Date.now() / 1000) - 60;

    const valid = makeJwt({ sub: "u1", exp: futureExp });
    const expired = makeJwt({ sub: "u1", exp: pastExp });

    assert.equal(decodeJwtPayload<{ sub: string }>(valid)?.sub, "u1");
    assert.equal(isJwtUnexpired(valid), true);
    assert.equal(isJwtUnexpired(expired), false);
    assert.equal(isJwtUnexpired("opaque-token"), false);
  });

  it("validates id_token nonce, iss, aud, and exp claims", () => {
    const futureExp = Math.floor(Date.now() / 1000) + 600;
    const baseClaims = {
      sub: "user-1",
      iss: "http://localhost:8080/oidc",
      aud: "demo-app",
      nonce: "nonce-123",
      exp: futureExp,
    };

    const validPayload = validateIdTokenClaims(makeJwt(baseClaims), {
      clientId: "demo-app",
      nonce: "nonce-123",
      issuer: "http://localhost:8080/oidc",
    });
    assert.equal(validPayload.sub, "user-1");

    assert.doesNotThrow(() =>
      validateIdTokenClaims(
        makeJwt({ ...baseClaims, aud: ["demo-app", "other"], azp: "demo-app" }),
        { clientId: "demo-app", nonce: "nonce-123", issuer: "http://localhost:8080/oidc/" }
      )
    );

    assert.throws(
      () =>
        validateIdTokenClaims(makeJwt({ ...baseClaims, nonce: "wrong" }), {
          clientId: "demo-app",
          nonce: "nonce-123",
          issuer: "http://localhost:8080/oidc",
        }),
      /nonce mismatch/i
    );

    assert.throws(
      () =>
        validateIdTokenClaims(makeJwt({ ...baseClaims, iss: "https://attacker.com" }), {
          clientId: "demo-app",
          nonce: "nonce-123",
          issuer: "http://localhost:8080/oidc",
        }),
      /issuer mismatch/i
    );

    assert.throws(
      () =>
        validateIdTokenClaims(makeJwt({ ...baseClaims, aud: "other-app" }), {
          clientId: "demo-app",
          nonce: "nonce-123",
          issuer: "http://localhost:8080/oidc",
        }),
      /audience mismatch/i
    );

    assert.throws(
      () =>
        validateIdTokenClaims(
          makeJwt({ ...baseClaims, exp: Math.floor(Date.now() / 1000) - 120 }),
          {
            clientId: "demo-app",
            nonce: "nonce-123",
            issuer: "http://localhost:8080/oidc",
          }
        ),
      /expired/i
    );
  });

  it("validates id_token during exchangeAuthorizationCode when expectedNonce/Issuer passed", async () => {
    const futureExp = Math.floor(Date.now() / 1000) + 600;
    const goodId = makeJwt({
      sub: "u1",
      iss: "http://localhost:8080/oidc",
      aud: "demo-app",
      nonce: "n1",
      exp: futureExp,
    });

    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          access_token: "opaque-acc",
          refresh_token: "ref-1",
          id_token: goodId,
          expires_in: 3600,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )) as typeof fetch;

    const tokens = await exchangeAuthorizationCode({
      baseUrl: "http://localhost:8080",
      clientId: "demo-app",
      code: "code-1",
      redirectUri: "http://localhost:3000/callback",
      codeVerifier: "verifier-1",
      expectedNonce: "n1",
      expectedIssuer: "http://localhost:8080/oidc",
    });
    assert.equal(tokens.access_token, "opaque-acc");

    await assert.rejects(
      () =>
        exchangeAuthorizationCode({
          baseUrl: "http://localhost:8080",
          clientId: "demo-app",
          code: "code-1",
          redirectUri: "http://localhost:3000/callback",
          codeVerifier: "verifier-1",
          expectedNonce: "different-nonce",
          expectedIssuer: "http://localhost:8080/oidc",
        }),
      /nonce mismatch/i
    );
  });

  it("isolates OIDC SDK cookie names and aligns storagePrefix vs cookiePrefix defaults", () => {
    const defaults = resolveOidcCookieNames();
    assert.equal(defaults.accessCookie, "angkorgate_oidc_token");
    assert.equal(defaults.refreshCookie, "angkorgate_oidc_refresh_token");
    assert.equal(defaults.idCookie, "angkorgate_oidc_id_token");
    assert.notEqual(defaults.accessCookie, "angkorgate_token");

    const custom = resolveOidcCookieNames("dental_clinic");
    assert.equal(custom.accessCookie, "dental_clinic_token");
    assert.equal(custom.refreshCookie, "dental_clinic_refresh_token");

    const { cookieMap, localMap } = installBrowserStorageMock();
    const store = createTokenStore("dental", true);
    store.saveTokens({
      access_token: "acc-1",
      refresh_token: "ref-1",
      expires_in: 600,
    });

    assert.equal(localMap.get("dental_access_token"), "acc-1");
    assert.equal(cookieMap.get("angkorgate_oidc_token"), "acc-1");
  });

  it("persists expiresAt for opaque tokens and detects expiration", () => {
    installBrowserStorageMock();
    const store = createTokenStore("app", true);

    store.saveTokens({
      access_token: "opaque-token-value",
      refresh_token: "ref-1",
      expires_in: 120,
    });
    assert.equal(store.isAccessTokenExpiring(30), false);
    assert.equal(store.isAccessTokenExpiring(150), true);

    const expAt = computeTokenExpiresAt({
      access_token: "opaque-token-value",
      expires_in: 60,
    }, 1_000_000);
    assert.equal(expAt, 1_060_000);
  });

  it("reconciles fresher server middleware cookies over stale localStorage", () => {
    const oldIat = Math.floor(Date.now() / 1000) - 4000;
    const oldExp = Math.floor(Date.now() / 1000) - 60;
    const newIat = Math.floor(Date.now() / 1000);
    const newExp = newIat + 3600;

    const staleJwt = makeJwt({ sub: "u1", iat: oldIat, exp: oldExp });
    const freshJwt = makeJwt({ sub: "u1", iat: newIat, exp: newExp });

    const { localMap, cookieMap } = installBrowserStorageMock();
    localMap.set("angkorgate_access_token", staleJwt);
    localMap.set("angkorgate_refresh_token", "stale-ref");
    localMap.set("angkorgate_expires_at", String(oldExp * 1000));
    localMap.set("angkorgate_updated_at", String(oldIat * 1000));

    cookieMap.set("angkorgate_oidc_token", encodeURIComponent(freshJwt));
    cookieMap.set("angkorgate_oidc_refresh_token", encodeURIComponent("fresh-ref"));

    const store = createTokenStore("angkorgate", true);
    assert.equal(store.getAccessToken(), freshJwt);
    assert.equal(store.getRefreshToken(), "fresh-ref");
    assert.equal(localMap.get("angkorgate_access_token"), freshJwt);
    assert.equal(localMap.get("angkorgate_refresh_token"), "fresh-ref");
  });

  it("maps extended AngkorGateUser claims (phone, roles, permissions)", () => {
    const user = claimsToAngkorGateUser({
      sub: "u-99",
      email: "doc@clinic.com",
      email_verified: true,
      name: "Dr. Sok",
      phone: "+85512345678",
      phone_verified: true,
      roles: ["DOCTOR"],
      permissions: ["patients:read", "patients:write"],
    });

    assert.ok(user);
    assert.equal(user.phone, "+85512345678");
    assert.equal(user.phoneVerified, true);
    assert.equal(user.emailVerified, true);
    assert.deepEqual(user.roles, ["DOCTOR"]);
    assert.deepEqual(user.permissions, ["patients:read", "patients:write"]);
  });

  it("supports refreshAccessToken, revokeOidcToken, and fetchOidcUser", async () => {
    const calls: Array<{ url: string; body?: string; auth?: string }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const headers = new Headers(init?.headers);
      calls.push({
        url,
        body: typeof init?.body === "string" ? init.body : undefined,
        auth: headers.get("Authorization") ?? undefined,
      });

      if (url.endsWith("/oidc/token")) {
        return new Response(JSON.stringify({ access_token: "new-acc", expires_in: 3600 }), {
          status: 200,
        });
      }
      if (url.endsWith("/oidc/revoke")) {
        return new Response("", { status: 200 });
      }
      if (url.endsWith("/oidc/me")) {
        return new Response(
          JSON.stringify({ sub: "u1", email: "a@b.com", roles: ["ADMIN"] }),
          { status: 200 }
        );
      }
      return new Response("Not found", { status: 404 });
    }) as typeof fetch;

    const refreshed = await refreshAccessToken({
      baseUrl: "http://localhost:8080/",
      clientId: "demo-app",
      refreshToken: "ref-1",
    });
    assert.equal(refreshed.access_token, "new-acc");

    await revokeOidcToken({
      baseUrl: "http://localhost:8080",
      clientId: "demo-app",
      token: "ref-1",
      tokenTypeHint: "refresh_token",
    });
    assert.ok(calls.some((c) => c.url === "http://localhost:8080/oidc/revoke"));

    const me = await fetchOidcUser("http://localhost:8080", "new-acc");
    assert.equal(me?.email, "a@b.com");
    assert.deepEqual(me?.roles, ["ADMIN"]);
  });

  it("createAuthFetch injects Bearer token and retries once on 401 after refresh", async () => {
    let currentToken = "expired-tok";
    let refreshCalls = 0;
    let unauthorizedCalls = 0;
    const seenAuthHeaders: Array<string | null> = [];

    const authFetch = createAuthFetch({
      baseUrl: "http://localhost:4001",
      getToken: async () => currentToken,
      refreshSession: async () => {
        refreshCalls++;
        currentToken = "fresh-tok";
        return { access_token: "fresh-tok", expires_in: 3600 };
      },
      onUnauthorized: () => {
        unauthorizedCalls++;
      },
      fetchImpl: (async (_input, init) => {
        const auth = new Headers(init?.headers).get("Authorization");
        seenAuthHeaders.push(auth);
        if (auth === "Bearer expired-tok") {
          return new Response(JSON.stringify({ error: "expired" }), { status: 401 });
        }
        return new Response(JSON.stringify({ ok: true }), { status: 200 });
      }) as typeof fetch,
    });

    const res = await authFetch("/patients");
    assert.equal(res.status, 200);
    assert.equal(refreshCalls, 1);
    assert.equal(unauthorizedCalls, 0);
    assert.deepEqual(seenAuthHeaders, ["Bearer expired-tok", "Bearer fresh-tok"]);
  });

  it("createAuthFetch skips Bearer header for untrusted cross-origin URLs and allows configured origins", async () => {
    const seen: Array<{ url: string; auth: string | null }> = [];
    const authFetch = createAuthFetch({
      baseUrl: "https://api.example.com",
      allowedOrigins: [
        "https://partner.example.com",
        "https://api.example.com@evil-userinfo.com",
      ],
      getToken: async () => "secret-bearer",
      fetchImpl: (async (input, init) => {
        seen.push({
          url: String(input),
          auth: new Headers(init?.headers).get("Authorization"),
        });
        return new Response("ok", { status: 200 });
      }) as typeof fetch,
    });

    await authFetch("https://api.example.com/v1/me");
    await authFetch("https://partner.example.com/data");
    await authFetch("https://evil.attacker.com/exfil");
    await authFetch("https://evil-userinfo.com/exfil");
    await authFetch("/\\evil.attacker.com/exfil");
    await authFetch("/v1/me\r\nX-Injected: 1");

    assert.deepEqual(seen, [
      { url: "https://api.example.com/v1/me", auth: "Bearer secret-bearer" },
      { url: "https://partner.example.com/data", auth: "Bearer secret-bearer" },
      { url: "https://evil.attacker.com/exfil", auth: null },
      { url: "https://evil-userinfo.com/exfil", auth: null },
      { url: "https://api.example.com/\\evil.attacker.com/exfil", auth: null },
      { url: "https://api.example.com/v1/me\r\nX-Injected: 1", auth: null },
    ]);
  });

  it("buildAuthorizationUrl blocks extraParams from overriding reserved OIDC parameters", async () => {
    const { url, transaction } = await buildAuthorizationUrl({
      baseUrl: "https://iam.example.com",
      clientId: "real-client",
      redirectUri: "https://app.example.com/cb",
      scope: "openid profile",
      extraParams: {
        client_id: "evil",
        redirect_uri: "https://evil.example.com/cb",
        response_type: "token",
        state: "bad-state",
        nonce: "bad-nonce",
        code_challenge: "bad",
        code_challenge_method: "plain",
        scope: "openid admin",
        custom_hint: "clinic-a",
      },
    });
    const parsed = new URL(url);
    assert.equal(parsed.searchParams.get("client_id"), "real-client");
    assert.equal(parsed.searchParams.get("redirect_uri"), "https://app.example.com/cb");
    assert.equal(parsed.searchParams.get("response_type"), "code");
    assert.equal(parsed.searchParams.get("state"), transaction.state);
    assert.equal(parsed.searchParams.get("nonce"), transaction.nonce);
    assert.equal(parsed.searchParams.get("code_challenge_method"), "S256");
    assert.equal(parsed.searchParams.get("scope"), "openid profile");
    assert.equal(parsed.searchParams.get("custom_hint"), "clinic-a");
  });
});
