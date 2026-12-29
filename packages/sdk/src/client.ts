import { AngkorGateError } from "./errors";
import { decodeJwtPayload } from "./oidc";
import { normalizeStringArray } from "./rbac";
import {
  ApiKeysResource,
  AppsResource,
  AuditResource,
  AuthResource,
  OAuthAdminResource,
  OidcResource,
  RbacResource,
  ScopesResource,
  SystemResource,
  TenantsResource,
  UsersResource,
  WebhooksResource,
  type SdkRequestOptions,
  type SdkTransport,
} from "./resources";
import type {
  AdminResetPasswordInput,
  AngkorGateClientConfig,
  AngkorGateSession,
  AngkorGateUser,
  AppRbacMode,
  CoreAuthResponse,
  CoreLoginResponse,
  CreateUserInput,
  DownloadedDocumentFile,
  IntrospectionResult,
  InviteUserInput,
  InviteUserResult,
  MessageResult,
  MfaChallengeDto,
  MfaLoginSuccessResponse,
  OidcDiscoveryDocument,
  OidcTokenSet,
  OpenApiDocument,
  PaginatedDirectoryResult,
  QueryUsersParams,
  RegisterInput,
  RevokeSessionsResult,
  TransferUserWorkspaceResult,
  UpdateProfileInput,
  UpdateUserInput,
  UserAssignedAppRecord,
  UserProfileRecord,
  UserRecord,
  VerifyTokenOptions,
} from "./types";

export { AngkorGateError } from "./errors";

export function isMfaChallenge(
  response: CoreLoginResponse
): response is MfaChallengeDto {
  return (
    typeof response === "object" &&
    response !== null &&
    "mfaRequired" in response &&
    response.mfaRequired === true
  );
}

interface CachedTokenEntry {
  user: AngkorGateUser;
  expiresAt: number;
}

interface JwkKey extends JsonWebKey {
  kid?: string;
  alg?: string;
  use?: string;
  crv?: string;
}

function base64UrlToUint8Array(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    "="
  );
  const binary =
    typeof atob === "function"
      ? atob(padded)
      : Buffer.from(padded, "base64").toString("binary");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value)
  );
  const bytes = new Uint8Array(digest);
  let hex = "";
  for (let i = 0; i < bytes.length; i++) {
    hex += bytes[i].toString(16).padStart(2, "0");
  }
  return hex;
}

function isApiKeyToken(token: string): boolean {
  return token.startsWith("ag_live_") || token.startsWith("ag_test_");
}

function assertSafeRelativePath(path: string, label: string): void {
  if (
    !path ||
    !path.startsWith("/") ||
    path.startsWith("//") ||
    path.includes("\\") ||
    /[\x00-\x1f\x7f]/.test(path)
  ) {
    throw new AngkorGateError(`${label} must be a relative path starting with "/"`, 400);
  }
}

function mapJwtAlgToWebCrypto(
  alg: string
): {
  kty: "RSA" | "EC";
  crv?: "P-256" | "P-384" | "P-521";
  importParams: RsaHashedImportParams | EcKeyImportParams;
  verifyParams: AlgorithmIdentifier | RsaPssParams | EcdsaParams;
} | null {
  switch (alg) {
    case "RS256":
      return {
        kty: "RSA",
        importParams: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        verifyParams: "RSASSA-PKCS1-v1_5",
      };
    case "RS384":
      return {
        kty: "RSA",
        importParams: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-384" },
        verifyParams: "RSASSA-PKCS1-v1_5",
      };
    case "RS512":
      return {
        kty: "RSA",
        importParams: { name: "RSASSA-PKCS1-v1_5", hash: "SHA-512" },
        verifyParams: "RSASSA-PKCS1-v1_5",
      };
    case "PS256":
      return {
        kty: "RSA",
        importParams: { name: "RSA-PSS", hash: "SHA-256" },
        verifyParams: { name: "RSA-PSS", saltLength: 32 },
      };
    case "PS384":
      return {
        kty: "RSA",
        importParams: { name: "RSA-PSS", hash: "SHA-384" },
        verifyParams: { name: "RSA-PSS", saltLength: 48 },
      };
    case "PS512":
      return {
        kty: "RSA",
        importParams: { name: "RSA-PSS", hash: "SHA-512" },
        verifyParams: { name: "RSA-PSS", saltLength: 64 },
      };
    case "ES256":
      return {
        kty: "EC",
        crv: "P-256",
        importParams: { name: "ECDSA", namedCurve: "P-256" },
        verifyParams: { name: "ECDSA", hash: "SHA-256" },
      };
    case "ES384":
      return {
        kty: "EC",
        crv: "P-384",
        importParams: { name: "ECDSA", namedCurve: "P-384" },
        verifyParams: { name: "ECDSA", hash: "SHA-384" },
      };
    case "ES512":
      return {
        kty: "EC",
        crv: "P-521",
        importParams: { name: "ECDSA", namedCurve: "P-521" },
        verifyParams: { name: "ECDSA", hash: "SHA-512" },
      };
    default:
      return null;
  }
}

const JWKS_FORCE_REFRESH_COOLDOWN_MS = 5_000;

function extractErrorMessage(
  payload: unknown,
  fallback: string
): string {
  if (payload && typeof payload === "object") {
    const record = payload as Record<string, unknown>;
    const msg = record.message ?? record.error_description ?? record.error;
    if (Array.isArray(msg)) {
      return msg.map(String).join("; ");
    }
    if (typeof msg === "string" && msg.trim()) {
      return msg;
    }
  }
  if (typeof payload === "string" && payload.trim()) {
    return payload;
  }
  return fallback;
}

export class AngkorGateClient {
  private readonly baseUrl: string;
  private readonly clientId?: string;
  private readonly clientSecret?: string;
  private readonly fetchFn: typeof fetch;
  private readonly tokenCacheTtlMs: number;
  private readonly tokenCacheMaxEntries: number;
  private readonly useJwks: boolean;
  private readonly jwksCacheTtlMs: number;
  private readonly issuer?: string | string[];
  private readonly audience?: string | string[];
  private readonly introspectOpaqueTokens: boolean;
  private readonly tenantId?: string;
  private readonly tenantSlug?: string;

  private readonly tokenCache = new Map<string, CachedTokenEntry>();
  private jwksCache: { keys: JwkKey[]; expiresAt: number } | null = null;
  private jwksLastForceRefreshAt = 0;

  readonly auth: AuthResource;
  readonly oidc: OidcResource;
  readonly oauthProviders: OAuthAdminResource;
  readonly users: UsersResource;
  readonly rbac: RbacResource;
  readonly webhooks: WebhooksResource;
  readonly audit: AuditResource;
  readonly apiKeys: ApiKeysResource;
  readonly apps: AppsResource;
  readonly scopes: ScopesResource;
  readonly system: SystemResource;
  readonly tenants: TenantsResource;

  constructor(config: AngkorGateClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/+$/, "");
    this.clientId = config.clientId;
    this.clientSecret = config.clientSecret;
    this.fetchFn = config.fetchImpl || fetch;
    this.tokenCacheTtlMs = config.tokenCacheTtlMs ?? 30_000;
    this.tokenCacheMaxEntries = config.tokenCacheMaxEntries ?? 1000;
    this.useJwks = config.useJwks ?? false;
    this.jwksCacheTtlMs = config.jwksCacheTtlMs ?? 300_000;
    this.issuer = config.issuer;
    this.audience = config.audience;
    this.introspectOpaqueTokens =
      config.introspectOpaqueTokens ?? Boolean(config.clientId && config.clientSecret);
    this.tenantId = config.tenantId?.trim() || undefined;
    this.tenantSlug = config.tenantSlug?.trim() || undefined;

    const transport: SdkTransport = {
      request: <T>(path: string, options?: SdkRequestOptions) =>
        this.requestApi<T>(path, options),
      download: (path: string, token?: string | null) =>
        this.downloadApi(path, token),
    };

    this.auth = new AuthResource(transport);
    this.oidc = new OidcResource(transport);
    this.oauthProviders = new OAuthAdminResource(transport);
    this.users = new UsersResource(transport);
    this.rbac = new RbacResource(transport);
    this.webhooks = new WebhooksResource(transport);
    this.audit = new AuditResource(transport);
    this.apiKeys = new ApiKeysResource(transport);
    this.apps = new AppsResource(transport);
    this.scopes = new ScopesResource(transport);
    this.system = new SystemResource(transport);
    this.tenants = new TenantsResource(transport);
  }

  /**
   * Returns a tenant-scoped client instance targeting the specified workspace UUID or slug
   * (`X-Tenant-Id` for UUIDs, `X-Tenant-Slug` for slugs).
   */
  forTenant(tenantIdOrSlug: string): AngkorGateClient {
    const trimmed = tenantIdOrSlug.trim();
    const isUuid =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
        trimmed
      );
    return new AngkorGateClient({
      baseUrl: this.baseUrl,
      clientId: this.clientId,
      clientSecret: this.clientSecret,
      fetchImpl: this.fetchFn,
      tokenCacheTtlMs: this.tokenCacheTtlMs,
      tokenCacheMaxEntries: this.tokenCacheMaxEntries,
      useJwks: this.useJwks,
      jwksCacheTtlMs: this.jwksCacheTtlMs,
      issuer: this.issuer,
      audience: this.audience,
      introspectOpaqueTokens: this.introspectOpaqueTokens,
      ...(isUuid ? { tenantId: trimmed } : { tenantSlug: trimmed }),
    });
  }

  clearTokenCache(): void {
    this.tokenCache.clear();
  }

  clearJwksCache(): void {
    this.jwksCache = null;
    this.jwksLastForceRefreshAt = 0;
  }

  private unwrapEnvelope<T>(payload: unknown): T {
    if (
      payload &&
      typeof payload === "object" &&
      "data" in payload &&
      (payload as { data?: T }).data !== undefined
    ) {
      return (payload as { data: T }).data;
    }
    return payload as T;
  }

  private buildAuthHeader(tokenOrApiKey: string): Record<string, string> {
    if (isApiKeyToken(tokenOrApiKey)) {
      return { "x-api-key": tokenOrApiKey };
    }
    return { Authorization: `Bearer ${tokenOrApiKey}` };
  }

  private async requestApi<T>(
    path: string,
    options: SdkRequestOptions = {}
  ): Promise<T> {
    const query = new URLSearchParams();
    if (options.query) {
      for (const [key, val] of Object.entries(options.query)) {
        if (val !== undefined && val !== null) {
          query.set(key, String(val));
        }
      }
    }
    const qs = query.toString();
    const separator = path.includes("?") ? "&" : "?";
    const url = `${this.baseUrl}${path}${qs ? `${separator}${qs}` : ""}`;

    const headers: Record<string, string> = {
      Accept: "application/json",
      ...(this.tenantId ? { "X-Tenant-Id": this.tenantId } : {}),
      ...(this.tenantSlug ? { "X-Tenant-Slug": this.tenantSlug } : {}),
      ...(options.token ? this.buildAuthHeader(options.token) : {}),
      ...(options.headers || {}),
    };

    let body: BodyInit | undefined;
    if (options.body !== undefined) {
      if (typeof FormData !== "undefined" && options.body instanceof FormData) {
        body = options.body;
      } else {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(options.body);
      }
    }

    const res = await this.fetchFn(url, {
      method: options.method || "GET",
      headers,
      body,
    });

    if (res.status === 204) {
      return undefined as T;
    }

    const text = await res.text().catch(() => "");
    let parsed: unknown = null;
    if (text) {
      try {
        parsed = JSON.parse(text);
      } catch {
        parsed = text;
      }
    }

    if (!res.ok) {
      throw new AngkorGateError(
        extractErrorMessage(parsed, `Request failed (${res.status})`),
        res.status,
        parsed
      );
    }

    if (options.unwrap === false) {
      return parsed as T;
    }
    return this.unwrapEnvelope<T>(parsed);
  }

  private async downloadApi(
    path: string,
    token?: string | null
  ): Promise<DownloadedDocumentFile> {
    const headers: Record<string, string> = {
      ...(this.tenantId ? { "X-Tenant-Id": this.tenantId } : {}),
      ...(this.tenantSlug ? { "X-Tenant-Slug": this.tenantSlug } : {}),
      ...(token ? this.buildAuthHeader(token) : {}),
    };
    const res = await this.fetchFn(`${this.baseUrl}${path}`, {
      method: "GET",
      headers,
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      let parsed: unknown = text || null;
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = text;
        }
      }
      throw new AngkorGateError(
        extractErrorMessage(parsed, `Download failed (${res.status})`),
        res.status,
        parsed
      );
    }
    return {
      data: await res.arrayBuffer(),
      contentType:
        res.headers.get("content-type") || "application/octet-stream",
      contentDisposition: res.headers.get("content-disposition"),
    };
  }

  private basicAuthHeader(clientId?: string, clientSecret?: string): string {
    const id = clientId ?? this.clientId;
    const secret = clientSecret ?? this.clientSecret;
    if (!id || !secret) {
      throw new AngkorGateError(
        "clientId and clientSecret are required for this operation",
        400
      );
    }
    const raw = `${id}:${secret}`;
    const encoded =
      typeof btoa === "function"
        ? btoa(raw)
        : Buffer.from(raw, "utf-8").toString("base64");
    return `Basic ${encoded}`;
  }

  private userFromClaims(claims: Record<string, unknown>): AngkorGateUser | null {
    const sub =
      typeof claims.sub === "string" && claims.sub
        ? claims.sub
        : typeof claims.id === "string" && claims.id
          ? claims.id
          : null;
    if (!sub) return null;

    const emailVerified =
      typeof claims.email_verified === "boolean"
        ? claims.email_verified
        : typeof claims.isEmailVerified === "boolean"
          ? claims.isEmailVerified
          : undefined;

    const phone =
      typeof claims.phone === "string"
        ? claims.phone
        : typeof claims.phone_number === "string"
          ? claims.phone_number
          : claims.phone === null
            ? null
            : undefined;

    const phoneVerified =
      typeof claims.phone_verified === "boolean"
        ? claims.phone_verified
        : typeof claims.isPhoneVerified === "boolean"
          ? claims.isPhoneVerified
          : undefined;

    return {
      id: sub,
      sub,
      email: typeof claims.email === "string" ? claims.email : null,
      name:
        typeof claims.name === "string"
          ? claims.name
          : typeof claims.fullName === "string"
            ? claims.fullName
            : typeof claims.preferred_username === "string"
              ? claims.preferred_username
              : null,
      preferredUsername:
        typeof claims.preferred_username === "string"
          ? claims.preferred_username
          : null,
      emailVerified,
      ...(phone !== undefined ? { phone } : {}),
      ...(phoneVerified !== undefined ? { phoneVerified } : {}),
      ...(typeof claims.mfaEnabled === "boolean"
        ? { mfaEnabled: claims.mfaEnabled }
        : {}),
      ...(typeof claims.passkeysCount === "number"
        ? { passkeysCount: claims.passkeysCount }
        : {}),
      ...(typeof claims.createdAt === "string"
        ? { createdAt: claims.createdAt }
        : {}),
      ...((): { rbacMode?: AppRbacMode } => {
        const mode =
          claims.rbac_mode ??
          claims["https://angkorgate.com/rbac_mode"] ??
          claims.rbacMode;
        return mode === "CENTRALIZED" || mode === "APP_LOCAL"
          ? { rbacMode: mode }
          : {};
      })(),
      roles: normalizeStringArray(
        claims.roles ?? claims["https://angkorgate.com/roles"]
      ),
      permissions: normalizeStringArray(
        claims.permissions ?? claims["https://angkorgate.com/permissions"]
      ),
      claims,
    };
  }

  private async getJwksKeys(forceRefresh = false): Promise<JwkKey[]> {
    const now = Date.now();
    if (!forceRefresh && this.jwksCache && this.jwksCache.expiresAt > now) {
      return this.jwksCache.keys;
    }
    if (
      forceRefresh &&
      this.jwksCache &&
      now - this.jwksLastForceRefreshAt < JWKS_FORCE_REFRESH_COOLDOWN_MS
    ) {
      return this.jwksCache.keys;
    }
    if (forceRefresh) {
      this.jwksLastForceRefreshAt = now;
    }

    const res = await this.fetchFn(`${this.baseUrl}/oidc/jwks`, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    if (!res.ok) {
      throw new AngkorGateError(
        `Failed to fetch JWKS (${res.status})`,
        res.status
      );
    }

    const body = (await res.json()) as { keys?: JwkKey[] };
    const keys = Array.isArray(body?.keys) ? body.keys : [];
    this.jwksCache = {
      keys,
      expiresAt: now + this.jwksCacheTtlMs,
    };
    return keys;
  }

  private matchesExpectedClaim(
    actual: unknown,
    expected: string | string[] | undefined
  ): boolean {
    if (!expected) return true;
    const allowed = Array.isArray(expected) ? expected : [expected];
    if (allowed.length === 0) return true;
    if (Array.isArray(actual)) {
      return actual.some((item) => typeof item === "string" && allowed.includes(item));
    }
    return typeof actual === "string" && allowed.includes(actual);
  }

  private async verifyJwtWithJwks(
    token: string,
    options?: VerifyTokenOptions
  ): Promise<{ matched: boolean; user: AngkorGateUser | null }> {
    const parts = token.split(".");
    if (parts.length !== 3) {
      return { matched: false, user: null };
    }

    let header: { alg?: string; kid?: string };
    try {
      const headerJson = new TextDecoder().decode(base64UrlToUint8Array(parts[0]));
      header = JSON.parse(headerJson) as { alg?: string; kid?: string };
    } catch {
      return { matched: false, user: null };
    }

    if (!header || typeof header.alg !== "string" || !header.alg) {
      return { matched: true, user: null };
    }

    const alg = header.alg;
    const cryptoAlg = mapJwtAlgToWebCrypto(alg);
    if (!cryptoAlg) {
      return { matched: true, user: null };
    }

    const kid = typeof header.kid === "string" && header.kid ? header.kid : undefined;
    const matchesJwk = (k: JwkKey): boolean => {
      if (k.kty !== cryptoAlg.kty) return false;
      if (k.use && k.use !== "sig") return false;
      if (k.alg && k.alg !== alg) return false;
      if (cryptoAlg.crv && k.crv !== cryptoAlg.crv) return false;
      if (kid && k.kid !== kid) return false;
      return true;
    };

    let keys = await this.getJwksKeys(false);
    let jwk = keys.find(matchesJwk);

    if (!jwk && kid) {
      keys = await this.getJwksKeys(true);
      jwk = keys.find(matchesJwk);
    }

    if (!jwk) {
      return { matched: true, user: null };
    }

    let key: CryptoKey;
    try {
      key = await crypto.subtle.importKey(
        "jwk",
        jwk,
        cryptoAlg.importParams,
        false,
        ["verify"]
      );
    } catch {
      return { matched: true, user: null };
    }

    const signingInput = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const signature = base64UrlToUint8Array(parts[2]);

    const isValidSig = await crypto.subtle.verify(
      cryptoAlg.verifyParams,
      key,
      signature as unknown as BufferSource,
      signingInput
    );

    if (!isValidSig) {
      return { matched: true, user: null };
    }

    const payload = decodeJwtPayload<Record<string, unknown>>(token);
    if (!payload) {
      return { matched: true, user: null };
    }

    const nowSec = Math.floor(Date.now() / 1000);
    if (
      typeof payload.exp !== "number" ||
      !Number.isFinite(payload.exp) ||
      payload.exp <= nowSec
    ) {
      return { matched: true, user: null };
    }
    if (typeof payload.nbf === "number" && payload.nbf > nowSec) {
      return { matched: true, user: null };
    }

    const expectedIssuer = options?.issuer ?? this.issuer;
    if (!this.matchesExpectedClaim(payload.iss, expectedIssuer)) {
      return { matched: true, user: null };
    }

    const expectedAudience = options?.audience ?? this.audience;
    if (!this.matchesExpectedClaim(payload.aud, expectedAudience)) {
      return { matched: true, user: null };
    }

    return { matched: true, user: this.userFromClaims(payload) };
  }

  async getDiscovery(): Promise<OidcDiscoveryDocument> {
    const res = await this.fetchFn(
      `${this.baseUrl}/oidc/.well-known/openid-configuration`,
      { headers: { Accept: "application/json" } }
    );
    if (!res.ok) {
      throw new AngkorGateError(
        `Failed to fetch OIDC discovery (${res.status})`,
        res.status
      );
    }
    return (await res.json()) as OidcDiscoveryDocument;
  }

  /**
   * Verifies an AngkorGate Bearer token or API key:
   * 1. Checks short-lived SHA-256 TTL cache (when `tokenCacheTtlMs > 0`).
   * 2. If `ag_live_` / `ag_test_` (or `options.isApiKey`), verifies via `x-api-key` against UnifiedAuthGuard endpoints.
   * 3. If `useJwks` is enabled and token is a 3-part JWT, verifies locally against `/oidc/jwks` (with optional `issuer`/`audience`).
   * 4. Otherwise verifies via `GET /oidc/me` -> `GET /auth/me` (throwing `AngkorGateError` on 5xx upstream failures).
   * 5. For opaque tokens rejected by `/oidc/me` & `/auth/me`, falls back to `POST /oidc/introspect` when `clientId` + `clientSecret` are configured.
   */
  async verifyToken(
    token: string,
    options?: VerifyTokenOptions
  ): Promise<AngkorGateUser | null> {
    if (!token) return null;

    const now = Date.now();
    let cacheKey: string | null = null;

    if (this.tokenCacheTtlMs > 0) {
      const scopeSalt =
        options?.issuer || options?.audience || options?.isApiKey
          ? JSON.stringify({
              iss: options.issuer,
              aud: options.audience,
              api: options.isApiKey,
            })
          : "";
      cacheKey = await sha256Hex(`${token}${scopeSalt}`);
      const cached = this.tokenCache.get(cacheKey);
      if (cached && cached.expiresAt > now) {
        return cached.user;
      }
      if (cached) {
        this.tokenCache.delete(cacheKey);
      }
    }

    let resolvedUser: AngkorGateUser | null = null;

    if (options?.isApiKey || isApiKeyToken(token)) {
      resolvedUser = await this.verifyApiKey(token, options);
    } else if (this.useJwks && token.split(".").length === 3) {
      try {
        const jwksResult = await this.verifyJwtWithJwks(token, options);
        resolvedUser = jwksResult.matched ? jwksResult.user : null;
      } catch (err) {
        if (err instanceof AngkorGateError && err.status >= 500) {
          throw err;
        }
        resolvedUser = null;
      }
    } else {
      resolvedUser = await this.verifyRemotely(token);
      if (
        !resolvedUser &&
        this.introspectOpaqueTokens &&
        this.clientId &&
        this.clientSecret &&
        token.split(".").length !== 3
      ) {
        resolvedUser = await this.verifyViaIntrospection(token);
      }
    }

    if (resolvedUser && cacheKey && this.tokenCacheTtlMs > 0) {
      let expiresAt = now + this.tokenCacheTtlMs;
      const exp = resolvedUser.claims?.exp;
      if (typeof exp === "number") {
        expiresAt = Math.min(expiresAt, exp * 1000);
      }
      if (expiresAt > now) {
        if (this.tokenCache.size >= this.tokenCacheMaxEntries) {
          const oldestKey = this.tokenCache.keys().next().value;
          if (oldestKey !== undefined) {
            this.tokenCache.delete(oldestKey);
          }
        }
        this.tokenCache.set(cacheKey, { user: resolvedUser, expiresAt });
      }
    }

    return resolvedUser;
  }

  private async verifyRemotely(token: string): Promise<AngkorGateUser | null> {
    const oidcRes = await this.fetchFn(`${this.baseUrl}/oidc/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });

    if (oidcRes.ok) {
      const claims = (await oidcRes.json()) as Record<string, unknown>;
      const user = this.userFromClaims(claims);
      if (user) return user;
    } else if (oidcRes.status >= 500) {
      const errBody = await oidcRes.json().catch(() => null);
      throw new AngkorGateError(
        extractErrorMessage(
          errBody,
          `AngkorGate /oidc/me upstream error (${oidcRes.status})`
        ),
        oidcRes.status,
        errBody
      );
    }

    const authRes = await this.fetchFn(`${this.baseUrl}/auth/me`, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });

    if (!authRes.ok) {
      if (authRes.status >= 500) {
        const errBody = await authRes.json().catch(() => null);
        throw new AngkorGateError(
          extractErrorMessage(
            errBody,
            `AngkorGate /auth/me upstream error (${authRes.status})`
          ),
          authRes.status,
          errBody
        );
      }
      return null;
    }

    const raw = await authRes.json();
    const profile = this.unwrapEnvelope<Record<string, unknown>>(raw);
    if (!profile || typeof profile !== "object") {
      return null;
    }

    return this.userFromClaims(profile);
  }

  private async verifyViaIntrospection(
    token: string
  ): Promise<AngkorGateUser | null> {
    try {
      const intro = await this.introspectToken(token);
      if (!intro || !intro.active) {
        return null;
      }
      const sub =
        typeof intro.sub === "string" && intro.sub
          ? intro.sub
          : typeof intro.client_id === "string" && intro.client_id
            ? intro.client_id
            : null;
      if (!sub) return null;
      return this.userFromClaims({ ...intro, sub });
    } catch (err) {
      if (err instanceof AngkorGateError && err.status >= 500) {
        throw err;
      }
      return null;
    }
  }

  private async verifyApiKey(
    apiKey: string,
    options?: VerifyTokenOptions
  ): Promise<AngkorGateUser | null> {
    const primaryPath = options?.apiKeyVerifyPath || "/users?limit=1";
    assertSafeRelativePath(primaryPath, "apiKeyVerifyPath");
    const probe = async (path: string) =>
      this.fetchFn(`${this.baseUrl}${path}`, {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          Accept: "application/json",
        },
      });

    const buildApiKeyUser = (): AngkorGateUser => {
      const keyPrefix = apiKey.slice(0, 12);
      return {
        id: `apikey:${keyPrefix}`,
        sub: `apikey:${keyPrefix}`,
        email: null,
        name: "API Key",
        roles: ["DEVELOPER", "API_KEY"],
        permissions: [],
        claims: {
          isApiKey: true,
          keyPrefix,
        },
      };
    };

    const res = await probe(primaryPath);
    if (res.status >= 500) {
      const errBody = await res.json().catch(() => null);
      throw new AngkorGateError(
        extractErrorMessage(
          errBody,
          `AngkorGate API key verification upstream error (${res.status})`
        ),
        res.status,
        errBody
      );
    }

    if (res.ok) {
      const raw = await res.json().catch(() => null);
      const unwrapped = this.unwrapEnvelope<Record<string, unknown> | null>(raw);
      if (
        unwrapped &&
        typeof unwrapped === "object" &&
        typeof unwrapped.sub === "string"
      ) {
        return this.userFromClaims(unwrapped) ?? buildApiKeyUser();
      }
      return buildApiKeyUser();
    }

    if (res.status === 403 && !options?.apiKeyVerifyPath) {
      const fallbackRes = await probe("/rbac/roles?limit=1");
      if (fallbackRes.status >= 500) {
        const errBody = await fallbackRes.json().catch(() => null);
        throw new AngkorGateError(
          extractErrorMessage(
            errBody,
            `AngkorGate API key verification upstream error (${fallbackRes.status})`
          ),
          fallbackRes.status,
          errBody
        );
      }
      if (fallbackRes.ok) {
        return buildApiKeyUser();
      }
      return null;
    }

    return null;
  }

  /**
   * M2M Client Credentials token grant (POST /oidc/token).
   */
  async getClientCredentialsToken(options?: {
    clientId?: string;
    clientSecret?: string;
    scope?: string;
  }): Promise<OidcTokenSet> {
    const auth = this.basicAuthHeader(options?.clientId, options?.clientSecret);
    const body = new URLSearchParams({
      grant_type: "client_credentials",
      ...(options?.scope ? { scope: options.scope } : {}),
    });

    const res = await this.fetchFn(`${this.baseUrl}/oidc/token`, {
      method: "POST",
      headers: {
        Authorization: auth,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: body.toString(),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new AngkorGateError(
        `Client credentials grant failed (${res.status})`,
        res.status,
        data
      );
    }

    return data as OidcTokenSet;
  }

  /**
   * RFC 7662 token introspection (POST /oidc/introspect).
   */
  async introspectToken(
    token: string,
    options?: { clientId?: string; clientSecret?: string }
  ): Promise<IntrospectionResult> {
    const auth = this.basicAuthHeader(options?.clientId, options?.clientSecret);
    const res = await this.fetchFn(`${this.baseUrl}/oidc/introspect`, {
      method: "POST",
      headers: {
        Authorization: auth,
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({ token }).toString(),
    });

    const data = await res.json().catch(() => null);
    if (!res.ok) {
      throw new AngkorGateError(
        `Token introspection failed (${res.status})`,
        res.status,
        data
      );
    }
    return data as IntrospectionResult;
  }

  /**
   * RFC 7009 token revocation (POST /oidc/revoke).
   */
  async revokeToken(
    token: string,
    options?: { clientId?: string; clientSecret?: string }
  ): Promise<void> {
    const headers: Record<string, string> = {
      "Content-Type": "application/x-www-form-urlencoded",
    };
    const body = new URLSearchParams({ token });

    const id = options?.clientId ?? this.clientId;
    const secret = options?.clientSecret ?? this.clientSecret;
    if (id && secret) {
      headers.Authorization = this.basicAuthHeader(id, secret);
    } else if (id) {
      body.set("client_id", id);
    }

    const res = await this.fetchFn(`${this.baseUrl}/oidc/revoke`, {
      method: "POST",
      headers,
      body: body.toString(),
    });

    if (!res.ok) {
      throw new AngkorGateError(
        `Token revocation failed (${res.status})`,
        res.status
      );
    }
  }

  // --- Top-level Auth & Session Convenience Methods ---

  login(credentials: {
    email?: string;
    phone?: string;
    password: string;
  }): Promise<CoreLoginResponse> {
    return this.auth.login(credentials);
  }

  loginMfa(
    mfaTokenOrInput: string | { mfaToken: string; code: string },
    code?: string
  ): Promise<MfaLoginSuccessResponse> {
    if (typeof mfaTokenOrInput === "string") {
      return this.auth.loginMfa(mfaTokenOrInput, code || "");
    }
    return this.auth.loginMfa(mfaTokenOrInput.mfaToken, mfaTokenOrInput.code);
  }

  register(input: RegisterInput): Promise<CoreAuthResponse> {
    return this.auth.register(input);
  }

  refresh(refreshToken: string): Promise<CoreAuthResponse> {
    return this.auth.refresh(refreshToken);
  }

  logout(refreshToken: string): Promise<void> {
    return this.auth.logout(refreshToken);
  }

  logoutAll(accessToken: string): Promise<void> {
    return this.auth.logoutAll(accessToken);
  }

  getMe(accessToken: string): Promise<UserProfileRecord> {
    return this.auth.getMe(accessToken);
  }

  updateMe(
    accessToken: string,
    input: UpdateProfileInput
  ): Promise<UserProfileRecord> {
    return this.auth.updateMe(accessToken, input);
  }

  getMyPermissions(accessToken: string): Promise<string[]> {
    return this.auth.getMyPermissions(accessToken);
  }

  changePassword(
    accessToken: string,
    oldPassword: string,
    newPassword: string
  ): Promise<void> {
    return this.auth.changePassword(accessToken, { oldPassword, newPassword });
  }

  verifyEmail(token: string): Promise<MessageResult> {
    return this.auth.verifyEmail(token);
  }

  forgotPassword(email: string): Promise<MessageResult> {
    return this.auth.forgotPassword(email);
  }

  resetPassword(token: string, newPassword: string): Promise<MessageResult> {
    return this.auth.resetPassword({ token, newPassword });
  }

  acceptInvite(
    token: string,
    password: string
  ): Promise<MessageResult | CoreAuthResponse> {
    return this.auth.acceptInvite({ token, password });
  }

  listSessions(
    accessToken: string,
    currentRefreshToken?: string
  ): Promise<AngkorGateSession[]> {
    return this.auth.listSessions(accessToken, currentRefreshToken);
  }

  revokeSession(accessToken: string, sessionId: string): Promise<void> {
    return this.auth.revokeSession(accessToken, sessionId);
  }

  revokeOtherSessions(
    accessToken: string,
    currentRefreshToken: string
  ): Promise<RevokeSessionsResult> {
    return this.auth.revokeOtherSessions(accessToken, currentRefreshToken);
  }

  // --- Top-level Users Open API Convenience Methods ---

  listUsers(
    tokenOrApiKey: string,
    params?: QueryUsersParams
  ): Promise<PaginatedDirectoryResult<UserRecord>> {
    return this.users.list(tokenOrApiKey, params);
  }

  getUser(
    tokenOrApiKey: string,
    id: string,
    fields?: string[]
  ): Promise<UserRecord> {
    return this.users.get(tokenOrApiKey, id, fields);
  }

  createUser(
    tokenOrApiKey: string,
    input: CreateUserInput
  ): Promise<UserRecord> {
    return this.users.create(tokenOrApiKey, input);
  }

  inviteUser(
    tokenOrApiKey: string,
    input: InviteUserInput
  ): Promise<InviteUserResult> {
    return this.users.invite(tokenOrApiKey, input);
  }

  updateUser(
    tokenOrApiKey: string,
    id: string,
    input: UpdateUserInput
  ): Promise<UserRecord> {
    return this.users.update(tokenOrApiKey, id, input);
  }

  deleteUser(tokenOrApiKey: string, id: string): Promise<void> {
    return this.users.delete(tokenOrApiKey, id);
  }

  getUserRoles(tokenOrApiKey: string, id: string): Promise<string[]> {
    return this.users.getRoles(tokenOrApiKey, id);
  }

  unlockUser(tokenOrApiKey: string, id: string): Promise<void> {
    return this.users.unlock(tokenOrApiKey, id);
  }

  resetUserPassword(
    tokenOrApiKey: string,
    id: string,
    input: AdminResetPasswordInput
  ): Promise<void> {
    return this.users.resetPassword(tokenOrApiKey, id, input);
  }

  activateUser(tokenOrApiKey: string, id: string): Promise<void> {
    return this.users.activate(tokenOrApiKey, id);
  }

  deactivateUser(tokenOrApiKey: string, id: string): Promise<void> {
    return this.users.deactivate(tokenOrApiKey, id);
  }

  listUserSessions(
    tokenOrApiKey: string,
    userId: string,
    currentRefreshToken?: string
  ): Promise<AngkorGateSession[]> {
    return this.users.listSessions(tokenOrApiKey, userId, currentRefreshToken);
  }

  revokeOtherUserSessions(
    tokenOrApiKey: string,
    userId: string,
    input: { currentRefreshToken?: string; keepSessionId?: string }
  ): Promise<RevokeSessionsResult> {
    return this.users.revokeOtherSessions(tokenOrApiKey, userId, input);
  }

  revokeAllUserSessions(
    tokenOrApiKey: string,
    userId: string
  ): Promise<RevokeSessionsResult> {
    return this.users.revokeAllSessions(tokenOrApiKey, userId);
  }

  revokeUserSession(
    tokenOrApiKey: string,
    userId: string,
    sessionId: string
  ): Promise<void> {
    return this.users.revokeSession(tokenOrApiKey, userId, sessionId);
  }

  listUserApps(
    tokenOrApiKey: string,
    userId: string
  ): Promise<UserAssignedAppRecord[]> {
    return this.users.listApps(tokenOrApiKey, userId);
  }

  setUserApps(
    tokenOrApiKey: string,
    userId: string,
    appCodes: string[]
  ): Promise<UserAssignedAppRecord[]> {
    return this.users.setApps(tokenOrApiKey, userId, appCodes);
  }

  transferUserWorkspace(
    tokenOrApiKey: string,
    userId: string,
    targetTenantId: string,
    sourceTenantId?: string
  ): Promise<TransferUserWorkspaceResult> {
    return this.users.transferWorkspace(
      tokenOrApiKey,
      userId,
      targetTenantId,
      sourceTenantId
    );
  }

  async getClientRbacMode(appCode?: string): Promise<AppRbacMode> {
    const code = appCode || this.clientId;
    if (!code) {
      throw new AngkorGateError(
        "appCode or clientId is required for getClientRbacMode",
        400
      );
    }
    const res = await this.fetchFn(
      `${this.baseUrl}/oidc/clients/${encodeURIComponent(code)}/rbac-mode`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
      }
    );
    if (!res.ok) {
      throw new AngkorGateError(
        `Failed to fetch RBAC mode (${res.status})`,
        res.status
      );
    }
    const data = (await res.json()) as { rbacMode?: string };
    return data?.rbacMode === "CENTRALIZED" ? "CENTRALIZED" : "APP_LOCAL";
  }

  /**
   * Fetches AngkorGate's live OpenAPI 3.0 JSON specification (`/api-json`)
   * for schema discovery, Swagger federation, or client code generation.
   */
  async getOpenApiSpec(path = "/api-json"): Promise<OpenApiDocument> {
    assertSafeRelativePath(path, "OpenAPI spec path");
    const res = await this.fetchFn(`${this.baseUrl}${path}`, {
      headers: { Accept: "application/json" },
    });
    if (!res.ok) {
      throw new AngkorGateError(
        `Failed to fetch OpenAPI spec (${res.status})`,
        res.status
      );
    }
    return (await res.json()) as OpenApiDocument;
  }
}
