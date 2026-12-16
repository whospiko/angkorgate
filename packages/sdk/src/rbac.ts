import type { AngkorGateUser, AppRbacMode } from "./types";

export function normalizeStringArray(val: unknown): string[] {
  if (!Array.isArray(val)) return [];
  return val.filter((v): v is string => typeof v === "string");
}

export function resolveRbacMode(
  user: Pick<AngkorGateUser, "rbacMode" | "claims"> | null | undefined,
  fallback: AppRbacMode = "APP_LOCAL"
): AppRbacMode {
  const claim =
    user?.rbacMode ??
    user?.claims?.rbac_mode ??
    user?.claims?.["https://angkorgate.com/rbac_mode"];
  if (claim === "CENTRALIZED" || claim === "APP_LOCAL") {
    return claim;
  }
  return fallback;
}

export function hasRole(
  user: Pick<AngkorGateUser, "roles"> | null | undefined,
  role: string
): boolean {
  if (!user) return false;
  const target = role.toUpperCase();
  return user.roles.some((r) => r.toUpperCase() === target);
}

export function hasAnyRole(
  user: Pick<AngkorGateUser, "roles"> | null | undefined,
  roles: string[]
): boolean {
  return roles.some((role) => hasRole(user, role));
}

export function hasAllRoles(
  user: Pick<AngkorGateUser, "roles"> | null | undefined,
  roles: string[]
): boolean {
  if (!user) return false;
  return roles.every((role) => hasRole(user, role));
}

export function hasPermission(
  user: Pick<AngkorGateUser, "permissions"> | null | undefined,
  permission: string
): boolean {
  if (!user) return false;
  return user.permissions.some(
    (p) =>
      p === permission ||
      p === "*" ||
      (p.endsWith(":*") && permission.startsWith(p.slice(0, -1)))
  );
}

export function hasAnyPermission(
  user: Pick<AngkorGateUser, "permissions"> | null | undefined,
  permissions: string[]
): boolean {
  return permissions.some((perm) => hasPermission(user, perm));
}

export function hasAllPermissions(
  user: Pick<AngkorGateUser, "permissions"> | null | undefined,
  permissions: string[]
): boolean {
  if (!user) return false;
  return permissions.every((perm) => hasPermission(user, perm));
}
