import { createRequire } from "node:module";
import { join, resolve as resolvePath } from "node:path";
import {
  BadGatewayException,
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import {
  AngkorGateError,
  hasAllPermissions,
  hasAllRoles,
  hasAnyPermission,
  hasAnyRole,
  type AngkorGateUser,
} from "@angkorgate/sdk";
import {
  ANGKORGATE_ALL_PERMISSIONS_KEY,
  ANGKORGATE_ALL_ROLES_KEY,
  ANGKORGATE_OPTIONAL_KEY,
  ANGKORGATE_OPTIONS,
  ANGKORGATE_PERMISSIONS_KEY,
  ANGKORGATE_PUBLIC_KEY,
  ANGKORGATE_ROLES_KEY,
  ANGKORGATE_WEBHOOK_KEY,
  type AngkorGateWebhookMetadata,
} from "./constants";
import { AngkorGateService, type AngkorGateModuleOptions } from "./service";

interface HostNestCommon {
  UnauthorizedException: typeof UnauthorizedException;
  ForbiddenException: typeof ForbiddenException;
  BadGatewayException: typeof BadGatewayException;
}

let cachedHostNestCommon: HostNestCommon | null = null;

/**
 * Resolves exception classes from the host app's `@nestjs/common` installation
 * (via entrypoint/argv/cwd resolution) so Nest's `instanceof HttpException` check
 * succeeds even when `@angkorgate/nestjs` is symlinked in a monorepo.
 */
function resolveHostNestCommon(): HostNestCommon {
  if (cachedHostNestCommon) return cachedHostNestCommon;

  const candidates: string[] = [];
  if (typeof require !== "undefined" && require?.main?.filename) {
    candidates.push(require.main.filename);
  }
  if (typeof process !== "undefined") {
    if (process.argv?.[1]) {
      candidates.push(resolvePath(process.argv[1]));
    }
    if (typeof process.cwd === "function") {
      candidates.push(join(process.cwd(), "__angkorgate_resolve__.cjs"));
    }
  }

  for (const base of candidates) {
    try {
      const req = createRequire(base);
      const mod = req("@nestjs/common") as Partial<HostNestCommon> | undefined;
      if (
        mod &&
        typeof mod.UnauthorizedException === "function" &&
        typeof mod.ForbiddenException === "function" &&
        typeof mod.BadGatewayException === "function"
      ) {
        cachedHostNestCommon = {
          UnauthorizedException: mod.UnauthorizedException,
          ForbiddenException: mod.ForbiddenException,
          BadGatewayException: mod.BadGatewayException,
        };
        return cachedHostNestCommon;
      }
    } catch {
      // Try next resolution candidate
    }
  }

  cachedHostNestCommon = {
    UnauthorizedException,
    ForbiddenException,
    BadGatewayException,
  };
  return cachedHostNestCommon;
}

interface HttpRequestWithAuth {
  headers?: Record<string, string | string[] | undefined>;
  authUser?: AngkorGateUser;
  rawBody?: string | Uint8Array;
  body?: unknown;
}

function getHeader(
  req: HttpRequestWithAuth,
  name: string
): string | undefined {
  if (!req.headers) return undefined;
  const target = name.toLowerCase();
  for (const [key, value] of Object.entries(req.headers)) {
    if (key.toLowerCase() === target) {
      const first = Array.isArray(value) ? value[0] : value;
      return typeof first === "string" ? first : undefined;
    }
  }
  return undefined;
}

function extractBearerToken(req: HttpRequestWithAuth): string | null {
  const header = getHeader(req, "authorization")?.trim();
  if (!header) return null;
  const match = header.match(/^bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token || null;
}

function extractApiKey(
  req: HttpRequestWithAuth,
  headerName = "x-api-key"
): string | null {
  const header = getHeader(req, headerName)?.trim();
  return header || null;
}

function isApiKeyPrefix(token: string): boolean {
  return (
    token.startsWith("ag_live_") ||
    token.startsWith("ag_test_") ||
    token.startsWith("ag_")
  );
}

@Injectable()
export class AngkorGateAuthGuard implements CanActivate {
  constructor(
    @Inject(AngkorGateService)
    private readonly angkorGate: AngkorGateService,
    @Optional()
    @Inject(Reflector)
    private readonly reflector?: Reflector,
    @Optional()
    @Inject(ANGKORGATE_OPTIONS)
    private readonly options?: AngkorGateModuleOptions
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const reflector = this.reflector ?? new Reflector();
    const isPublic = reflector.getAllAndOverride<boolean>(
      ANGKORGATE_PUBLIC_KEY,
      [context.getHandler(), context.getClass()]
    );
    if (isPublic) return true;

    const isOptional =
      reflector.getAllAndOverride<boolean>(ANGKORGATE_OPTIONAL_KEY, [
        context.getHandler(),
        context.getClass(),
      ]) ??
      this.options?.optional ??
      false;

    const req = context.switchToHttp().getRequest<HttpRequestWithAuth>();
    const acceptApiKey = this.options?.acceptApiKey !== false;
    const apiKeyHeader = this.options?.apiKeyHeader || "x-api-key";

    const bearerToken = extractBearerToken(req);
    const apiKeyHeaderValue = acceptApiKey ? extractApiKey(req, apiKeyHeader) : null;
    const token = bearerToken ?? apiKeyHeaderValue;

    if (!token) {
      if (isOptional) return true;
      const { UnauthorizedException: HostUnauthorized } =
        resolveHostNestCommon();
      throw new HostUnauthorized(
        "Missing or invalid Authorization Bearer token"
      );
    }

    const isApiKey =
      acceptApiKey &&
      ((!bearerToken && Boolean(apiKeyHeaderValue)) ||
        (bearerToken !== null && isApiKeyPrefix(bearerToken)));

    let user: AngkorGateUser | null;
    try {
      user = isApiKey
        ? await this.angkorGate.verifyToken(token, {
            isApiKey: true,
            ...(this.options?.apiKeyVerifyPath !== undefined
              ? { apiKeyVerifyPath: this.options.apiKeyVerifyPath }
              : {}),
          })
        : await this.angkorGate.verifyToken(token);
    } catch (err) {
      if (
        err instanceof AngkorGateError &&
        err.status >= 400 &&
        err.status < 500
      ) {
        const { UnauthorizedException: HostUnauthorized } =
          resolveHostNestCommon();
        throw new HostUnauthorized(
          err.message || "Invalid or expired AngkorGate token"
        );
      }
      const { BadGatewayException: HostBadGateway } = resolveHostNestCommon();
      const message =
        err instanceof AngkorGateError && err.status >= 500
          ? err.message || "AngkorGate SSO upstream error"
          : "Unable to reach AngkorGate SSO server";
      throw new HostBadGateway(message);
    }

    if (!user) {
      const { UnauthorizedException: HostUnauthorized } =
        resolveHostNestCommon();
      throw new HostUnauthorized("Invalid or expired AngkorGate token");
    }

    req.authUser = user;
    return true;
  }
}

@Injectable()
export class AngkorGateRolesGuard implements CanActivate {
  constructor(
    @Optional()
    @Inject(Reflector)
    private readonly reflector?: Reflector
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const reflector = this.reflector ?? new Reflector();
    const targets = [context.getHandler(), context.getClass()];
    const anyRoles = reflector.getAllAndOverride<string[]>(
      ANGKORGATE_ROLES_KEY,
      targets
    );
    const allRoles = reflector.getAllAndOverride<string[]>(
      ANGKORGATE_ALL_ROLES_KEY,
      targets
    );

    const hasAnyRequirement = Boolean(anyRoles && anyRoles.length > 0);
    const hasAllRequirement = Boolean(allRoles && allRoles.length > 0);
    if (!hasAnyRequirement && !hasAllRequirement) return true;

    const req = context.switchToHttp().getRequest<HttpRequestWithAuth>();
    if (!req.authUser) {
      const { UnauthorizedException: HostUnauthorized } =
        resolveHostNestCommon();
      throw new HostUnauthorized("Unauthorized");
    }

    if (hasAnyRequirement && !hasAnyRole(req.authUser, anyRoles!)) {
      const { ForbiddenException: HostForbidden } = resolveHostNestCommon();
      throw new HostForbidden({
        message: "Forbidden: missing required role",
        requiredRoles: anyRoles,
      });
    }

    if (hasAllRequirement && !hasAllRoles(req.authUser, allRoles!)) {
      const { ForbiddenException: HostForbidden } = resolveHostNestCommon();
      throw new HostForbidden({
        message: "Forbidden: missing required roles",
        requiredRoles: allRoles,
      });
    }

    return true;
  }
}

@Injectable()
export class AngkorGatePermissionsGuard implements CanActivate {
  constructor(
    @Optional()
    @Inject(Reflector)
    private readonly reflector?: Reflector
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const reflector = this.reflector ?? new Reflector();
    const targets = [context.getHandler(), context.getClass()];
    const anyPermissions = reflector.getAllAndOverride<string[]>(
      ANGKORGATE_PERMISSIONS_KEY,
      targets
    );
    const allPermissions = reflector.getAllAndOverride<string[]>(
      ANGKORGATE_ALL_PERMISSIONS_KEY,
      targets
    );

    const hasAnyRequirement = Boolean(
      anyPermissions && anyPermissions.length > 0
    );
    const hasAllRequirement = Boolean(
      allPermissions && allPermissions.length > 0
    );
    if (!hasAnyRequirement && !hasAllRequirement) return true;

    const req = context.switchToHttp().getRequest<HttpRequestWithAuth>();
    if (!req.authUser) {
      const { UnauthorizedException: HostUnauthorized } =
        resolveHostNestCommon();
      throw new HostUnauthorized("Unauthorized");
    }

    if (
      hasAnyRequirement &&
      !hasAnyPermission(req.authUser, anyPermissions!)
    ) {
      const { ForbiddenException: HostForbidden } = resolveHostNestCommon();
      throw new HostForbidden({
        message: "Forbidden: missing required permission",
        requiredPermissions: anyPermissions,
      });
    }

    if (
      hasAllRequirement &&
      !hasAllPermissions(req.authUser, allPermissions!)
    ) {
      const { ForbiddenException: HostForbidden } = resolveHostNestCommon();
      throw new HostForbidden({
        message: "Forbidden: missing required permissions",
        requiredPermissions: allPermissions,
      });
    }

    return true;
  }
}

@Injectable()
export class AngkorGateWebhookGuard implements CanActivate {
  constructor(
    @Inject(AngkorGateService)
    private readonly angkorGate: AngkorGateService,
    @Optional()
    @Inject(Reflector)
    private readonly reflector?: Reflector
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const reflector = this.reflector ?? new Reflector();
    const metadata = reflector.getAllAndOverride<
      AngkorGateWebhookMetadata | undefined
    >(ANGKORGATE_WEBHOOK_KEY, [context.getHandler(), context.getClass()]);

    const req = context.switchToHttp().getRequest<HttpRequestWithAuth>();
    const signature = getHeader(req, "x-angkorgate-signature");
    if (!signature) {
      const { UnauthorizedException: HostUnauthorized } =
        resolveHostNestCommon();
      throw new HostUnauthorized("Missing X-AngkorGate-Signature header");
    }

    let rawBody: string | Uint8Array;
    if (
      typeof req.rawBody === "string" ||
      req.rawBody instanceof Uint8Array
    ) {
      rawBody = req.rawBody;
    } else if (
      typeof req.body === "string" ||
      req.body instanceof Uint8Array
    ) {
      rawBody = req.body;
    } else if (req.body !== undefined) {
      rawBody = JSON.stringify(req.body);
    } else {
      rawBody = "";
    }

    const isValid = await this.angkorGate.verifyWebhookSignature(
      rawBody,
      signature,
      metadata?.secret
    );
    if (!isValid) {
      const { UnauthorizedException: HostUnauthorized } =
        resolveHostNestCommon();
      throw new HostUnauthorized("Invalid X-AngkorGate-Signature");
    }

    return true;
  }
}
