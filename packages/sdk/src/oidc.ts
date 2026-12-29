import { AngkorGateError } from "./errors";
import type { OidcTokenSet, OidcTransaction } from "./types";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function encodeBasicAuth(clientId: string, clientSecret: string): string {
  const raw = `${clientId}:${clientSecret}`;
  const encoded =
    typeof btoa === "function"
      ? btoa(raw)
      : Buffer.from(raw, "utf-8").toString("base64");
  return `Basic ${encoded}`;
}

async function parseOidcError(
  res: Response,
  fallbackMessage: string
): Promise<AngkorGateError> {
  const text = await res.text().catch(() => "");
  let details: unknown = text || undefined;
  let message = `${fallbackMessage} (${res.status})`;

  if (text) {
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      details = parsed;
      const candidate =
        parsed.error_description ?? parsed.message ?? parsed.error;
      if (typeof candidate === "string" && candidate.trim()) {
        message = candidate;
      } else {
        message = text;
      }
    } catch {
      message = text;
    }
  }

  return new AngkorGateError(message, res.status, details);
}

export function randomBase64Url(byteLength = 32): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

export async function createPkceChallenge(verifier: string): Promise<string> {
  const data = new TextEncoder().encode(verifier);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return toBase64Url(new Uint8Array(digest));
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

export function isJwtUnexpired(token: string): boolean {
  const payload = decodeJwtPayload<{ exp?: number }>(token);
  if (!payload) return false;
  const now = Math.floor(Date.now() / 1000);
  return !payload.exp || payload.exp > now;
}

export async function buildAuthorizationUrl(params: {
  baseUrl: string;
  clientId: string;
  redirectUri: string;
  scope?: string;
  redirectTo?: string;
  prompt?: "none" | "login" | "consent" | "select_account" | "create" | (string & {});
  screen_hint?: "login" | "signup" | (string & {});
  screenHint?: "login" | "signup" | (string & {});
  resource?: string | string[];
  login_hint?: string;
  loginHint?: string;
  ui_locales?: string;
  uiLocales?: string;
  acr_values?: string;
  acrValues?: string;
  extraParams?: Record<string, string | undefined>;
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
    scope: params.scope || "openid profile email roles offline_access",
    state,
    nonce,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
  });

  if (params.prompt) {
    query.set("prompt", params.prompt);
  }
  const screenHint = params.screen_hint ?? params.screenHint;
  if (screenHint) {
    query.set("screen_hint", screenHint);
  }
  if (params.resource) {
    const resources = Array.isArray(params.resource)
      ? params.resource
      : [params.resource];
    for (const r of resources) {
      if (r) query.append("resource", r);
    }
  }
  const loginHint = params.login_hint ?? params.loginHint;
  if (loginHint) {
    query.set("login_hint", loginHint);
  }
  const uiLocales = params.ui_locales ?? params.uiLocales;
  if (uiLocales) {
    query.set("ui_locales", uiLocales);
  }
  const acrValues = params.acr_values ?? params.acrValues;
  if (acrValues) {
    query.set("acr_values", acrValues);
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
    for (const [k, v] of Object.entries(params.extraParams)) {
      if (v !== undefined && !reserved.has(k.toLowerCase())) {
        query.set(k, v);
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
      redirectTo: params.redirectTo || "/",
    },
  };
}

export function buildEndSessionUrl(params: {
  baseUrl: string;
  postLogoutRedirectUri?: string;
  idTokenHint?: string | null;
  state?: string;
  clientId?: string;
}): string {
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const query = new URLSearchParams();
  if (params.postLogoutRedirectUri) {
    query.set("post_logout_redirect_uri", params.postLogoutRedirectUri);
  }
  if (params.idTokenHint) {
    query.set("id_token_hint", params.idTokenHint);
  }
  if (params.state) {
    query.set("state", params.state);
  }
  if (params.clientId) {
    query.set("client_id", params.clientId);
  }
  const qs = query.toString();
  return `${cleanBase}/oidc/session/end${qs ? `?${qs}` : ""}`;
}

export async function exchangeAuthorizationCode(params: {
  baseUrl: string;
  clientId: string;
  clientSecret?: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
  fetchImpl?: typeof fetch;
}): Promise<OidcTokenSet> {
  const fetchFn = params.fetchImpl || fetch;
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: params.code,
    redirect_uri: params.redirectUri,
    code_verifier: params.codeVerifier,
  });

  if (params.clientSecret) {
    headers.Authorization = encodeBasicAuth(params.clientId, params.clientSecret);
  } else {
    body.set("client_id", params.clientId);
  }

  const res = await fetchFn(`${cleanBase}/oidc/token`, {
    method: "POST",
    headers,
    body: body.toString(),
  });

  if (!res.ok) {
    throw await parseOidcError(res, "OIDC token exchange failed");
  }

  return (await res.json()) as OidcTokenSet;
}

export async function refreshAccessToken(params: {
  baseUrl: string;
  clientId: string;
  clientSecret?: string;
  refreshToken: string;
  fetchImpl?: typeof fetch;
}): Promise<OidcTokenSet> {
  const fetchFn = params.fetchImpl || fetch;
  const cleanBase = params.baseUrl.replace(/\/+$/, "");
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: params.refreshToken,
  });

  if (params.clientSecret) {
    headers.Authorization = encodeBasicAuth(params.clientId, params.clientSecret);
  } else {
    body.set("client_id", params.clientId);
  }

  const res = await fetchFn(`${cleanBase}/oidc/token`, {
    method: "POST",
    headers,
    body: body.toString(),
  });

  if (!res.ok) {
    throw await parseOidcError(res, "Token refresh failed");
  }

  return (await res.json()) as OidcTokenSet;
}
