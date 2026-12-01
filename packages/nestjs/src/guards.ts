import { createRequire } from "node:module";
import { join } from "node:path";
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

function resolveHostNestCommon(): {
  UnauthorizedException: typeof UnauthorizedException;
  ForbiddenException: typeof ForbiddenException;
  BadGatewayException: typeof BadGatewayException;
} {
  try {
    const req = createRequire(join(process.cwd(), "package.json"));
    return req("@nestjs/common");
  } catch {
    return { UnauthorizedException, ForbiddenException, BadGatewayException };
  }
}
import {
  hasAnyPermission,
  hasAnyRole,
  type AngkorGateUser,
} from "@angkorgate/sdk";
import {
  ANGKORGATE_OPTIONS,
  ANGKORGATE_PERMISSIONS_KEY,
  ANGKORGATE_PUBLIC_KEY,
  ANGKORGATE_ROLES_KEY,
} from "./constants";
import { AngkorGateService, type AngkorGateModuleOptions } from "./service";

interface HttpRequestWithAuth {
  headers?: Record<string, string | string[] | undefined>;
  authUser?: AngkorGateUser;
}

function extractBearerToken(req: HttpRequestWithAuth): string | null {
  const raw = req.headers?.authorization ?? req.headers?.Authorization;
  const header = Array.isArray(raw) ? raw[0] : raw;
  if (!header || !header.startsWith("Bearer ")) return null;
  const token = header.slice("Bearer ".length).trim();
  return token || null;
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

    const req = context.switchToHttp().getRequest<HttpRequestWithAuth>();
    const token = extractBearerToken(req);

    if (!token) {
      if (this.options?.optional) return true;
      const { UnauthorizedException: HostUnauthorized } = resolveHostNestCommon();
      throw new HostUnauthorized("Missing or invalid Authorization Bearer token");
    }

    let user: AngkorGateUser | null;
    try {
      user = await this.angkorGate.verifyToken(token);
    } catch {
      const { BadGatewayException: HostBadGateway } = resolveHostNestCommon();
      throw new HostBadGateway("Unable to reach AngkorGate SSO server");
    }

    if (!user) {
      const { UnauthorizedException: HostUnauthorized } = resolveHostNestCommon();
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
    const requiredRoles = reflector.getAllAndOverride<string[]>(
      ANGKORGATE_ROLES_KEY,
      [context.getHandler(), context.getClass()]
    );
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const req = context.switchToHttp().getRequest<HttpRequestWithAuth>();
    if (!req.authUser) {
      const { UnauthorizedException: HostUnauthorized } = resolveHostNestCommon();
      throw new HostUnauthorized("Unauthorized");
    }
    if (!hasAnyRole(req.authUser, requiredRoles)) {
      const { ForbiddenException: HostForbidden } = resolveHostNestCommon();
      throw new HostForbidden({
        message: "Forbidden: missing required role",
        requiredRoles,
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
    const requiredPermissions = reflector.getAllAndOverride<string[]>(
      ANGKORGATE_PERMISSIONS_KEY,
      [context.getHandler(), context.getClass()]
    );
    if (!requiredPermissions || requiredPermissions.length === 0) return true;

    const req = context.switchToHttp().getRequest<HttpRequestWithAuth>();
    if (!req.authUser) {
      const { UnauthorizedException: HostUnauthorized } = resolveHostNestCommon();
      throw new HostUnauthorized("Unauthorized");
    }
    if (!hasAnyPermission(req.authUser, requiredPermissions)) {
      const { ForbiddenException: HostForbidden } = resolveHostNestCommon();
      throw new HostForbidden({
        message: "Forbidden: missing required permission",
        requiredPermissions,
      });
    }
    return true;
  }
}
