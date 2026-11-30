import {
  createParamDecorator,
  SetMetadata,
  type ExecutionContext,
} from "@nestjs/common";
import type { AngkorGateUser } from "@angkorgate/sdk";
import {
  ANGKORGATE_PERMISSIONS_KEY,
  ANGKORGATE_PUBLIC_KEY,
  ANGKORGATE_ROLES_KEY,
} from "./constants";

/**
 * Marks a route or controller as public (bypasses AngkorGateAuthGuard).
 */
export const Public = () => SetMetadata(ANGKORGATE_PUBLIC_KEY, true);

/**
 * Requires the authenticated user to hold at least one of the listed roles.
 */
export const Roles = (...roles: string[]) =>
  SetMetadata(ANGKORGATE_ROLES_KEY, roles);

/**
 * Requires the authenticated user to hold at least one of the listed permissions.
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(ANGKORGATE_PERMISSIONS_KEY, permissions);

/**
 * Parameter decorator that extracts `req.authUser` attached by `AngkorGateAuthGuard`.
 */
export const CurrentAuthUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AngkorGateUser | undefined => {
    const req = ctx.switchToHttp().getRequest<{ authUser?: AngkorGateUser }>();
    return req?.authUser;
  }
);
