import type {
  AngkorGateUser,
  AuthFetchFn,
  AuthFetchOptions,
  OidcTokenSet,
} from "./types";

export const DEFAULT_OIDC_SCOPE =
  "openid profile email roles permissions offline_access";
export const DEFAULT_ACCESS_COOKIE = "angkorgate_oidc_token";
export const DEFAULT_REFRESH_COOKIE = "angkorgate_oidc_refresh_token";
export const DEFAULT_ID_COOKIE = "angkorgate_oidc_id_token";

export function resolveOidcCookieNames(cookiePrefix?: string) {
  const clean = (cookiePrefix || "angkorgate_oidc").replace(/_+$/, "");
  return {
    accessCookie: `${clean}_token`,
    refreshCookie: `${clean}_refresh_token`,
    idCookie: `${clean}_id_token`,
  };
}

export interface OidcTransaction {
  state: string;
  nonce: string;
  codeVerifier: string;
  redirectUri: string;
  redirectTo: string;
}

export function sanitizeRedirectTo(
  target?: string | null,
  fallback = "/"
): string {
  if (typeof target !== "string") return fallback;
  const trimmed = target.trim();
  if (!trimmed) return fallback;
  if (/[\r\n\0]/.test(trimmed)) return fallback;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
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

export function normalizePathname(pathname: string): string {
  if (!pathname) return "/";
  const trimmed = pathname.trim();
  if (trimmed.length > 1) {
    return trimmed.replace(/\/+$/, "") || "/";
  }
  return trimmed;
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function randomBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function createPkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toBase64Url(new Uint8Array(digest));
}

function setCookie(name: string, value: string, maxAgeSeconds: number): void {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location?.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/; Max-Age=${maxAgeSeconds}; SameSite=Lax${secure}`;
}

function getCookie(name: string): string | null {
  if (typeof document === "undefined" || typeof document.cookie !== "string") {
    return null;
  }
  const prefix = `${name}=`;
  const match = document.cookie
    .split("; ")
    .find((entry) => entry.startsWith(prefix));
  if (!match) return null;
  try {
    return decodeURIComponent(match.slice(prefix.length));
  } catch {
    return match.slice(prefix.length);
  }
}

function deleteCookie(name: string): void {
  if (typeof document === "undefined") return;
  const secure =
    typeof window !== "undefined" && window.location?.protocol === "https:"
      ? "; Secure"
      : "";
  document.cookie = `${name}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
}

export function decodeJwtPayload<T = Record<string, unknown>>(
  token: string
): T | null {
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    );
    const json =
      typeof atob === "function"
        ? atob(padded)
        : Buffer.from(padded, "base64").toString("utf-8");
    return JSON.parse(json) as T;
  } catch {
    return null;
  }
}

export function isJwtUnexpired(token: string, clockSkewSeconds = 0): boolean {
  const payload = decodeJwtPayload<{ exp?: number }>(token);
  if (!payload) return false;
  const now = Math.floor(Date.now() / 1000);
  return !payload.exp || payload.exp - clockSkewSeconds > now;
}

export interface ValidateIdTokenOptions {
  clientId: string;
  nonce?: string;
  issuer?: string;
  clockSkewSeconds?: number;
}

export function validateIdTokenClaims(
  idToken: string,
  expected: ValidateIdTokenOptions
): Record<string, unknown> {
  const payload = decodeJwtPayload<Record<string, unknown>>(idToken);
  if (!payload) {
    throw new Error("Invalid OIDC id_token format.");
  }

  if (typeof payload.sub !== "string" || !payload.sub) {
    throw new Error("OIDC id_token missing subject (sub).");
  }

  if (expected.nonce && payload.nonce !== expected.nonce) {
    throw new Error("OIDC id_token nonce mismatch.");
  }

  if (expected.issuer) {
    const actualIss =
      typeof payload.iss === "string" ? payload.iss.replace(/\/+$/, "") : "";
    const expectedIss = expected.issuer.replace(/\/+$/, "");
    if (!actualIss || actualIss !== expectedIss) {
      throw new Error("OIDC id_token issuer mismatch.");
    }
  }

  const aud = payload.aud;
  const audValid =
    typeof aud === "string"
      ? aud === expected.clientId
      : Array.isArray(aud) && aud.includes(expected.clientId);
  if (!audValid) {
    throw new Error("OIDC id_token audience mismatch.");
  }

  if (
    Array.isArray(aud) &&
    aud.length > 1 &&
    typeof payload.azp === "string" &&
    payload.azp !== expected.clientId
  ) {
    throw new Error("OIDC id_token authorized party (azp) mismatch.");
  }

  const clockSkew = expected.clockSkewSeconds ?? 60;
  const now = Math.floor(Date.now() / 1000);
  if (typeof payload.exp !== "number" || payload.exp + clockSkew <= now) {
    throw new Error("OIDC id_token has expired.");
  }

  return payload;
}

export function computeTokenExpiresAt(
  tokens: Pick<OidcTokenSet, "access_token" | "id_token" | "expires_in">,
  nowMs = Date.now()
): number {
  const accessPayload = decodeJwtPayload<{ exp?: number }>(tokens.access_token);
  if (typeof accessPayload?.exp === "number" && Number.isFinite(accessPayload.exp)) {
    return accessPayload.exp * 1000;
  }

  if (
    typeof tokens.expires_in === "number" &&
    Number.isFinite(tokens.expires_in) &&
    tokens.expires_in > 0
  ) {
    return nowMs + tokens.expires_in * 1000;
  }

  if (tokens.id_token) {
    const idPayload = decodeJwtPayload<{ exp?: number }>(tokens.id_token);
    if (typeof idPayload?.exp === "number" && Number.isFinite(idPayload.exp)) {
      return idPayload.exp * 1000;
    }
  }

  return nowMs + 3600 * 1000;
}

export function normalizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === "string");
}

function asPlainObject(val: unknown): Record<string, unknown> | null {
  if (!val || typeof val !== "object" || Array.isArray(val)) return null;
  return val as Record<string, unknown>;
}

export function createTokenStore(
  prefix = "angkorgate",
  persistCookie = true,
  cookiePrefix?: string
) {
  const accessKey = `${prefix}_access_token`;
  const refreshKey = `${prefix}_refresh_token`;
  const idKey = `${prefix}_id_token`;
  const expiresAtKey = `${prefix}_expires_at`;
  const updatedAtKey = `${prefix}_updated_at`;
  const txKey = `${prefix}_oidc_tx`;

  const cleanCookiePrefix = (cookiePrefix || "angkorgate_oidc").replace(/_+$/, "");
  const { accessCookie, refreshCookie, idCookie } =
    resolveOidcCookieNames(cookiePrefix);
  const updatedAtCookie = `${cleanCookiePrefix}_updated_at`;

  function reconcileWithCookies(): boolean {
    if (typeof window === "undefined" || !persistCookie) return false;
    const now = Date.now();
    const cookieAccess = getCookie(accessCookie);
    const cookieRefresh = getCookie(refreshCookie);
    const cookieId = getCookie(idCookie);
    const cookieUpdatedAtRaw = getCookie(updatedAtCookie);

    if (!cookieAccess && !cookieRefresh) return false;

    const localAccess = localStorage.getItem(accessKey);
    const localRefresh = localStorage.getItem(refreshKey);
    const localUpdatedAt = Number(localStorage.getItem(updatedAtKey) || "0");
    const localExpiresAt = Number(localStorage.getItem(expiresAtKey) || "0");

    let cookieIsNewer = false;

    if (!localAccess && !localRefresh) {
      cookieIsNewer = true;
    } else if (
      cookieUpdatedAtRaw &&
      Number.isFinite(Number(cookieUpdatedAtRaw)) &&
      Number(cookieUpdatedAtRaw) > localUpdatedAt
    ) {
      cookieIsNewer = true;
    } else if (cookieAccess && cookieAccess !== localAccess) {
      const cookiePayload = decodeJwtPayload<{ iat?: number; exp?: number }>(
        cookieAccess
      );
      const localPayload = localAccess
        ? decodeJwtPayload<{ iat?: number; exp?: number }>(localAccess)
        : null;

      if (cookiePayload && localPayload) {
        if (
          (cookiePayload.iat ?? 0) > (localPayload.iat ?? 0) ||
          (cookiePayload.exp ?? 0) > (localPayload.exp ?? 0)
        ) {
          cookieIsNewer = true;
        }
      } else if (!localAccess) {
        cookieIsNewer = true;
      } else {
        const localIsExpired =
          typeof localPayload?.exp === "number"
            ? localPayload.exp * 1000 <= now
            : localExpiresAt > 0 && localExpiresAt <= now;
        const cookieUnexpired =
          typeof cookiePayload?.exp === "number"
            ? cookiePayload.exp * 1000 > now
            : true;
        if (
          localIsExpired &&
          (cookieUnexpired || (cookieRefresh && cookieRefresh !== localRefresh))
        ) {
          cookieIsNewer = true;
        }
      }
    } else if (cookieRefresh && cookieRefresh !== localRefresh) {
      if (!localRefresh || (localExpiresAt > 0 && localExpiresAt <= now)) {
        cookieIsNewer = true;
      }
    }

    if (!cookieIsNewer) return false;

    if (cookieAccess) {
      localStorage.setItem(accessKey, cookieAccess);
      const adoptedExpiresAt = computeTokenExpiresAt(
        {
          access_token: cookieAccess,
          id_token: cookieId ?? undefined,
        },
        now
      );
      localStorage.setItem(expiresAtKey, String(adoptedExpiresAt));
    }
    if (cookieRefresh) {
      localStorage.setItem(refreshKey, cookieRefresh);
    }
    if (cookieId) {
      localStorage.setItem(idKey, cookieId);
    }
    const adoptedUpdatedAt =
      cookieUpdatedAtRaw && Number.isFinite(Number(cookieUpdatedAtRaw))
        ? Number(cookieUpdatedAtRaw)
        : now;
    localStorage.setItem(updatedAtKey, String(adoptedUpdatedAt));
    return true;
  }

  return {
    reconcileWithCookies,
    saveTokens(tokens: OidcTokenSet) {
      if (typeof window === "undefined") return;
      const now = Date.now();
      const maxAge = tokens.expires_in ?? 3600;
      const expiresAt = computeTokenExpiresAt(tokens, now);

      localStorage.setItem(accessKey, tokens.access_token);
      localStorage.setItem(expiresAtKey, String(expiresAt));
      localStorage.setItem(updatedAtKey, String(now));

      if (persistCookie) {
        setCookie(accessCookie, tokens.access_token, maxAge);
        setCookie(updatedAtCookie, String(now), 60 * 60 * 24 * 30);
      }
      if (tokens.refresh_token) {
        localStorage.setItem(refreshKey, tokens.refresh_token);
        if (persistCookie) {
          setCookie(refreshCookie, tokens.refresh_token, 60 * 60 * 24 * 30);
        }
      }
      if (tokens.id_token) {
        localStorage.setItem(idKey, tokens.id_token);
        if (persistCookie) {
          setCookie(idCookie, tokens.id_token, maxAge);
        }
      }
    },
    getAccessToken(): string | null {
      if (typeof window === "undefined") return null;
      reconcileWithCookies();
      return (
        localStorage.getItem(accessKey) ||
        (persistCookie ? getCookie(accessCookie) : null)
      );
    },
    getRefreshToken(): string | null {
      if (typeof window === "undefined") return null;
      reconcileWithCookies();
      return (
        localStorage.getItem(refreshKey) ||
        (persistCookie ? getCookie(refreshCookie) : null)
      );
    },
    getIdToken(): string | null {
      if (typeof window === "undefined") return null;
      reconcileWithCookies();
      return (
        localStorage.getItem(idKey) ||
        (persistCookie ? getCookie(idCookie) : null)
      );
    },
    getExpiresAt(): number | null {
      if (typeof window === "undefined") return null;
      reconcileWithCookies();
      const access =
        localStorage.getItem(accessKey) ||
        (persistCookie ? getCookie(accessCookie) : null);
      if (access) {
        const payload = decodeJwtPayload<{ exp?: number }>(access);
        if (typeof payload?.exp === "number" && Number.isFinite(payload.exp)) {
          return payload.exp * 1000;
        }
      }
      const stored = localStorage.getItem(expiresAtKey);
      if (stored) {
        const parsed = Number(stored);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
      }
      const id =
        localStorage.getItem(idKey) ||
        (persistCookie ? getCookie(idCookie) : null);
      if (id) {
        const idPayload = decodeJwtPayload<{ exp?: number }>(id);
        if (
          typeof idPayload?.exp === "number" &&
          Number.isFinite(idPayload.exp)
        ) {
          return idPayload.exp * 1000;
        }
      }
      return null;
    },
    isAccessTokenExpiring(leewaySeconds = 30): boolean {
      if (typeof window === "undefined") return true;
      const access = this.getAccessToken();
      if (!access) return true;
      const payload = decodeJwtPayload<{ exp?: number }>(access);
      if (payload) {
        if (typeof payload.exp === "number") {
          return payload.exp * 1000 <= Date.now() + leewaySeconds * 1000;
        }
        return false;
      }
      const expiresAt = this.getExpiresAt();
      if (expiresAt === null) return false;
      return expiresAt <= Date.now() + leewaySeconds * 1000;
    },
    clear() {
      if (typeof window === "undefined") return;
      localStorage.removeItem(accessKey);
      localStorage.removeItem(refreshKey);
      localStorage.removeItem(idKey);
      localStorage.removeItem(expiresAtKey);
      localStorage.removeItem(updatedAtKey);
      sessionStorage.removeItem(txKey);
      if (persistCookie) {
        deleteCookie(accessCookie);
        deleteCookie(refreshCookie);
        deleteCookie(idCookie);
        deleteCookie(updatedAtCookie);
      }
    },
    saveTransaction(tx: OidcTransaction) {
      if (typeof window === "undefined") return;
      sessionStorage.setItem(txKey, JSON.stringify(tx));
    },
    getTransaction(): OidcTransaction | null {
      if (typeof window === "undefined") return null;
      const raw = sessionStorage.getItem(txKey);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as OidcTransaction;
      } catch {
        return null;
      }
    },
    clearTransaction() {
      if (typeof window === "undefined") return;
      sessionStorage.removeItem(txKey);
    },
    consumeTransaction(): OidcTransaction | null {
      if (typeof window === "undefined") return null;
      const raw = sessionStorage.getItem(txKey);
      sessionStorage.removeItem(txKey);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as OidcTransaction;
      } catch {
        return null;
      }
    },
  };
}

export async function buildAuthorizationUrl(params: {
  baseUrl: string;
  clientId: string;
  redirectUri: string;
  scope: string;
  redirectTo?: string;
  prompt?: string;
  screenHint?: "login" | "signup" | (string & {});
  loginHint?: string;
  maxAge?: number;
  acrValues?: string;
  extraParams?: Record<string, string>;
}): Promise<{ url: string; transaction: OidcTransaction }> {
  const state = randomBase64Url(24);
  const nonce = randomBase64Url(24);
  const codeVerifier = randomBase64Url(48);
  const codeChallenge = await createPkceChallenge(codeVerifier);
  const cleanBase = params.baseUrl.replace(/\/+$/, "");

  const query = new URLSearchParams({
    response_type: "code",
    client_id: params.clientId,
    redirect_uri: params.redirectUri,
    scope: params.scope,
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  if (params.prompt) {
    query.set("prompt", params.prompt);
  }
  if (params.screenHint) {
    query.set("screen_hint", params.screenHint);
  }
  if (params.loginHint) {
    query.set("login_hint", params.loginHint);
  }
  if (typeof params.maxAge === "number" && Number.isFinite(params.maxAge)) {
    query.set("max_age", String(Math.max(0, Math.floor(params.maxAge))));
  }
  if (params.acrValues) {
    query.set("acr_values", params.acrValues);
  }
  if (params.extraParams) {
    const reserved = new Set([
      "client_id",
      "redirect_uri",
      "response_type",
      "state",
      "nonce",
      "code_challenge",
      "code_challenge_method",
      "scope",
    ]);
    for (const [key, value] of Object.entries(params.extraParams)) {
      if (value !== undefined && value !== null && !reserved.has(key.toLowerCase())) {
        query.set(key, String(value));
      }
    }
  }

  return {
    url: `${cleanBase}/oidc/auth?${query.toString()}`,
    transaction: {
      state,
      nonce,
      codeVerifier,
      redirectUri: params.redirectUri,
      redirectTo: sanitizeRedirectTo(params.redirectTo, "/"),
    },
  };
}

async function readOidcErrorMessage(
  res: Response,
  fallbackPrefix: string
): Promise<string> {
  const text = await res.text().catch(() => "");
  if (!text) return `${fallbackPrefix} (${res.status})`;
  try {
    const body = JSON.parse(text) as {
      error_description?: string;
      error?: string;
      message?: string;
    };
    const detail = body.error_description || body.message || body.error || "";
    return detail ? `${fallbackPrefix} (${res.status}): ${detail}` : `${fallbackPrefix} (${res.status})`;
  } catch {
    return text || `${fallbackPrefix} (${res.status})`;
  }
}

export async function exchangeAuthorizationCode(params: {
  baseUrl: string;
  clientId: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  expectedNonce?: string;
  expectedIssuer?: string;
  clockSkewSeconds?: number;
}): Promise<OidcTokenSet> {
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${cleanBase}/oidc/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      client_id: params.clientId,
      code: params.code,
      redirect_uri: params.redirectUri,
      code_verifier: params.codeVerifier,
    }).toString(),
  });

  if (!res.ok) {
    throw new Error(await readOidcErrorMessage(res, "OIDC token exchange failed"));
  }

  const tokens = (await res.json()) as OidcTokenSet;

  if (tokens.id_token && (params.expectedNonce || params.expectedIssuer)) {
    validateIdTokenClaims(tokens.id_token, {
      clientId: params.clientId,
      nonce: params.expectedNonce,
      issuer: params.expectedIssuer,
      clockSkewSeconds: params.clockSkewSeconds,
    });
  }

  return tokens;
}

export async function refreshAccessToken(params: {
  baseUrl: string;
  clientId: string;
  refreshToken: string;
  scope?: string;
}): Promise<OidcTokenSet> {
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const form = new URLSearchParams({
    grant_type: "refresh_token",
    client_id: params.clientId,
    refresh_token: params.refreshToken,
  });
  if (params.scope) {
    form.set("scope", params.scope);
  }

  const res = await fetch(`${cleanBase}/oidc/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: form.toString(),
  });

  if (!res.ok) {
    throw new Error(await readOidcErrorMessage(res, "Token refresh failed"));
  }

  return (await res.json()) as OidcTokenSet;
}

export async function revokeOidcToken(params: {
  baseUrl: string;
  clientId: string;
  token: string;
  tokenTypeHint?: "access_token" | "refresh_token";
}): Promise<void> {
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const form = new URLSearchParams({
    token: params.token,
    client_id: params.clientId,
  });
  if (params.tokenTypeHint) {
    form.set("token_type_hint", params.tokenTypeHint);
  }

  const res = await fetch(`${cleanBase}/oidc/revoke`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: form.toString(),
    keepalive: true,
  });

  if (!res.ok) {
    throw new Error(await readOidcErrorMessage(res, "OIDC token revocation failed"));
  }
}

export function claimsToAngkorGateUser(
  claims: Record<string, unknown> | null | undefined
): AngkorGateUser | null {
  if (!claims || typeof claims.sub !== "string" || !claims.sub) return null;

  const picture =
    typeof claims.picture === "string"
      ? claims.picture
      : typeof claims.avatarUrl === "string"
        ? claims.avatarUrl
        : null;

  return {
    id: claims.sub,
    sub: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    name:
      typeof claims.name === "string"
        ? claims.name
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

export function parseUserFromJwt(token: string | null): AngkorGateUser | null {
  if (!token) return null;
  const claims = decodeJwtPayload<Record<string, unknown>>(token);
  return claimsToAngkorGateUser(claims);
}

export async function fetchOidcUser(
  baseUrl: string,
  accessToken: string
): Promise<AngkorGateUser | null> {
  const cleanBase = baseUrl.replace(/\/+$/, "");
  const res = await fetch(`${cleanBase}/oidc/me`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/json",
    },
  });

  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) {
    throw new Error(`OIDC_TRANSIENT_${res.status}`);
  }

  const claims = (await res.json()) as Record<string, unknown>;
  return claimsToAngkorGateUser(claims);
}

export function createAuthFetch(options: AuthFetchOptions): AuthFetchFn {
  const { baseUrl, allowedOrigins, getToken, refreshSession, onUnauthorized } = options;
  const cleanBase = baseUrl ? baseUrl.replace(/\/+$/, "") : "";

  const allowedOriginSet = new Set<string>();
  const registerOrigin = (raw?: string | null) => {
    if (!raw) return;
    try {
      const parsed = new URL(raw);
      if (
        (parsed.protocol === "http:" || parsed.protocol === "https:") &&
        !parsed.username &&
        !parsed.password
      ) {
        allowedOriginSet.add(parsed.origin);
      }
    } catch {
      // Ignore malformed origin entries
    }
  };
  registerOrigin(cleanBase);
  if (typeof window !== "undefined" && window.location?.origin) {
    registerOrigin(window.location.origin);
  }
  if (allowedOrigins) {
    for (const entry of allowedOrigins) {
      registerOrigin(entry);
    }
  }

  const resolveInput = (input: RequestInfo | URL): RequestInfo | URL => {
    if (
      typeof input === "string" &&
      cleanBase &&
      !/^https?:\/\//i.test(input)
    ) {
      return `${cleanBase}${input.startsWith("/") ? input : `/${input}`}`;
    }
    return input;
  };

  const shouldAttachBearer = (target: RequestInfo | URL): boolean => {
    const rawUrl =
      typeof target === "string"
        ? target
        : target instanceof URL
          ? target.toString()
          : target.url;
    if (!rawUrl || rawUrl.includes("\\") || /[\x00-\x1f\x7f]/.test(rawUrl)) {
      return false;
    }
    try {
      const fallbackBase =
        cleanBase || (typeof window !== "undefined" ? window.location.origin : "http://invalid.local");
      const parsed = new URL(rawUrl, fallbackBase);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return false;
      }
      return allowedOriginSet.has(parsed.origin);
    } catch {
      return false;
    }
  };

  return async (
    input: RequestInfo | URL,
    init: RequestInit = {}
  ): Promise<Response> => {
    const fetchFn = options.fetchImpl ?? fetch;
    const target = resolveInput(input);
    const canAttachAuth = shouldAttachBearer(target);
    const token = canAttachAuth ? await getToken() : null;

    const buildHeaders = (bearer: string | null): Headers => {
      const headers = new Headers(init.headers);
      if (canAttachAuth && bearer && !headers.has("Authorization")) {
        headers.set("Authorization", `Bearer ${bearer}`);
      }
      return headers;
    };

    const res = await fetchFn(target, {
      ...init,
      headers: buildHeaders(token),
    });

    if (res.status !== 401 || !refreshSession || !canAttachAuth) {
      if (res.status === 401 && canAttachAuth) {
        onUnauthorized?.();
      }
      return res;
    }

    const refreshed = await refreshSession();
    if (!refreshed?.access_token) {
      onUnauthorized?.();
      return res;
    }

    const retryHeaders = new Headers(init.headers);
    retryHeaders.set("Authorization", `Bearer ${refreshed.access_token}`);

    const retryRes = await fetchFn(target, {
      ...init,
      headers: retryHeaders,
    });

    if (retryRes.status === 401) {
      onUnauthorized?.();
    }

    return retryRes;
  };
}
