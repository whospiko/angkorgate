import {
  AngkorGateClient,
  AngkorGateError,
  hasAllPermissions,
  hasAllRoles,
  hasAnyPermission,
  hasAnyRole,
  verifyWebhookSignature,
  type AngkorGateClientConfig,
  type AngkorGateUser,
  type VerifyTokenOptions,
  type WebhookPayload,
} from "@angkorgate/sdk";
import type { NextFunction, Request, Response } from "express";

export interface AngkorGateRequest extends Request {
  authUser?: AngkorGateUser;
  rawBody?: Buffer | Uint8Array | string;
  webhookEvent?: WebhookPayload;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AngkorGateUser;
      rawBody?: Buffer | Uint8Array | string;
      webhookEvent?: WebhookPayload;
    }
  }
}

export interface AngkorGateUnauthorizedInfo {
  reason:
    | "missing_token"
    | "invalid_token"
    | "unauthenticated"
    | "missing_signature"
    | "invalid_signature";
  message: string;
  status: 401;
}

export interface AngkorGateForbiddenInfo {
  message: string;
  requiredRoles?: string[];
  requiredPermissions?: string[];
  mode?: "any_role" | "all_roles" | "any_permission" | "all_permissions" | "role_or_permission";
}

export type AngkorGateUnauthorizedHandler = (
  req: AngkorGateRequest,
  res: Response,
  next: NextFunction,
  info: AngkorGateUnauthorizedInfo
) => void | Promise<void>;

export type AngkorGateForbiddenHandler = (
  req: AngkorGateRequest,
  res: Response,
  next: NextFunction,
  info: AngkorGateForbiddenInfo
) => void | Promise<void>;

export type AngkorGateErrorHandler = (
  err: unknown,
  req: AngkorGateRequest,
  res: Response,
  next: NextFunction
) => void | Promise<void>;

export interface AngkorGateGuardOptions {
  /**
   * Optional custom handler when a request has no authenticated `req.authUser`.
   */
  onUnauthorized?: AngkorGateUnauthorizedHandler;
  /**
   * Optional custom handler when `req.authUser` lacks the required role/permission.
   */
  onForbidden?: AngkorGateForbiddenHandler;
}

export interface AngkorGateAuthOptions
  extends AngkorGateClientConfig,
    AngkorGateGuardOptions {
  /**
   * Optional pre-configured `AngkorGateClient` instance to reuse.
   */
  client?: AngkorGateClient;
  /**
   * When true, requests without a Bearer token or API key are allowed through with `req.authUser = undefined`.
   */
  optional?: boolean;
  /**
   * Enable `x-api-key` header and `ag_live_`/`ag_test_` API key authentication. Defaults to `true`.
   */
  allowApiKey?: boolean;
  /**
   * Header name checked for API keys when `allowApiKey` is enabled. Defaults to `"x-api-key"`.
   */
  apiKeyHeader?: string;
  /**
   * Optional verification endpoint path passed to `client.verifyToken()` for API keys.
   */
  apiKeyVerifyPath?: string;
  /**
   * Optional custom error handler if AngkorGate cannot be reached or returns an upstream 5xx error.
   */
  onError?: AngkorGateErrorHandler;
}

export type AngkorGateAuthMiddleware = ((
  req: AngkorGateRequest,
  res: Response,
  next: NextFunction
) => Promise<void>) & {
  client: AngkorGateClient;
};

export interface AngkorGateRoleOrPermissionOptions extends AngkorGateGuardOptions {
  roles?: string[];
  permissions?: string[];
}

export interface AngkorGateWebhookOptions {
  /**
   * Webhook signing secret (`whsec_...`) used to verify `X-AngkorGate-Signature`.
   */
  secret: string;
  /**
   * Optional signature header name. Defaults to `"x-angkorgate-signature"`.
   */
  signatureHeader?: string;
  /**
   * Optional callback invoked with the verified `WebhookPayload`.
   * If `onEvent` sends a response (`res.headersSent`) or calls `next()`, the middleware finishes;
   * otherwise `next()` is invoked automatically for downstream route handlers.
   */
  onEvent?: (
    payload: WebhookPayload,
    req: AngkorGateRequest,
    res: Response,
    next: NextFunction
  ) => void | Promise<void>;
  /**
   * Optional custom handler when the webhook signature header is missing or invalid.
   */
  onUnauthorized?: AngkorGateUnauthorizedHandler;
  /**
   * Optional custom error handler if payload parsing or `onEvent` throws.
   */
  onError?: AngkorGateErrorHandler;
}

export interface AngkorGateExpressOptions extends AngkorGateAuthOptions {
  /**
   * Optional default webhook signing secret used by `webhook()` when `secret` is omitted per route.
   */
  webhookSecret?: string;
}

export interface AngkorGateExpressInstance {
  client: AngkorGateClient;
  auth: AngkorGateAuthMiddleware;
  requireRole: (
    role: string | string[],
    options?: AngkorGateGuardOptions
  ) => (req: AngkorGateRequest, res: Response, next: NextFunction) => void;
  requireAllRoles: (
    roles: string | string[],
    options?: AngkorGateGuardOptions
  ) => (req: AngkorGateRequest, res: Response, next: NextFunction) => void;
  requirePermission: (
    permission: string | string[],
    options?: AngkorGateGuardOptions
  ) => (req: AngkorGateRequest, res: Response, next: NextFunction) => void;
  requireAllPermissions: (
    permissions: string | string[],
    options?: AngkorGateGuardOptions
  ) => (req: AngkorGateRequest, res: Response, next: NextFunction) => void;
  requireRoleOrPermission: (
    options: AngkorGateRoleOrPermissionOptions
  ) => (req: AngkorGateRequest, res: Response, next: NextFunction) => void;
  webhook: (
    options?: Omit<AngkorGateWebhookOptions, "secret"> & { secret?: string }
  ) => (req: AngkorGateRequest, res: Response, next: NextFunction) => Promise<void>;
}

function getHeaderValue(req: Request, name: string): string | null {
  const headers = req.headers as Record<string, string | string[] | undefined> | undefined;
  if (!headers) return null;

  const target = name.toLowerCase();
  let raw = headers[target];
  if (raw === undefined) {
    for (const [key, value] of Object.entries(headers)) {
      if (key.toLowerCase() === target) {
        raw = value;
        break;
      }
    }
  }

  if (Array.isArray(raw)) {
    raw = raw[0];
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  return trimmed || null;
}

function isApiKeyPrefix(token: string): boolean {
  return token.startsWith("ag_live_") || token.startsWith("ag_test_");
}

interface ExtractedCredential {
  token: string;
  isApiKey: boolean;
}

function extractCredential(
  req: Request,
  allowApiKey: boolean,
  apiKeyHeader: string
): ExtractedCredential | null {
  const authHeader = getHeaderValue(req, "authorization");
  if (authHeader) {
    const match = /^bearer\s+(.+)$/i.exec(authHeader);
    if (match) {
      const token = match[1].trim();
      if (token) {
        const apiKeyToken = isApiKeyPrefix(token);
        if (apiKeyToken && !allowApiKey) {
          return null;
        }
        return { token, isApiKey: apiKeyToken };
      }
    }
  }

  if (allowApiKey) {
    const apiKey = getHeaderValue(req, apiKeyHeader);
    if (apiKey) {
      return { token: apiKey, isApiKey: true };
    }
  }

  return null;
}

async function handleUnauthorized(
  req: AngkorGateRequest,
  res: Response,
  next: NextFunction,
  info: AngkorGateUnauthorizedInfo,
  handler?: AngkorGateUnauthorizedHandler
): Promise<void> {
  if (handler) {
    await handler(req, res, next, info);
    return;
  }
  res.status(401).json({ error: info.message });
}

async function handleForbidden(
  req: AngkorGateRequest,
  res: Response,
  next: NextFunction,
  info: AngkorGateForbiddenInfo,
  handler?: AngkorGateForbiddenHandler
): Promise<void> {
  if (handler) {
    await handler(req, res, next, info);
    return;
  }
  res.status(403).json({
    error: info.message,
    ...(info.requiredRoles !== undefined ? { requiredRoles: info.requiredRoles } : {}),
    ...(info.requiredPermissions !== undefined
      ? { requiredPermissions: info.requiredPermissions }
      : {}),
  });
}

function createAuthGuard(
  predicate: (user: AngkorGateUser) => boolean,
  buildForbiddenInfo: () => AngkorGateForbiddenInfo,
  options?: AngkorGateGuardOptions
) {
  return (req: AngkorGateRequest, res: Response, next: NextFunction): void => {
    if (!req.authUser) {
      void Promise.resolve(
        handleUnauthorized(
          req,
          res,
          next,
          { reason: "unauthenticated", message: "Unauthorized", status: 401 },
          options?.onUnauthorized
        )
      ).catch(next);
      return;
    }

    if (!predicate(req.authUser)) {
      void Promise.resolve(
        handleForbidden(req, res, next, buildForbiddenInfo(), options?.onForbidden)
      ).catch(next);
      return;
    }

    next();
  };
}

/**
 * Express middleware that verifies `Authorization: Bearer <token>` (case-insensitive) or
 * `x-api-key` / `ag_live_` / `ag_test_` API keys against AngkorGate and attaches `req.authUser`.
 * Exposes `.client` on the returned middleware function for direct SDK access.
 */
export function angkorgateAuth(
  options: AngkorGateAuthOptions
): AngkorGateAuthMiddleware {
  const client = options.client ?? new AngkorGateClient(options);
  const allowApiKey = options.allowApiKey ?? true;
  const apiKeyHeader = options.apiKeyHeader || "x-api-key";

  const middleware = async (
    req: AngkorGateRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const credential = extractCredential(req, allowApiKey, apiKeyHeader);

    if (!credential) {
      if (options.optional) {
        next();
        return;
      }
      await handleUnauthorized(
        req,
        res,
        next,
        {
          reason: "missing_token",
          message: "Missing or invalid Authorization Bearer token",
          status: 401,
        },
        options.onUnauthorized
      );
      return;
    }

    try {
      const verifyOptions: VerifyTokenOptions | undefined =
        credential.isApiKey ||
        options.issuer !== undefined ||
        options.audience !== undefined ||
        options.apiKeyVerifyPath !== undefined
          ? {
              ...(credential.isApiKey ? { isApiKey: true } : {}),
              ...(options.apiKeyVerifyPath !== undefined
                ? { apiKeyVerifyPath: options.apiKeyVerifyPath }
                : {}),
              ...(options.issuer !== undefined ? { issuer: options.issuer } : {}),
              ...(options.audience !== undefined ? { audience: options.audience } : {}),
            }
          : undefined;

      const user = verifyOptions
        ? await client.verifyToken(credential.token, verifyOptions)
        : await client.verifyToken(credential.token);

      if (!user) {
        await handleUnauthorized(
          req,
          res,
          next,
          {
            reason: "invalid_token",
            message: "Invalid or expired AngkorGate token",
            status: 401,
          },
          options.onUnauthorized
        );
        return;
      }

      req.authUser = user;
      next();
    } catch (err) {
      if (options.onError) {
        await options.onError(err, req, res, next);
        return;
      }

      if (err instanceof AngkorGateError && err.status >= 400 && err.status < 500) {
        await handleUnauthorized(
          req,
          res,
          next,
          {
            reason: "invalid_token",
            message: err.message || "Invalid or expired AngkorGate token",
            status: 401,
          },
          options.onUnauthorized
        );
        return;
      }

      res.status(502).json({ error: "Unable to reach AngkorGate SSO server" });
    }
  };

  return Object.assign(middleware, { client });
}

/**
 * Requires the authenticated user to hold at least one of the specified roles (case-insensitive).
 */
export function requireRole(
  role: string | string[],
  options?: AngkorGateGuardOptions
) {
  const roles = Array.isArray(role) ? role : [role];
  return createAuthGuard(
    (user) => hasAnyRole(user, roles),
    () => ({
      message: "Forbidden: missing required role",
      requiredRoles: roles,
      mode: "any_role",
    }),
    options
  );
}

/**
 * Requires the authenticated user to hold ALL of the specified roles (case-insensitive).
 */
export function requireAllRoles(
  role: string | string[],
  options?: AngkorGateGuardOptions
) {
  const roles = Array.isArray(role) ? role : [role];
  return createAuthGuard(
    (user) => hasAllRoles(user, roles),
    () => ({
      message: "Forbidden: missing required roles",
      requiredRoles: roles,
      mode: "all_roles",
    }),
    options
  );
}

/**
 * Requires the authenticated user to hold at least one of the specified permissions.
 */
export function requirePermission(
  permission: string | string[],
  options?: AngkorGateGuardOptions
) {
  const permissions = Array.isArray(permission) ? permission : [permission];
  return createAuthGuard(
    (user) => hasAnyPermission(user, permissions),
    () => ({
      message: "Forbidden: missing required permission",
      requiredPermissions: permissions,
      mode: "any_permission",
    }),
    options
  );
}

/**
 * Requires the authenticated user to hold ALL of the specified permissions.
 */
export function requireAllPermissions(
  permission: string | string[],
  options?: AngkorGateGuardOptions
) {
  const permissions = Array.isArray(permission) ? permission : [permission];
  return createAuthGuard(
    (user) => hasAllPermissions(user, permissions),
    () => ({
      message: "Forbidden: missing required permissions",
      requiredPermissions: permissions,
      mode: "all_permissions",
    }),
    options
  );
}

/**
 * Requires either one of the specified roles OR one of the specified permissions.
 */
export function requireRoleOrPermission(
  options: AngkorGateRoleOrPermissionOptions
) {
  const roles = options.roles || [];
  const permissions = options.permissions || [];

  return createAuthGuard(
    (user) =>
      (roles.length > 0 && hasAnyRole(user, roles)) ||
      (permissions.length > 0 && hasAnyPermission(user, permissions)),
    () => ({
      message: "Forbidden: insufficient AngkorGate role or permission",
      requiredRoles: roles,
      requiredPermissions: permissions,
      mode: "role_or_permission",
    }),
    options
  );
}

function resolveRawWebhookPayload(req: AngkorGateRequest): {
  rawBody: string | Uint8Array | null;
  parsedBody?: unknown;
} {
  if (
    typeof req.rawBody === "string" ||
    Buffer.isBuffer(req.rawBody) ||
    req.rawBody instanceof Uint8Array
  ) {
    return {
      rawBody: req.rawBody,
      parsedBody:
        req.body !== undefined &&
        typeof req.body === "object" &&
        !Buffer.isBuffer(req.body) &&
        !(req.body instanceof Uint8Array)
          ? req.body
          : undefined,
    };
  }

  if (Buffer.isBuffer(req.body) || req.body instanceof Uint8Array) {
    return { rawBody: req.body };
  }

  if (typeof req.body === "string") {
    return { rawBody: req.body };
  }

  if (req.body !== undefined && req.body !== null) {
    return {
      rawBody: JSON.stringify(req.body),
      parsedBody: req.body,
    };
  }

  return { rawBody: null };
}

function parseWebhookEventPayload(
  rawBody: string | Uint8Array,
  parsedBody?: unknown
): WebhookPayload {
  const candidate =
    parsedBody !== undefined
      ? parsedBody
      : JSON.parse(
          typeof rawBody === "string"
            ? rawBody
            : new TextDecoder().decode(rawBody)
        );

  if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
    throw new Error("Webhook payload must be a JSON object");
  }

  return candidate as WebhookPayload;
}

/**
 * Express middleware that verifies AngkorGate's `X-AngkorGate-Signature` (`sha256=<hex>`)
 * using `req.rawBody` / raw `Buffer` `req.body` when available, falling back to `JSON.stringify(req.body)`.
 * Attaches the parsed payload to `req.webhookEvent` and optionally invokes `onEvent`.
 */
export function angkorgateWebhook(options: AngkorGateWebhookOptions) {
  if (!options?.secret) {
    throw new Error("angkorgateWebhook requires a non-empty secret");
  }

  const signatureHeaderName = options.signatureHeader || "x-angkorgate-signature";

  return async (
    req: AngkorGateRequest,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    const signature = getHeaderValue(req, signatureHeaderName);
    if (!signature) {
      await handleUnauthorized(
        req,
        res,
        next,
        {
          reason: "missing_signature",
          message: "Missing X-AngkorGate-Signature header",
          status: 401,
        },
        options.onUnauthorized
      );
      return;
    }

    const { rawBody, parsedBody } = resolveRawWebhookPayload(req);
    if (rawBody === null) {
      res.status(400).json({
        error:
          "Missing webhook request body; mount express.raw() or express.json() before angkorgateWebhook",
      });
      return;
    }

    try {
      const valid = await verifyWebhookSignature(rawBody, signature, options.secret);
      if (!valid) {
        await handleUnauthorized(
          req,
          res,
          next,
          {
            reason: "invalid_signature",
            message: "Invalid X-AngkorGate-Signature",
            status: 401,
          },
          options.onUnauthorized
        );
        return;
      }

      let payload: WebhookPayload;
      try {
        payload = parseWebhookEventPayload(rawBody, parsedBody);
      } catch {
        res.status(400).json({ error: "Invalid JSON webhook payload" });
        return;
      }

      req.webhookEvent = payload;

      if (options.onEvent) {
        let nextCalled = false;
        const wrappedNext: NextFunction = ((err?: unknown) => {
          nextCalled = true;
          next(err);
        }) as NextFunction;

        await options.onEvent(payload, req, res, wrappedNext);

        if (!nextCalled && !res.headersSent) {
          next();
        }
        return;
      }

      next();
    } catch (err) {
      if (options.onError) {
        await options.onError(err, req, res, next);
        return;
      }
      next(err);
    }
  };
}

/**
 * Factory creating a shared `AngkorGateClient` and pre-wired Express auth, RBAC,
 * and webhook middlewares sharing configuration and custom error/auth callbacks.
 */
export function createAngkorGateExpress(
  options: AngkorGateExpressOptions
): AngkorGateExpressInstance {
  const client = options.client ?? new AngkorGateClient(options);
  const auth = angkorgateAuth({ ...options, client });

  const mergeGuardOptions = (
    override?: AngkorGateGuardOptions
  ): AngkorGateGuardOptions => ({
    onUnauthorized: override?.onUnauthorized ?? options.onUnauthorized,
    onForbidden: override?.onForbidden ?? options.onForbidden,
  });

  return {
    client,
    auth,
    requireRole: (role, guardOptions) =>
      requireRole(role, mergeGuardOptions(guardOptions)),
    requireAllRoles: (roles, guardOptions) =>
      requireAllRoles(roles, mergeGuardOptions(guardOptions)),
    requirePermission: (permission, guardOptions) =>
      requirePermission(permission, mergeGuardOptions(guardOptions)),
    requireAllPermissions: (permissions, guardOptions) =>
      requireAllPermissions(permissions, mergeGuardOptions(guardOptions)),
    requireRoleOrPermission: (guardOptions) =>
      requireRoleOrPermission({
        ...guardOptions,
        ...mergeGuardOptions(guardOptions),
      }),
    webhook: (webhookOptions = {}) => {
      const secret = webhookOptions.secret ?? options.webhookSecret;
      if (!secret) {
        throw new Error(
          "webhook() requires a secret (pass `secret` or configure `webhookSecret` in createAngkorGateExpress)"
        );
      }
      return angkorgateWebhook({
        onUnauthorized: options.onUnauthorized,
        onError: options.onError,
        ...webhookOptions,
        secret,
      });
    },
  };
}

export {
  AngkorGateClient,
  AngkorGateError,
  buildAuthorizationUrl,
  buildEndSessionUrl,
  createPkceChallenge,
  decodeJwtPayload,
  exchangeAuthorizationCode,
  hasAllPermissions,
  hasAllRoles,
  hasAnyPermission,
  hasAnyRole,
  hasPermission,
  hasRole,
  isJwtUnexpired,
  isMfaChallenge,
  normalizeStringArray,
  randomBase64Url,
  refreshAccessToken,
  verifyWebhookSignature,
  type AngkorGateClientConfig,
  type AngkorGateSession,
  type AngkorGateUser,
  type CoreAuthResponse,
  type CoreLoginResponse,
  type CustomerRecord,
  type EmployeeRecord,
  type MfaChallengeDto,
  type MfaLoginSuccessResponse,
  type OidcDiscoveryDocument,
  type OidcTokenSet,
  type UserProfileRecord,
  type VerifyTokenOptions,
  type WebhookEventName,
  type WebhookPayload,
} from "@angkorgate/sdk";
