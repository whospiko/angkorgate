import { ForbiddenException } from '@nestjs/common';
import type { ObjectLiteral, SelectQueryBuilder } from 'typeorm';
import type { ResolvedActorScope } from '../../tenants/tenant-scope.service';

/**
 * Normalizes an optional application client code for persistence.
 * Empty strings and reserved global tokens (`_global` / `global`) map to `null` (Shared / Global).
 */
export function normalizeHrAppCode(appCode?: string | null): string | null {
    const trimmed = appCode?.trim();
    if (!trimmed || trimmed === '_global' || trimmed === 'global') {
        return null;
    }
    return trimmed;
}

/**
 * Returns true when an incoming filter explicitly requests Shared / Platform Global records (`appCode IS NULL`).
 */
export function isGlobalHrScope(appCode?: string | null): boolean {
    const trimmed = appCode?.trim();
    return trimmed === '_global' || trimmed === 'global';
}

/**
 * Filters small catalog row arrays by optional `appCode` without changing underlying repository queries.
 */
export function filterRowsByAppCode<T extends { appCode?: string | null }>(
    rows: T[],
    appCode?: string,
    options?: { includeGlobal?: boolean },
): T[] {
    const trimmed = appCode?.trim();
    if (!trimmed || trimmed === 'all') {
        return rows;
    }
    if (isGlobalHrScope(trimmed)) {
        return rows.filter((row) => !row.appCode);
    }
    if (options?.includeGlobal) {
        return rows.filter((row) => row.appCode === trimmed || !row.appCode);
    }
    return rows.filter((row) => row.appCode === trimmed);
}

/**
 * Applies uniform app-client scope filtering to a TypeORM query builder.
 * When `includeGlobal` is true for an app-specific filter, both Shared (`IS NULL`) and app-owned rows match.
 */
export function applyHrAppScopeFilter<T extends ObjectLiteral>(
    qb: SelectQueryBuilder<T>,
    alias: string,
    appCode?: string,
    options?: { includeGlobal?: boolean; paramName?: string },
): void {
    const trimmed = appCode?.trim();
    if (!trimmed || trimmed === 'all') {
        return;
    }
    if (isGlobalHrScope(trimmed)) {
        qb.andWhere(`${alias}.appCode IS NULL`);
        return;
    }
    const paramName = options?.paramName ?? 'hrAppCode';
    if (options?.includeGlobal) {
        qb.andWhere(`(${alias}.appCode = :${paramName} OR ${alias}.appCode IS NULL)`, {
            [paramName]: trimmed,
        });
        return;
    }
    qb.andWhere(`${alias}.appCode = :${paramName}`, { [paramName]: trimmed });
}

export function isHrRowAccessibleByScope(
    row: { tenantId?: string | null; appCode?: string | null },
    scope?: ResolvedActorScope | null,
): boolean {
    if (!scope || (scope.isPlatformAdmin && !scope.tenant)) {
        return true;
    }
    if (scope.isPlatformAdmin && scope.tenant) {
        return !row.tenantId || row.tenantId === scope.tenant.id;
    }
    if (scope.canManageTenantAll && scope.tenant) {
        if (row.tenantId === scope.tenant.id) return true;
        if (row.appCode && scope.accessibleAppCodes?.includes(row.appCode)) return true;
        return false;
    }
    if (!row.appCode || !scope.accessibleAppCodes?.includes(row.appCode)) {
        return false;
    }
    return !scope.tenant || !row.tenantId || row.tenantId === scope.tenant.id;
}

export function assertHrRecordAccess(
    row: { tenantId?: string | null; appCode?: string | null },
    scope?: ResolvedActorScope | null,
): void {
    if (!isHrRowAccessibleByScope(row, scope)) {
        throw new ForbiddenException('HR record is outside your workspace or application scope');
    }
}

export function filterRowsByTenantScope<
    T extends { tenantId?: string | null; appCode?: string | null },
>(rows: T[], scope?: ResolvedActorScope | null): T[] {
    if (!scope || (scope.isPlatformAdmin && !scope.tenant)) {
        return rows;
    }
    return rows.filter((row) => isHrRowAccessibleByScope(row, scope));
}

export function applyHrTenantScopeFilter<T extends ObjectLiteral>(
    qb: SelectQueryBuilder<T>,
    alias: string,
    scope?: ResolvedActorScope | null,
    paramPrefix = 'hrScope',
): void {
    if (!scope || (scope.isPlatformAdmin && !scope.tenant)) {
        return;
    }

    const tParam = `${paramPrefix}TenantId`;
    const codesParam = `${paramPrefix}AppCodes`;
    const allowedCodes = scope.accessibleAppCodes ?? [];

    if (scope.isPlatformAdmin && scope.tenant) {
        qb.andWhere(`(${alias}.tenantId = :${tParam} OR ${alias}.tenantId IS NULL)`, {
            [tParam]: scope.tenant.id,
        });
        return;
    }

    if (scope.canManageTenantAll && scope.tenant) {
        if (allowedCodes.length > 0) {
            qb.andWhere(
                `(${alias}.tenantId = :${tParam} OR ${alias}.appCode IN (:...${codesParam}))`,
                {
                    [tParam]: scope.tenant.id,
                    [codesParam]: allowedCodes,
                },
            );
        } else {
            qb.andWhere(`${alias}.tenantId = :${tParam}`, { [tParam]: scope.tenant.id });
        }
        return;
    }

    if (allowedCodes.length === 0) {
        qb.andWhere('1 = 0');
        return;
    }

    if (scope.tenant) {
        qb.andWhere(
            `${alias}.appCode IN (:...${codesParam}) AND (${alias}.tenantId = :${tParam} OR ${alias}.tenantId IS NULL)`,
            {
                [codesParam]: allowedCodes,
                [tParam]: scope.tenant.id,
            },
        );
    } else {
        qb.andWhere(`${alias}.appCode IN (:...${codesParam})`, {
            [codesParam]: allowedCodes,
        });
    }
}
