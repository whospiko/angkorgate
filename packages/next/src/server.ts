import { NextResponse, type NextRequest } from "next/server";
import type {
  AngkorGateUser,
} from "@angkorgate/react";

if (typeof window !== "undefined") {
  throw new Error(
    "@angkorgate/nextjs/server cannot be imported from a Client Component module. It should only be used from a Server Component, Route Handler, or Middleware."
  );
}

// ---------------------------------------------------------------------------
// Errors
// ---------------------------------------------------------------------------

export class AngkorGateUpstreamError extends Error {
  readonly status: number;
  readonly endpoint: string;

  constructor(message: string, status: number, endpoint: string) {
    super(message);
    this.name = "AngkorGateUpstreamError";
    this.status = status;
    this.endpoint = endpoint;
  }
}

export class AngkorGateAuthError extends Error {
  readonly status: number;
  readonly code: "UNAUTHORIZED" | "FORBIDDEN";

  constructor(
    message: string,
    status: 401 | 403 = 401,
    code: "UNAUTHORIZED" | "FORBIDDEN" = status === 403
      ? "FORBIDDEN"
      : "UNAUTHORIZED"
  ) {
    super(message);
    this.name = "AngkorGateAuthError";
    this.status = status;
    this.code = code;
  }
}

class JwksUnavailableError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Environment, Cookies & URL Helpers
// ---------------------------------------------------------------------------

function resolveBaseUrl(baseUrl?: string): string | undefined {
  const raw =
    baseUrl ||
    process.env.ANGKORGATE_URL ||
    process.env.NEXT_PUBLIC_ANGKORGATE_URL;
  return raw ? raw.replace(/\/+$/, "") : undefined;
}

function resolveClientId(clientId?: string): string | undefined {
  return (
    clientId ||
    process.env.ANGKORGATE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_ANGKORGATE_CLIENT_ID ||
    process.env.NEXT_PUBLIC_OIDC_CLIENT_ID ||
    undefined
  );
}

export function resolveOidcCookieNames(cookiePrefix?: string) {
  const clean = (cookiePrefix || "angkorgate_oidc").replace(/_+$/, "");
  return {
    accessCookie: `${clean}_token`,
    refreshCookie: `${clean}_refresh_token`,
    idCookie: `${clean}_id_token`,
    updatedAtCookie: `${clean}_updated_at`,
  };
}

function extractBearerToken(headers?: Headers | null): string | null {
  if (!headers) return null;
  const authHeader = headers.get("authorization");
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match?.[1]?.trim() || null;
}

function isApiKeyToken(token: string): boolean {
  return token.startsWith("ag_live_") || token.startsWith("ag_test_");
}

function extractApiKeyHeader(
  headers?: Headers | null,
  headerName = "x-api-key"
): string | null {
  if (!headers) return null;
  const val = headers.get(headerName)?.trim();
  return val || null;
}

function extractRequestCredential(
  headers: Headers | null | undefined,
  cookieToken: string | null,
  allowApiKey = true,
  apiKeyHeader = "x-api-key"
): { token: string; isApiKey: boolean } | null {
  const bearer = extractBearerToken(headers);
  if (bearer) {
    const isApiKey = isApiKeyToken(bearer);
    if (isApiKey && !allowApiKey) return null;
    return { token: bearer, isApiKey };
  }

  if (allowApiKey) {
    const apiKey = extractApiKeyHeader(headers, apiKeyHeader);
    if (apiKey) {
      return { token: apiKey, isApiKey: true };
    }
  }

  if (cookieToken) {
    return { token: cookieToken, isApiKey: false };
  }

  return null;
}

function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const trimmed = pathname.trim();
  if (trimmed.length > 1) {
    return trimmed.replace(/\/+$/, "") || "/";
  }
  return trimmed || "/";
}

function sanitizeRedirectTo(
  target?: string | null,
  fallback = "/"
): string {
  if (typeof target !== "string") return fallback;
  const trimmed = target.trim();
  if (!trimmed) return fallback;
  if (/[\r\n\0]/.test(trimmed)) return fallback;
  if (
    !trimmed.startsWith("/") ||
    trimmed.startsWith("//") ||
    trimmed.startsWith("/\\")
  ) {
    return fallback;
  }
  try {
    const parsed = new URL(trimmed, "http://angkorgate.local");
    if (parsed.origin !== "http://angkorgate.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

function isHttpsRequest(request: NextRequest): boolean {
  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  if (forwardedProto) {
    return forwardedProto === "https";
  }
  return request.nextUrl.protocol === "https:";
}

// ---------------------------------------------------------------------------
// Claims Normalization & RBAC Helpers
// ---------------------------------------------------------------------------

function normalizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === "string");
}

function asPlainObject(val: unknown): Record<string, unknown> | null {
  if (!val || typeof val !== "object" || Array.isArray(val)) return null;
  return val as Record<string, unknown>;
}

function mapClaimsToUser(
  claims: Record<string, unknown> | null | undefined,
  options: { requireSub?: boolean } = {}
): AngkorGateUser | null {
  if (!claims || typeof claims !== "object") return null;
  const sub =
    typeof claims.sub === "string" && claims.sub
      ? claims.sub
      : !options.requireSub && typeof claims.id === "string" && claims.id
        ? claims.id
        : null;
  if (!sub) return null;

  const picture =
    typeof claims.picture === "string"
      ? claims.picture
      : typeof claims.avatarUrl === "string"
        ? claims.avatarUrl
        : null;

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
    picture,
    avatarUrl: picture,
    emailVerified:
      typeof claims.email_verified === "boolean"
        ? claims.email_verified
        : typeof claims.isEmailVerified === "boolean"
          ? claims.isEmailVerified
          : undefined,
    phone:
      typeof claims.phone === "string"
        ? claims.phone
        : typeof claims.phone_number === "string"
          ? claims.phone_number
          : null,
    phoneVerified:
      typeof claims.phone_verified === "boolean"
        ? claims.phone_verified
        : typeof claims.isPhoneVerified === "boolean"
          ? claims.isPhoneVerified
          : undefined,
    roles: normalizeStringArray(
      claims.roles ?? claims["https://angkorgate.com/roles"]
    ),
    appRoles:
      claims.app_roles !== undefined ||
      claims["https://angkorgate.com/app_roles"] !== undefined
        ? normalizeStringArray(
            claims.app_roles ?? claims["https://angkorgate.com/app_roles"]
          )
        : undefined,
    permissions: normalizeStringArray(
      claims.permissions ?? claims["https://angkorgate.com/permissions"]
    ),
    claims,
  };
}

export interface AngkorGateRbacHelpers {
  hasRole: (role: string) => boolean;
  hasAnyRole: (roles: string[]) => boolean;
  hasAllRoles: (roles: string[]) => boolean;
  hasPermission: (permission: string) => boolean;
  hasAnyPermission: (permissions: string[]) => boolean;
  hasAllPermissions: (permissions: string[]) => boolean;
}

function buildRbacHelpers(user: AngkorGateUser | null): AngkorGateRbacHelpers {
  const roleSet = new Set((user?.roles ?? []).map((r) => r.toUpperCase()));
  const permSet = new Set(user?.permissions ?? []);

  const hasRole = (role: string): boolean =>
    Boolean(user) && roleSet.has(role.toUpperCase());
  const hasAnyRole = (roles: string[]): boolean =>
    Boolean(user) && roles.length > 0 && roles.some(hasRole);
  const hasAllRoles = (roles: string[]): boolean =>
    Boolean(user) && roles.every(hasRole);
  const hasPermission = (permission: string): boolean =>
    Boolean(user) && permSet.has(permission);
  const hasAnyPermission = (permissions: string[]): boolean =>
    Boolean(user) && permissions.length > 0 && permissions.some(hasPermission);
  const hasAllPermissions = (permissions: string[]): boolean =>
    Boolean(user) && permissions.every(hasPermission);

  return {
    hasRole,
    hasAnyRole,
    hasAllRoles,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
  };
}

// ---------------------------------------------------------------------------
// Route Matcher
// ---------------------------------------------------------------------------

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compileWildcardSegments(pattern: string): string {
  // Replace ** first, then single *
  const parts = pattern.split("**");
  return parts
    .map((segment) =>
      segment
        .split("*")
        .map((literal) => escapeRegExp(literal))
        .join("[^/]*")
    )
    .join(".*");
}

function compileRoutePattern(pattern: string | RegExp): {
  regex: RegExp;
  isRegExp: boolean;
} {
  if (pattern instanceof RegExp) {
    return { regex: pattern, isRegExp: true };
  }

  const trimmed = pattern.trim();
  if (!trimmed || trimmed === "/") {
    return { regex: /^\/$/, isRegExp: false };
  }

  if (trimmed === "*" || trimmed === "/*" || trimmed === "/**" || trimmed === "/(.*)") {
    return { regex: /^\/.*$/, isRegExp: false };
  }

  if (trimmed.endsWith("/*") || trimmed.endsWith("/**")) {
    const stripped = trimmed.endsWith("/**")
      ? trimmed.slice(0, -3)
      : trimmed.slice(0, -2);
    const normalizedBase = normalizePathname(stripped || "/");
    if (normalizedBase === "/") {
      return { regex: /^\/.*$/, isRegExp: false };
    }
    const compiledBase = compileWildcardSegments(normalizedBase);
    return {
      regex: new RegExp(`^${compiledBase}(?:/.*)?$`),
      isRegExp: false,
    };
  }

  const normalized = normalizePathname(trimmed);
  const compiled = compileWildcardSegments(normalized);
  return {
    regex: new RegExp(`^${compiled}(?:/.*)?$`),
    isRegExp: false,
  };
}

export function createRouteMatcher(patterns: Array<string | RegExp>) {
  const compiled = patterns.map(compileRoutePattern);
  return (request: NextRequest): boolean => {
    const rawPathname = request.nextUrl.pathname;
    const normalized = normalizePathname(rawPathname);
    return compiled.some(({ regex, isRegExp }) =>
      regex.test(isRegExp ? rawPathname : normalized)
    );
  };
}

// ---------------------------------------------------------------------------
// Local RS256 / RSA JWKS Verification (WebCrypto + Key Caching)
// ---------------------------------------------------------------------------

interface JsonWebKeyEntry {
  kty?: string;
  use?: string;
  alg?: string;
  kid?: string;
  n?: string;
  e?: string;
  [key: string]: unknown;
}

interface JwksCacheEntry {
  keys: JsonWebKeyEntry[];
  importedKeys: Map<string, CryptoKey>;
  fetchedAt: number;
  lastForceRefreshAt: number;
}

const DEFAULT_JWKS_CACHE_TTL_MS = 5 * 60 * 1000;
const MIN_JWKS_FORCE_REFRESH_COOLDOWN_MS = 5 * 1000;

const RSA_ALG_HASH_MAP: Record<string, "SHA-256" | "SHA-384" | "SHA-512"> = {
  RS256: "SHA-256",
  RS384: "SHA-384",
  RS512: "SHA-512",
};

const jwksCache = new Map<string, JwksCacheEntry>();
const jwksInflight = new Map<string, Promise<JwksCacheEntry>>();

export function clearJwksCache(jwksUrl?: string): void {
  if (jwksUrl) {
    jwksCache.delete(jwksUrl);
    jwksInflight.delete(jwksUrl);
    return;
  }
  jwksCache.clear();
  jwksInflight.clear();
}

function base64UrlToUint8Array(segment: string): Uint8Array {
  const base64 = segment.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(
    base64.length + ((4 - (base64.length % 4)) % 4),
    "="
  );
  if (typeof atob === "function") {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(padded, "base64"));
}

function decodeJwtPart<T>(segment: string): T | null {
  try {
    const bytes = base64UrlToUint8Array(segment);
    const json = new TextDecoder().decode(bytes);
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

async function fetchJwksEntry(
  jwksUrl: string,
  fetchImpl: typeof fetch,
  options: { cacheTtlMs: number; forceRefresh?: boolean }
): Promise<JwksCacheEntry> {
  const now = Date.now();
  const cached = jwksCache.get(jwksUrl);

  if (
    cached &&
    options.cacheTtlMs > 0 &&
    !options.forceRefresh &&
    now - cached.fetchedAt < options.cacheTtlMs
  ) {
    return cached;
  }

  if (
    cached &&
    options.forceRefresh &&
    options.cacheTtlMs > 0 &&
    now - cached.lastForceRefreshAt < MIN_JWKS_FORCE_REFRESH_COOLDOWN_MS
  ) {
    return cached;
  }

  const existingInflight = jwksInflight.get(jwksUrl);
  if (existingInflight) {
    return existingInflight;
  }

  const promise = (async (): Promise<JwksCacheEntry> => {
    let res: Response;
    try {
      res = await fetchImpl(jwksUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
      });
    } catch (err) {
      throw new AngkorGateUpstreamError(
        err instanceof Error ? err.message : "Failed to fetch JWKS",
        502,
        jwksUrl
      );
    }

    if (res.status >= 500) {
      throw new AngkorGateUpstreamError(
        `JWKS endpoint returned HTTP ${res.status}`,
        res.status,
        jwksUrl
      );
    }

    if (!res.ok) {
      throw new JwksUnavailableError(
        res.status,
        `JWKS endpoint returned HTTP ${res.status}`
      );
    }

    const body = (await res.json()) as { keys?: unknown };
    const keys = Array.isArray(body?.keys)
      ? (body.keys.filter(
          (k): k is JsonWebKeyEntry => Boolean(k && typeof k === "object")
        ) as JsonWebKeyEntry[])
      : [];

    const entry: JwksCacheEntry = {
      keys,
      importedKeys: new Map(),
      fetchedAt: Date.now(),
      lastForceRefreshAt: options.forceRefresh
        ? Date.now()
        : (cached?.lastForceRefreshAt ?? 0),
    };

    if (options.cacheTtlMs > 0) {
      jwksCache.set(jwksUrl, entry);
    }
    return entry;
  })();

  jwksInflight.set(jwksUrl, promise);
  try {
    return await promise;
  } finally {
    jwksInflight.delete(jwksUrl);
  }
}

async function importRsaVerifyKey(
  entry: JwksCacheEntry,
  jwk: JsonWebKeyEntry,
  hashAlg: "SHA-256" | "SHA-384" | "SHA-512"
): Promise<CryptoKey | null> {
  if (typeof jwk.n !== "string" || typeof jwk.e !== "string") {
    return null;
  }
  const cacheKey = `${jwk.kid ?? ""}|${hashAlg}|${jwk.n}`;
  const existing = entry.importedKeys.get(cacheKey);
  if (existing) return existing;

  try {
    const cryptoKey = await globalThis.crypto.subtle.importKey(
      "jwk",
      {
        kty: "RSA",
        n: jwk.n,
        e: jwk.e,
        ext: true,
      },
      {
        name: "RSASSA-PKCS1-v1_5",
        hash: hashAlg,
      },
      false,
      ["verify"]
    );
    entry.importedKeys.set(cacheKey, cryptoKey);
    return cryptoKey;
  } catch {
    return null;
  }
}

function findMatchingRsaJwks(
  keys: JsonWebKeyEntry[],
  alg: string,
  kid?: string
): JsonWebKeyEntry[] {
  return keys.filter((k) => {
    if (k.kty !== "RSA") return false;
    if (k.use && k.use !== "sig") return false;
    if (k.alg && k.alg !== alg) return false;
    if (kid && k.kid !== kid) return false;
    return typeof k.n === "string" && typeof k.e === "string";
  });
}

type JwtVerifyOutcome =
  | { status: "valid"; payload: Record<string, unknown> }
  | { status: "invalid" }
  | { status: "jwks_unavailable" };

function validateJwtRegisteredClaims(
  payload: Record<string, unknown>,
  options: {
    issuer?: string;
    audience?: string | string[];
    clockSkewSeconds: number;
  }
): boolean {
  const now = Math.floor(Date.now() / 1000);
  if (
    typeof payload.exp !== "number" ||
    !Number.isFinite(payload.exp) ||
    payload.exp + options.clockSkewSeconds <= now
  ) {
    return false;
  }
  if (
    typeof payload.nbf === "number" &&
    payload.nbf - options.clockSkewSeconds > now
  ) {
    return false;
  }
  if (options.issuer) {
    const actualIss =
      typeof payload.iss === "string" ? payload.iss.replace(/\/+$/, "") : "";
    const expectedIss = options.issuer.replace(/\/+$/, "");
    if (!actualIss || actualIss !== expectedIss) {
      return false;
    }
  }
  if (options.audience) {
    const expectedAudiences = Array.isArray(options.audience)
      ? options.audience
      : [options.audience];
    const aud = payload.aud;
    const matches =
      typeof aud === "string"
        ? expectedAudiences.includes(aud)
        : Array.isArray(aud) &&
          aud.some((a) => typeof a === "string" && expectedAudiences.includes(a));
    if (!matches) {
      return false;
    }
  }
  return true;
}

async function verifyJwtWithJwks(
  token: string,
  options: {
    jwksUrl: string;
    issuer?: string;
    audience?: string | string[];
    jwksCacheTtlMs: number;
    clockSkewSeconds: number;
    fetchImpl: typeof fetch;
  }
): Promise<JwtVerifyOutcome> {
  const parts = token.split(".");
  if (parts.length !== 3) return { status: "invalid" };

  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) {
    return { status: "invalid" };
  }

  const header = decodeJwtPart<{ alg?: unknown; kid?: unknown }>(headerB64);
  const payload = decodeJwtPart<Record<string, unknown>>(payloadB64);
  if (!header || !payload) {
    return { status: "invalid" };
  }

  const alg = typeof header.alg === "string" ? header.alg : "";
  const hashAlg = RSA_ALG_HASH_MAP[alg];
  if (!hashAlg) {
    // Reject unsigned ("none"), symmetric ("HS256"), or unsupported algorithms
    return { status: "invalid" };
  }

  if (
    !validateJwtRegisteredClaims(payload, {
      issuer: options.issuer,
      audience: options.audience,
      clockSkewSeconds: options.clockSkewSeconds,
    })
  ) {
    return { status: "invalid" };
  }

  const kid = typeof header.kid === "string" ? header.kid : undefined;

  let entry: JwksCacheEntry;
  try {
    entry = await fetchJwksEntry(options.jwksUrl, options.fetchImpl, {
      cacheTtlMs: options.jwksCacheTtlMs,
    });
  } catch (err) {
    if (err instanceof JwksUnavailableError) {
      return { status: "jwks_unavailable" };
    }
    throw err;
  }

  let candidates = findMatchingRsaJwks(entry.keys, alg, kid);
  if (candidates.length === 0 && kid) {
    // Key rotation: force refresh once if kid wasn't found in cached JWKS
    try {
      entry = await fetchJwksEntry(options.jwksUrl, options.fetchImpl, {
        cacheTtlMs: options.jwksCacheTtlMs,
        forceRefresh: true,
      });
      candidates = findMatchingRsaJwks(entry.keys, alg, kid);
    } catch (err) {
      if (err instanceof JwksUnavailableError) {
        return { status: "jwks_unavailable" };
      }
      throw err;
    }
  }

  if (candidates.length === 0) {
    return entry.keys.length === 0
      ? { status: "jwks_unavailable" }
      : { status: "invalid" };
  }

  let signatureBytes: Uint8Array;
  try {
    signatureBytes = base64UrlToUint8Array(sigB64);
  } catch {
    return { status: "invalid" };
  }
  const signingInputBytes = new TextEncoder().encode(`${headerB64}.${payloadB64}`);

  for (const jwk of candidates) {
    const cryptoKey = await importRsaVerifyKey(entry, jwk, hashAlg);
    if (!cryptoKey) continue;
    try {
      const ok = await globalThis.crypto.subtle.verify(
        "RSASSA-PKCS1-v1_5",
        cryptoKey,
        signatureBytes as BufferSource,
        signingInputBytes
      );
      if (ok) {
        return { status: "valid", payload };
      }
    } catch {
      // Try next candidate key if any
    }
  }

  return { status: "invalid" };
}

// ---------------------------------------------------------------------------
// Upstream UserInfo / Introspect / Profile Verification
// ---------------------------------------------------------------------------

async function fetchOidcUserServer(
  cleanBase: string,
  accessToken: string,
  fetchImpl: typeof fetch,
  throwOnUpstreamError: boolean
): Promise<{ status: number; user: AngkorGateUser | null }> {
  const endpoint = `${cleanBase}/oidc/me`;
  let res: Response;
  try {
    res = await fetchImpl(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });
  } catch (err) {
    if (throwOnUpstreamError) {
      throw new AngkorGateUpstreamError(
        err instanceof Error ? err.message : "Failed to reach /oidc/me",
        502,
        endpoint
      );
    }
    return { status: 502, user: null };
  }

  if (res.status >= 500) {
    if (throwOnUpstreamError) {
      throw new AngkorGateUpstreamError(
        `/oidc/me returned HTTP ${res.status}`,
        res.status,
        endpoint
      );
    }
    return { status: res.status, user: null };
  }

  if (!res.ok) {
    return { status: res.status, user: null };
  }

  const claims = (await res.json()) as Record<string, unknown>;
  return {
    status: res.status,
    user: mapClaimsToUser(claims, { requireSub: true }),
  };
}

async function fetchAuthMeFallback(
  cleanBase: string,
  accessToken: string,
  fetchImpl: typeof fetch,
  throwOnUpstreamError: boolean
): Promise<AngkorGateUser | null> {
  const endpoint = `${cleanBase}/auth/me`;
  let res: Response;
  try {
    res = await fetchImpl(endpoint, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        Accept: "application/json",
      },
      cache: "no-store",
    });
  } catch (err) {
    if (throwOnUpstreamError) {
      throw new AngkorGateUpstreamError(
        err instanceof Error ? err.message : "Failed to reach /auth/me",
        502,
        endpoint
      );
    }
    return null;
  }

  if (res.status >= 500) {
    if (throwOnUpstreamError) {
      throw new AngkorGateUpstreamError(
        `/auth/me returned HTTP ${res.status}`,
        res.status,
        endpoint
      );
    }
    return null;
  }

  if (!res.ok) return null;

  const raw = (await res.json()) as {
    data?: Record<string, unknown>;
  } & Record<string, unknown>;
  const profile: Record<string, unknown> =
    raw && typeof raw === "object" && raw.data && typeof raw.data === "object"
      ? raw.data
      : raw;

  return mapClaimsToUser(profile, { requireSub: false });
}

async function introspectTokenServer(
  cleanBase: string,
  token: string,
  options: {
    clientId?: string;
    clientSecret?: string;
    fetchImpl: typeof fetch;
    throwOnUpstreamError: boolean;
  }
): Promise<AngkorGateUser | null> {
  const endpoint = `${cleanBase}/oidc/introspect`;
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  const bodyParams = new URLSearchParams({ token });

  const resolvedClientId = resolveClientId(options.clientId);
  if (resolvedClientId && options.clientSecret) {
    const basic = Buffer.from(
      `${resolvedClientId}:${options.clientSecret}`,
      "utf-8"
    ).toString("base64");
    headers.Authorization = `Basic ${basic}`;
  } else if (resolvedClientId) {
    bodyParams.set("client_id", resolvedClientId);
  }

  let res: Response;
  try {
    res = await options.fetchImpl(endpoint, {
      method: "POST",
      headers,
      body: bodyParams.toString(),
      cache: "no-store",
    });
  } catch (err) {
    if (options.throwOnUpstreamError) {
      throw new AngkorGateUpstreamError(
        err instanceof Error ? err.message : "Failed to reach /oidc/introspect",
        502,
        endpoint
      );
    }
    return null;
  }

  if (res.status >= 500) {
    if (options.throwOnUpstreamError) {
      throw new AngkorGateUpstreamError(
        `/oidc/introspect returned HTTP ${res.status}`,
        res.status,
        endpoint
      );
    }
    return null;
  }

  if (!res.ok) return null;

  const data = (await res.json()) as Record<string, unknown>;
  if (data?.active !== true) return null;

  const userFromIntrospect = mapClaimsToUser(data, { requireSub: true });
  if (userFromIntrospect) {
    return userFromIntrospect;
  }

  const userInfo = await fetchOidcUserServer(
    cleanBase,
    token,
    options.fetchImpl,
    options.throwOnUpstreamError
  );
  return userInfo.user;
}

export type TokenVerificationStrategy =
  | "auto"
  | "jwks"
  | "introspect"
  | "userinfo";

export interface VerifyTokenOptions {
  baseUrl?: string;
  jwksUrl?: string;
  issuer?: string;
  audience?: string | string[];
  strategy?: TokenVerificationStrategy;
  clientId?: string;
  clientSecret?: string;
  jwksCacheTtlMs?: number;
  clockSkewSeconds?: number;
  throwOnUpstreamError?: boolean;
  fetchUserInfoOnJwt?: boolean;
  isApiKey?: boolean;
  apiKeyVerifyPath?: string;
  fetchImpl?: typeof fetch;
}

async function verifyApiKeyServer(
  cleanBase: string,
  apiKey: string,
  fetchImpl: typeof fetch,
  throwOnUpstreamError: boolean,
  apiKeyVerifyPath?: string
): Promise<AngkorGateUser | null> {
  const probe = async (path: string) => {
    const endpoint = `${cleanBase}${path}`;
    let res: Response;
    try {
      res = await fetchImpl(endpoint, {
        method: "GET",
        headers: {
          "x-api-key": apiKey,
          Accept: "application/json",
        },
        cache: "no-store",
      });
    } catch (err) {
      if (throwOnUpstreamError) {
        throw new AngkorGateUpstreamError(
          err instanceof Error ? err.message : "Failed to reach AngkorGate API key probe",
          502,
          endpoint
        );
      }
      return null;
    }

    if (res.status >= 500) {
      if (throwOnUpstreamError) {
        throw new AngkorGateUpstreamError(
          `${path} returned HTTP ${res.status}`,
          res.status,
          endpoint
        );
      }
      return null;
    }

    return res;
  };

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

  const primaryPath = apiKeyVerifyPath || "/users?limit=1";
  if (
    !primaryPath.startsWith("/") ||
    primaryPath.startsWith("//") ||
    primaryPath.includes("\\") ||
    /[\x00-\x1f\x7f]/.test(primaryPath)
  ) {
    throw new Error('apiKeyVerifyPath must be a relative path starting with "/"');
  }
  const res = await probe(primaryPath);
  if (!res) return null;

  if (res.ok) {
    const raw = (await res.json().catch(() => null)) as
      | ({ data?: Record<string, unknown> } & Record<string, unknown>)
      | null;
    const unwrapped =
      raw && typeof raw === "object" && "data" in raw && raw.data !== undefined
        ? raw.data
        : raw;
    if (
      unwrapped &&
      typeof unwrapped === "object" &&
      typeof unwrapped.sub === "string"
    ) {
      return mapClaimsToUser(unwrapped, { requireSub: true }) ?? buildApiKeyUser();
    }
    return buildApiKeyUser();
  }

  if (res.status === 403 && !apiKeyVerifyPath) {
    const fallbackRes = await probe("/rbac/roles?limit=1");
    if (!fallbackRes) return null;
    if (fallbackRes.ok) {
      return buildApiKeyUser();
    }
    return null;
  }

  return null;
}

export async function verifyAngkorGateToken(
  token: string,
  baseUrlOrOptions?: string | VerifyTokenOptions,
  extraOptions?: Omit<VerifyTokenOptions, "baseUrl">
): Promise<AngkorGateUser | null> {
  if (!token) return null;

  const opts: VerifyTokenOptions =
    typeof baseUrlOrOptions === "string"
      ? { ...extraOptions, baseUrl: baseUrlOrOptions }
      : { ...baseUrlOrOptions };

  const cleanBase = resolveBaseUrl(opts.baseUrl);
  const jwksUrl =
    opts.jwksUrl || (cleanBase ? `${cleanBase}/oidc/jwks` : undefined);

  const strategy = opts.strategy ?? "auto";
  const fetchImpl = opts.fetchImpl ?? globalThis.fetch;
  const throwOnUpstreamError = opts.throwOnUpstreamError ?? false;
  const jwksCacheTtlMs = opts.jwksCacheTtlMs ?? DEFAULT_JWKS_CACHE_TTL_MS;
  const clockSkewSeconds = opts.clockSkewSeconds ?? 30;
  const isJwt = token.split(".").length === 3;

  if (opts.isApiKey || isApiKeyToken(token)) {
    if (!cleanBase) return null;
    return verifyApiKeyServer(
      cleanBase,
      token,
      fetchImpl,
      throwOnUpstreamError,
      opts.apiKeyVerifyPath
    );
  }

  if (strategy === "jwks") {
    if (!isJwt || !jwksUrl) return null;
    const outcome = await verifyJwtWithJwks(token, {
      jwksUrl,
      issuer: opts.issuer,
      audience: opts.audience,
      jwksCacheTtlMs,
      clockSkewSeconds,
      fetchImpl,
    });
    if (outcome.status !== "valid") return null;
    return mapClaimsToUser(outcome.payload, { requireSub: true });
  }

  if (strategy === "introspect") {
    if (!cleanBase) return null;
    return introspectTokenServer(cleanBase, token, {
      clientId: opts.clientId,
      clientSecret: opts.clientSecret,
      fetchImpl,
      throwOnUpstreamError,
    });
  }

  if (strategy === "auto" && isJwt && jwksUrl) {
    let outcome: JwtVerifyOutcome;
    try {
      outcome = await verifyJwtWithJwks(token, {
        jwksUrl,
        issuer: opts.issuer,
        audience: opts.audience,
        jwksCacheTtlMs,
        clockSkewSeconds,
        fetchImpl,
      });
    } catch (err) {
      if (err instanceof AngkorGateUpstreamError) {
        if (throwOnUpstreamError) throw err;
        return null;
      }
      throw err;
    }

    if (outcome.status === "invalid") {
      // Forged, unsigned, or expired JWT — never fall back to /oidc/me or /auth/me
      return null;
    }

    if (outcome.status === "valid") {
      const jwtUser = mapClaimsToUser(outcome.payload, { requireSub: true });
      if (!jwtUser) return null;
      if (opts.fetchUserInfoOnJwt && cleanBase && (!jwtUser.email || !jwtUser.name)) {
        const userInfo = await fetchOidcUserServer(
          cleanBase,
          token,
          fetchImpl,
          throwOnUpstreamError
        );
        if (userInfo.status === 401 || userInfo.status === 403) return null;
        if (userInfo.user) return userInfo.user;
      }
      return jwtUser;
    }
    // outcome.status === "jwks_unavailable" -> fall through to /oidc/me / /auth/me if cleanBase exists
  }

  if (!cleanBase) return null;

  const oidcResult = await fetchOidcUserServer(
    cleanBase,
    token,
    fetchImpl,
    throwOnUpstreamError
  );
  if (oidcResult.user) return oidcResult.user;
  if (oidcResult.status === 401 || oidcResult.status === 403) {
    return null;
  }

  return fetchAuthMeFallback(
    cleanBase,
    token,
    fetchImpl,
    throwOnUpstreamError
  );
}

// ---------------------------------------------------------------------------
// Middleware & Cookie Sync
// ---------------------------------------------------------------------------

export interface AngkorGateMiddlewareAuthContext extends AngkorGateRbacHelpers {
  isAuthenticated: boolean;
  user: AngkorGateUser | null;
  userId: string | null;
  token: string | null;
  isProtectedRoute: boolean;
  isPublicRoute: boolean;
  isApiRoute: boolean;
}

export interface AngkorGateMiddlewareOptions {
  protectedRoutes?: Array<string | RegExp>;
  publicRoutes?: Array<string | RegExp>;
  loginPath?: string;
  callbackPath?: string | Array<string | RegExp>;
  afterSignInPath?: string;
  apiRoutes?: Array<string | RegExp>;
  baseUrl?: string;
  clientId?: string;
  clientSecret?: string;
  jwksUrl?: string;
  issuer?: string;
  audience?: string | string[];
  cookiePrefix?: string;
  tokenValidationStrategy?: TokenVerificationStrategy;
  tokenCacheTtlMs?: number;
  jwksCacheTtlMs?: number;
  clockSkewSeconds?: number;
  fetchImpl?: typeof fetch;
  afterAuth?: (
    auth: AngkorGateMiddlewareAuthContext,
    request: NextRequest
  ) => Response | NextResponse | void | Promise<Response | NextResponse | void>;
}

interface RefreshedOidcTokens {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  expires_in?: number;
}

async function tryRefreshOidcCookieSession(
  baseUrl: string,
  clientId: string,
  refreshToken: string,
  fetchImpl: typeof fetch
): Promise<RefreshedOidcTokens | null> {
  const endpoint = `${baseUrl}/oidc/token`;
  let res: Response;
  try {
    res = await fetchImpl(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: clientId,
        refresh_token: refreshToken,
      }).toString(),
      cache: "no-store",
    });
  } catch (err) {
    throw new AngkorGateUpstreamError(
      err instanceof Error ? err.message : "Failed to reach /oidc/token",
      502,
      endpoint
    );
  }

  if (res.status >= 500) {
    throw new AngkorGateUpstreamError(
      `/oidc/token returned HTTP ${res.status}`,
      res.status,
      endpoint
    );
  }

  if (!res.ok) return null;
  const tokens = (await res.json()) as RefreshedOidcTokens;
  return tokens?.access_token ? tokens : null;
}

async function sha256Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

const MAX_MIDDLEWARE_TOKEN_CACHE_ENTRIES = 1000;
const REFRESH_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 30; // 30 days (aligned with @angkorgate/react)

function applyRefreshedCookiesToResponse(
  res: NextResponse,
  refreshed: RefreshedOidcTokens,
  cookieNames: ReturnType<typeof resolveOidcCookieNames>,
  isHttps: boolean,
  updatedAtMs: number
): void {
  const tokenMaxAge =
    typeof refreshed.expires_in === "number" && refreshed.expires_in > 0
      ? refreshed.expires_in
      : 3600;

  res.cookies.set(cookieNames.accessCookie, refreshed.access_token, {
    httpOnly: false,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: tokenMaxAge,
  });

  res.cookies.set(cookieNames.updatedAtCookie, String(updatedAtMs), {
    httpOnly: false,
    secure: isHttps,
    sameSite: "lax",
    path: "/",
    maxAge: REFRESH_COOKIE_MAX_AGE_SECONDS,
  });

  if (refreshed.refresh_token) {
    res.cookies.set(cookieNames.refreshCookie, refreshed.refresh_token, {
      httpOnly: false,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: REFRESH_COOKIE_MAX_AGE_SECONDS,
    });
  }

  if (refreshed.id_token) {
    res.cookies.set(cookieNames.idCookie, refreshed.id_token, {
      httpOnly: false,
      secure: isHttps,
      sameSite: "lax",
      path: "/",
      maxAge: tokenMaxAge,
    });
  }
}

function clearAuthCookies(
  res: NextResponse,
  cookieNames: ReturnType<typeof resolveOidcCookieNames>
): void {
  res.cookies.delete(cookieNames.accessCookie);
  res.cookies.delete(cookieNames.refreshCookie);
  res.cookies.delete(cookieNames.idCookie);
  res.cookies.delete(cookieNames.updatedAtCookie);
}

function buildForwardedCookieHeaders(
  request: NextRequest,
  refreshed: RefreshedOidcTokens,
  cookieNames: ReturnType<typeof resolveOidcCookieNames>,
  updatedAtMs: number
): Headers {
  const cookieMap = new Map<string, string>();
  for (const c of request.cookies.getAll()) {
    cookieMap.set(c.name, c.value);
  }
  cookieMap.set(cookieNames.accessCookie, refreshed.access_token);
  cookieMap.set(cookieNames.updatedAtCookie, String(updatedAtMs));
  if (refreshed.refresh_token) {
    cookieMap.set(cookieNames.refreshCookie, refreshed.refresh_token);
  }
  if (refreshed.id_token) {
    cookieMap.set(cookieNames.idCookie, refreshed.id_token);
  }

  const reqHeaders = new Headers(request.headers);
  reqHeaders.set(
    "cookie",
    Array.from(cookieMap.entries())
      .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
      .join("; ")
  );
  return reqHeaders;
}

export function angkorgateMiddleware(
  options: AngkorGateMiddlewareOptions = {}
) {
  const {
    protectedRoutes = ["/dashboard"],
    publicRoutes = [],
    loginPath = "/login",
    callbackPath = "/callback",
    afterSignInPath = "/dashboard",
    apiRoutes = ["/api/*"],
    cookiePrefix,
    tokenValidationStrategy = "auto",
    tokenCacheTtlMs = 30_000,
    jwksCacheTtlMs = DEFAULT_JWKS_CACHE_TTL_MS,
    clockSkewSeconds = 30,
    afterAuth,
  } = options;

  const cookieNames = resolveOidcCookieNames(cookiePrefix);
  const isProtected = createRouteMatcher(protectedRoutes);
  const isPublicPattern = createRouteMatcher(publicRoutes);
  const isLoginMatcher = createRouteMatcher([loginPath]);
  const callbackPatterns = Array.isArray(callbackPath)
    ? callbackPath
    : [callbackPath];
  const isCallbackMatcher = createRouteMatcher(callbackPatterns);
  const isApiMatcher = createRouteMatcher(apiRoutes);

  // Per-middleware-instance short-lived cache for opaque token validation
  const opaqueTokenCache = new Map<
    string,
    { user: AngkorGateUser; expiresAtMs: number }
  >();

  function getCachedOpaqueUser(cacheKey: string): AngkorGateUser | null {
    if (tokenCacheTtlMs <= 0) return null;
    const hit = opaqueTokenCache.get(cacheKey);
    if (!hit) return null;
    if (hit.expiresAtMs <= Date.now()) {
      opaqueTokenCache.delete(cacheKey);
      return null;
    }
    return hit.user;
  }

  function setCachedOpaqueUser(cacheKey: string, user: AngkorGateUser): void {
    if (tokenCacheTtlMs <= 0) return;
    if (opaqueTokenCache.size >= MAX_MIDDLEWARE_TOKEN_CACHE_ENTRIES) {
      const oldestKey = opaqueTokenCache.keys().next().value;
      if (oldestKey) opaqueTokenCache.delete(oldestKey);
    }
    const claimExpMs =
      typeof user.claims?.exp === "number"
        ? user.claims.exp * 1000
        : Date.now() + tokenCacheTtlMs;
    const expiresAtMs = Math.min(Date.now() + tokenCacheTtlMs, claimExpMs);
    if (expiresAtMs > Date.now()) {
      opaqueTokenCache.set(cacheKey, { user, expiresAtMs });
    }
  }

  return async function middleware(request: NextRequest) {
    const { pathname, search } = request.nextUrl;
    const fetchImpl = options.fetchImpl ?? globalThis.fetch;
    const baseUrl = resolveBaseUrl(options.baseUrl);
    const clientId = resolveClientId(options.clientId);
    const jwksUrl =
      options.jwksUrl || (baseUrl ? `${baseUrl}/oidc/jwks` : undefined);

    const isLoginRoute = isLoginMatcher(request);
    const isCallbackRoute = isCallbackMatcher(request);
    const isPublic = isPublicPattern(request) || isLoginRoute || isCallbackRoute;
    const isApiRoute = isApiMatcher(request);
    const isProtectedRoute = isProtected(request) && !isPublic;

    const rawAccessToken = request.cookies.get(cookieNames.accessCookie)?.value;
    const rawRefreshToken = request.cookies.get(cookieNames.refreshCookie)?.value;

    const shouldVerifyAuth =
      isProtectedRoute || isLoginRoute || Boolean(afterAuth);

    let user: AngkorGateUser | null = null;
    let activeToken: string | null = null;
    let refreshed: RefreshedOidcTokens | null = null;

    if (shouldVerifyAuth) {
      try {
        if (rawAccessToken && (baseUrl || jwksUrl)) {
          const isJwt = rawAccessToken.split(".").length === 3;
          if (isJwt || tokenValidationStrategy === "jwks") {
            user = await verifyAngkorGateToken(rawAccessToken, {
              baseUrl,
              jwksUrl,
              issuer: options.issuer,
              audience: options.audience,
              strategy: tokenValidationStrategy,
              clientId,
              clientSecret: options.clientSecret,
              jwksCacheTtlMs,
              clockSkewSeconds,
              throwOnUpstreamError: true,
              fetchImpl,
            });
          } else if (baseUrl) {
            const cacheKey = await sha256Hex(
              `${baseUrl}|${tokenValidationStrategy}|${rawAccessToken}`
            );
            user = getCachedOpaqueUser(cacheKey);
            if (!user) {
              const effectiveStrategy =
                tokenValidationStrategy === "auto" && clientId && options.clientSecret
                  ? "introspect"
                  : tokenValidationStrategy;
              user = await verifyAngkorGateToken(rawAccessToken, {
                baseUrl,
                jwksUrl,
                issuer: options.issuer,
                audience: options.audience,
                strategy: effectiveStrategy,
                clientId,
                clientSecret: options.clientSecret,
                jwksCacheTtlMs,
                clockSkewSeconds,
                throwOnUpstreamError: true,
                fetchImpl,
              });
              if (user) {
                setCachedOpaqueUser(cacheKey, user);
              }
            }
          }
          if (user) {
            activeToken = rawAccessToken;
          }
        }

        if (!user && rawRefreshToken && baseUrl && clientId) {
          refreshed = await tryRefreshOidcCookieSession(
            baseUrl,
            clientId,
            rawRefreshToken,
            fetchImpl
          );
          if (refreshed) {
            activeToken = refreshed.access_token;
            // Derive user from refreshed JWT/id_token claims without an extra round-trip when possible
            const refreshedParts = refreshed.access_token.split(".");
            const accessClaims =
              refreshedParts.length === 3
                ? decodeJwtPart<Record<string, unknown>>(refreshedParts[1])
                : null;
            const idParts = refreshed.id_token?.split(".");
            const idClaims =
              idParts && idParts.length === 3
                ? decodeJwtPart<Record<string, unknown>>(idParts[1])
                : null;
            user =
              mapClaimsToUser(accessClaims, { requireSub: true }) ??
              mapClaimsToUser(idClaims, { requireSub: true });
            if (!user && afterAuth) {
              user = await verifyAngkorGateToken(refreshed.access_token, {
                baseUrl,
                jwksUrl,
                strategy: "userinfo",
                throwOnUpstreamError: true,
                fetchImpl,
              });
            }
          }
        }
      } catch (err) {
        if (err instanceof AngkorGateUpstreamError) {
          const status = err.status >= 500 && err.status < 600 ? err.status : 503;
          if (isApiRoute) {
            return NextResponse.json(
              { error: "Authentication service unavailable", status },
              { status }
            );
          }
          return new NextResponse("Authentication service unavailable", {
            status,
          });
        }
        throw err;
      }
    }

    const isAuthenticated = Boolean(user || refreshed);
    const isHttps = isHttpsRequest(request);
    const updatedAtMs = Date.now();

    if (afterAuth) {
      const authContext: AngkorGateMiddlewareAuthContext = {
        isAuthenticated,
        user,
        userId: user?.id ?? null,
        token: activeToken,
        isProtectedRoute,
        isPublicRoute: isPublic,
        isApiRoute,
        ...buildRbacHelpers(user),
      };
      const customRes = await afterAuth(authContext, request);
      if (customRes) {
        if (refreshed && customRes instanceof NextResponse) {
          applyRefreshedCookiesToResponse(
            customRes,
            refreshed,
            cookieNames,
            isHttps,
            updatedAtMs
          );
        }
        return customRes;
      }
    }

    if (isProtectedRoute && !isAuthenticated) {
      if (isApiRoute) {
        const res = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        if (rawAccessToken || rawRefreshToken) {
          clearAuthCookies(res, cookieNames);
        }
        return res;
      }
      const loginUrl = new URL(loginPath, request.url);
      loginUrl.searchParams.set("redirect", `${pathname}${search}`);
      const res = NextResponse.redirect(loginUrl);
      clearAuthCookies(res, cookieNames);
      return res;
    }

    if (isLoginRoute && isAuthenticated) {
      const requestedRedirect = request.nextUrl.searchParams.get("redirect");
      let safeRedirect = sanitizeRedirectTo(requestedRedirect, afterSignInPath);
      try {
        const targetPathname = normalizePathname(
          new URL(safeRedirect, "http://angkorgate.local").pathname
        );
        if (targetPathname === normalizePathname(loginPath)) {
          safeRedirect = afterSignInPath;
        }
      } catch {
        safeRedirect = afterSignInPath;
      }
      const res = NextResponse.redirect(new URL(safeRedirect, request.url));
      if (refreshed) {
        applyRefreshedCookiesToResponse(
          res,
          refreshed,
          cookieNames,
          isHttps,
          updatedAtMs
        );
      }
      return res;
    }

    if (refreshed) {
      const reqHeaders = buildForwardedCookieHeaders(
        request,
        refreshed,
        cookieNames,
        updatedAtMs
      );
      const res = NextResponse.next({ request: { headers: reqHeaders } });
      applyRefreshedCookiesToResponse(
        res,
        refreshed,
        cookieNames,
        isHttps,
        updatedAtMs
      );
      return res;
    }

    return NextResponse.next();
  };
}

// ---------------------------------------------------------------------------
// Server Helpers: verifyAngkorGateRequest, auth(), currentUser(), requireAuth(), withAngkorGateAuth()
// ---------------------------------------------------------------------------

export interface VerifyRequestOptions extends Omit<VerifyTokenOptions, "baseUrl"> {
  baseUrl?: string;
  cookiePrefix?: string;
  allowApiKey?: boolean;
  apiKeyHeader?: string;
}

export async function verifyAngkorGateRequest(
  request: NextRequest | Request,
  options: VerifyRequestOptions = {}
): Promise<AngkorGateUser | null> {
  const { accessCookie } = resolveOidcCookieNames(options.cookiePrefix);
  const cookieToken =
    "cookies" in request && typeof request.cookies?.get === "function"
      ? request.cookies.get(accessCookie)?.value || null
      : null;
  const credential = extractRequestCredential(
    request.headers,
    cookieToken,
    options.allowApiKey ?? true,
    options.apiKeyHeader || "x-api-key"
  );
  if (!credential) return null;

  return verifyAngkorGateToken(credential.token, {
    ...options,
    isApiKey: options.isApiKey ?? credential.isApiKey,
  });
}

export interface AuthOptions extends Omit<VerifyTokenOptions, "baseUrl"> {
  baseUrl?: string;
  cookiePrefix?: string;
  headers?: Headers;
  cookies?: { get(name: string): { value: string } | undefined };
}

export interface AuthResult extends AngkorGateRbacHelpers {
  user: AngkorGateUser | null;
  userId: string | null;
  token: string | null;
}

export interface AuthenticatedAuthResult extends AngkorGateRbacHelpers {
  user: AngkorGateUser;
  userId: string;
  token: string;
}

export async function auth(options: AuthOptions = {}): Promise<AuthResult> {
  const { accessCookie } = resolveOidcCookieNames(options.cookiePrefix);

  let headerList: Headers | null = options.headers ?? null;
  if (!headerList) {
    try {
      const { headers } = await import("next/headers");
      headerList = await headers();
    } catch {
      headerList = null;
    }
  }

  let cookieToken: string | null = null;
  if (options.cookies) {
    cookieToken = options.cookies.get(accessCookie)?.value || null;
  } else {
    try {
      const { cookies } = await import("next/headers");
      const cookieStore = await cookies();
      cookieToken = cookieStore.get(accessCookie)?.value || null;
    } catch {
      cookieToken = null;
    }
  }

  const bearer = extractBearerToken(headerList);
  const token = bearer || cookieToken;

  if (!token) {
    return {
      user: null,
      userId: null,
      token: null,
      ...buildRbacHelpers(null),
    };
  }

  const user = await verifyAngkorGateToken(token, options);
  return {
    user,
    userId: user?.id ?? null,
    token: user ? token : null,
    ...buildRbacHelpers(user),
  };
}

export async function currentUser(
  options: AuthOptions = {}
): Promise<AngkorGateUser | null> {
  const { user } = await auth(options);
  return user;
}

export interface RequireAuthOptions extends AuthOptions {
  loginPath?: string;
  redirectTo?: string;
  role?: string;
  anyRole?: string[];
  allRoles?: string[];
  permission?: string;
  anyPermission?: string[];
  allPermissions?: string[];
  forbiddenRedirectTo?: string;
}

function checkRbacRequirements(
  rbac: AngkorGateRbacHelpers,
  requirements: {
    role?: string;
    anyRole?: string[];
    allRoles?: string[];
    roles?: string[];
    requireAllRoles?: boolean;
    permission?: string;
    anyPermission?: string[];
    allPermissions?: string[];
    permissions?: string[];
    requireAllPermissions?: boolean;
  }
): boolean {
  if (requirements.role && !rbac.hasRole(requirements.role)) return false;
  if (requirements.anyRole && !rbac.hasAnyRole(requirements.anyRole)) {
    return false;
  }
  if (requirements.allRoles && !rbac.hasAllRoles(requirements.allRoles)) {
    return false;
  }
  if (requirements.roles && requirements.roles.length > 0) {
    const ok = requirements.requireAllRoles
      ? rbac.hasAllRoles(requirements.roles)
      : rbac.hasAnyRole(requirements.roles);
    if (!ok) return false;
  }
  if (requirements.permission && !rbac.hasPermission(requirements.permission)) {
    return false;
  }
  if (
    requirements.anyPermission &&
    !rbac.hasAnyPermission(requirements.anyPermission)
  ) {
    return false;
  }
  if (
    requirements.allPermissions &&
    !rbac.hasAllPermissions(requirements.allPermissions)
  ) {
    return false;
  }
  if (requirements.permissions && requirements.permissions.length > 0) {
    const ok = requirements.requireAllPermissions
      ? rbac.hasAllPermissions(requirements.permissions)
      : rbac.hasAnyPermission(requirements.permissions);
    if (!ok) return false;
  }
  return true;
}

export async function requireAuth(
  options: RequireAuthOptions = {}
): Promise<AuthenticatedAuthResult> {
  const result = await auth(options);

  if (!result.user || !result.userId || !result.token) {
    if (options.loginPath) {
      const { redirect } = await import("next/navigation");
      const safeRedirect = options.redirectTo
        ? sanitizeRedirectTo(options.redirectTo, "")
        : "";
      const target = safeRedirect
        ? `${options.loginPath}?redirect=${encodeURIComponent(safeRedirect)}`
        : options.loginPath;
      redirect(target);
    }
    throw new AngkorGateAuthError("Authentication required", 401, "UNAUTHORIZED");
  }

  if (!checkRbacRequirements(result, options)) {
    if (options.forbiddenRedirectTo) {
      const { redirect } = await import("next/navigation");
      redirect(sanitizeRedirectTo(options.forbiddenRedirectTo, "/"));
    }
    throw new AngkorGateAuthError("Insufficient permissions", 403, "FORBIDDEN");
  }

  return {
    user: result.user,
    userId: result.userId,
    token: result.token,
    hasRole: result.hasRole,
    hasAnyRole: result.hasAnyRole,
    hasAllRoles: result.hasAllRoles,
    hasPermission: result.hasPermission,
    hasAnyPermission: result.hasAnyPermission,
    hasAllPermissions: result.hasAllPermissions,
  };
}

export interface AngkorGateRouteContext<
  TParams = Record<string, string | string[]>,
> extends AuthenticatedAuthResult {
  params: TParams;
}

export interface WithAngkorGateAuthOptions
  extends Omit<VerifyTokenOptions, "baseUrl"> {
  baseUrl?: string;
  cookiePrefix?: string;
  allowApiKey?: boolean;
  apiKeyHeader?: string;
  role?: string;
  roles?: string[];
  anyRole?: string[];
  allRoles?: string[];
  requireAllRoles?: boolean;
  permission?: string;
  permissions?: string[];
  anyPermission?: string[];
  allPermissions?: string[];
  requireAllPermissions?: boolean;
  onUnauthorized?: (request: NextRequest) => Response | Promise<Response>;
  onForbidden?: (
    request: NextRequest,
    user: AngkorGateUser
  ) => Response | Promise<Response>;
}

export function withAngkorGateAuth<
  TParams = Record<string, string | string[]>,
>(
  handler: (
    request: NextRequest,
    context: AngkorGateRouteContext<TParams>
  ) => Response | Promise<Response>,
  options: WithAngkorGateAuthOptions = {}
) {
  return async function routeHandler(
    request: NextRequest,
    routeContext?: { params?: Promise<TParams> | TParams }
  ): Promise<Response> {
    const { accessCookie } = resolveOidcCookieNames(options.cookiePrefix);
    const cookieToken = request.cookies.get(accessCookie)?.value || null;
    const credential = extractRequestCredential(
      request.headers,
      cookieToken,
      options.allowApiKey ?? true,
      options.apiKeyHeader || "x-api-key"
    );

    if (!credential) {
      return options.onUnauthorized
        ? options.onUnauthorized(request)
        : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const token = credential.token;
    let user: AngkorGateUser | null;
    try {
      user = await verifyAngkorGateToken(token, {
        ...options,
        isApiKey: options.isApiKey ?? credential.isApiKey,
        throwOnUpstreamError: options.throwOnUpstreamError ?? true,
      });
    } catch (err) {
      if (err instanceof AngkorGateUpstreamError) {
        const status = err.status >= 500 && err.status < 600 ? err.status : 503;
        return NextResponse.json(
          { error: "Authentication service unavailable", status },
          { status }
        );
      }
      throw err;
    }

    if (!user) {
      return options.onUnauthorized
        ? options.onUnauthorized(request)
        : NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const rbac = buildRbacHelpers(user);
    if (!checkRbacRequirements(rbac, options)) {
      return options.onForbidden
        ? options.onForbidden(request, user)
        : NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const resolvedParams = routeContext?.params
      ? await Promise.resolve(routeContext.params)
      : ({} as TParams);

    return handler(request, {
      user,
      userId: user.id,
      token,
      params: resolvedParams,
      ...rbac,
    });
  };
}
