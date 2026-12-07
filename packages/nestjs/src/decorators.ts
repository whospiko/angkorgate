import {
  applyDecorators,
  createParamDecorator,
  SetMetadata,
  UseGuards,
  type ExecutionContext,
} from "@nestjs/common";
import type { AngkorGateUser } from "@angkorgate/sdk";
import {
  ANGKORGATE_ALL_PERMISSIONS_KEY,
  ANGKORGATE_ALL_ROLES_KEY,
  ANGKORGATE_OPTIONAL_KEY,
  ANGKORGATE_PERMISSIONS_KEY,
  ANGKORGATE_PUBLIC_KEY,
  ANGKORGATE_ROLES_KEY,
  ANGKORGATE_WEBHOOK_KEY,
  type AngkorGateWebhookMetadata,
} from "./constants";
import { AngkorGateWebhookGuard } from "./guards";

/**
 * Marks a route or controller as public (bypasses AngkorGateAuthGuard).
 */
export const Public = () => SetMetadata(ANGKORGATE_PUBLIC_KEY, true);

/**
 * Marks a route or controller as accepting optional authentication
 * (unauthenticated requests proceed with `req.authUser = undefined`).
 */
export const OptionalAuth = (optional = true) =>
  SetMetadata(ANGKORGATE_OPTIONAL_KEY, optional);

/**
 * Requires the authenticated user to hold at least one of the listed roles.
 */
export const Roles = (...roles: string[]) =>
  SetMetadata(ANGKORGATE_ROLES_KEY, roles);

/**
 * Requires the authenticated user to hold ALL of the listed roles.
 */
export const RequireAllRoles = (...roles: string[]) =>
  SetMetadata(ANGKORGATE_ALL_ROLES_KEY, roles);

/**
 * Requires the authenticated user to hold at least one of the listed permissions.
 */
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(ANGKORGATE_PERMISSIONS_KEY, permissions);

/**
 * Requires the authenticated user to hold ALL of the listed permissions.
 */
export const RequireAllPermissions = (...permissions: string[]) =>
  SetMetadata(ANGKORGATE_ALL_PERMISSIONS_KEY, permissions);

/**
 * Parameter decorator that extracts `req.authUser` attached by `AngkorGateAuthGuard`.
 */
export const CurrentAuthUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AngkorGateUser | undefined => {
    const req = ctx.switchToHttp().getRequest<{ authUser?: AngkorGateUser }>();
    return req?.authUser;
  }
);

/**
 * Protects a webhook handler with `AngkorGateWebhookGuard` and optional secret override.
 */
export const AngkorGateWebhook = (
  secretOrOptions?: string | AngkorGateWebhookMetadata
) => {
  const metadata: AngkorGateWebhookMetadata =
    typeof secretOrOptions === "string"
      ? { secret: secretOrOptions }
      : (secretOrOptions ?? {});
  return applyDecorators(
    SetMetadata(ANGKORGATE_WEBHOOK_KEY, metadata),
    UseGuards(AngkorGateWebhookGuard)
  );
};
