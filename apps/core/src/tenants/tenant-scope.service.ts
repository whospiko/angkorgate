import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Tenant } from './entities/tenant.entity';
import { TenantMember, type TenantMemberRole } from './entities/tenant-member.entity';
import { TenantsService } from './tenants.service';
import type { ActorRequestContext } from './decorators/actor-scope.decorator';
import { AppSetting } from '../apps/entities/app-setting.entity';
import { User } from '../users/entities/user.entity';
import { UserAppAccess } from '../apps/entities/user-app-access.entity';
import { UserRole } from '../rbac/entities/user-role.entity';

export interface ResolvedActorScope {
    userId: string;
    roles: string[];
    isPlatformAdmin: boolean;
    /** Active workspace tenant; null when Platform Admin requests cross-tenant `all` view. */
    tenant: Tenant | null;
    memberRole: TenantMemberRole | 'PLATFORM_ADMIN' | null;
    /** True when actor is Platform Admin OR OWNER/ADMIN of active tenant. */
    canManageTenantAll: boolean;
    /** All appCodes inside active tenant accessible by actor (`null` = unrestricted). */
    accessibleAppCodes: string[] | null;
    /** Restricted to owned apps when acting as non-owner Developer/Member inside a tenant. */
    appOwnerFiltered: boolean;
    /** API key scope when request authenticated via x-api-key. */
    apiKeyTenantId?: string | null;
    apiKeyAppCode?: string | null;
}

@Injectable()
export class TenantScopeService {
    constructor(
        private readonly tenantsService: TenantsService,
        @InjectRepository(Tenant)
        private readonly tenantRepo: Repository<Tenant>,
        @InjectRepository(TenantMember)
        private readonly memberRepo: Repository<TenantMember>,
        @InjectRepository(AppSetting)
        private readonly appRepo: Repository<AppSetting>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(UserAppAccess)
        private readonly userAppRepo: Repository<UserAppAccess>,
        @InjectRepository(UserRole)
        private readonly userRoleRepo: Repository<UserRole>,
    ) {}

    isPlatformAdminRoles(roles: string[]): boolean {
        return roles.includes('SUPER_ADMIN') || roles.includes('ADMIN');
    }

    private async hasPlatformAdminRole(userId: string): Promise<boolean> {
        if (!userId) return false;
        return this.userRoleRepo
            .createQueryBuilder('ur')
            .innerJoin('ur.role', 'r')
            .where('ur.userId = :uid', { uid: userId })
            .andWhere('r.code IN (:...adminCodes)', { adminCodes: ['SUPER_ADMIN', 'ADMIN'] })
            .getExists();
    }

    private async resolveApiKeyScope(actor: ActorRequestContext): Promise<ResolvedActorScope> {
        const apiKey = actor.apiKey!;
        const keyTenantId = apiKey.tenantId ?? null;
        const keyAppCode = apiKey.appCode?.trim() || null;
        const ownerUserId = apiKey.userId || actor.userId || '';
        const requestedRef = actor.tenantRef?.trim() || null;

        const tenant = keyTenantId
            ? await this.tenantRepo.findOne({ where: { id: keyTenantId } })
            : null;

        if (
            keyTenantId &&
            requestedRef &&
            requestedRef !== 'all' &&
            tenant &&
            tenant.id !== requestedRef &&
            tenant.slug !== requestedRef.toLowerCase()
        ) {
            throw new ForbiddenException('API key is scoped to a different workspace');
        }

        if (keyAppCode) {
            return {
                userId: ownerUserId,
                roles: [],
                isPlatformAdmin: false,
                tenant,
                memberRole: null,
                canManageTenantAll: false,
                accessibleAppCodes: [keyAppCode],
                appOwnerFiltered: true,
                apiKeyTenantId: keyTenantId,
                apiKeyAppCode: keyAppCode,
            };
        }

        if (!ownerUserId) {
            return {
                userId: '',
                roles: [],
                isPlatformAdmin: !keyTenantId && !keyAppCode,
                tenant,
                memberRole: null,
                canManageTenantAll: Boolean(keyTenantId),
                accessibleAppCodes: null,
                appOwnerFiltered: false,
                apiKeyTenantId: keyTenantId,
                apiKeyAppCode: null,
            };
        }

        if (tenant) {
            const [isOwnerPlatformAdmin, membership] = await Promise.all([
                this.hasPlatformAdminRole(ownerUserId),
                this.memberRepo.findOne({
                    where: { tenantId: tenant.id, userId: ownerUserId },
                }),
            ]);
            const memberRole = membership?.role ?? null;
            const canManageTenantAll =
                isOwnerPlatformAdmin || memberRole === 'OWNER' || memberRole === 'ADMIN';
            const accessibleApps = canManageTenantAll
                ? await this.appRepo.find({
                      where: { tenantId: tenant.id },
                      select: { appCode: true },
                  })
                : await this.appRepo.find({
                      where: { tenantId: tenant.id, ownerUserId },
                      select: { appCode: true },
                  });
            return {
                userId: ownerUserId,
                roles: actor.roles,
                isPlatformAdmin: isOwnerPlatformAdmin,
                tenant,
                memberRole: isOwnerPlatformAdmin ? 'PLATFORM_ADMIN' : memberRole,
                canManageTenantAll,
                accessibleAppCodes: accessibleApps.map((a) => a.appCode),
                appOwnerFiltered: !canManageTenantAll,
                apiKeyTenantId: keyTenantId,
                apiKeyAppCode: null,
            };
        }

        const isOwnerPlatformAdmin = await this.hasPlatformAdminRole(ownerUserId);
        if (isOwnerPlatformAdmin) {
            const resolvedTenant =
                requestedRef && requestedRef !== 'all'
                    ? await this.tenantsService.findByRefOrFail(requestedRef)
                    : null;
            const appsInTenant = resolvedTenant
                ? await this.appRepo.find({
                      where: { tenantId: resolvedTenant.id },
                      select: { appCode: true },
                  })
                : null;
            return {
                userId: ownerUserId,
                roles: ['SUPER_ADMIN'],
                isPlatformAdmin: true,
                tenant: resolvedTenant,
                memberRole: 'PLATFORM_ADMIN',
                canManageTenantAll: true,
                accessibleAppCodes: appsInTenant ? appsInTenant.map((a) => a.appCode) : null,
                appOwnerFiltered: false,
                apiKeyTenantId: null,
                apiKeyAppCode: null,
            };
        }

        // Fall back to standard non-admin user tenant/app resolution
        return this.resolveScope({
            userId: ownerUserId,
            roles: actor.roles,
            tenantRef: actor.tenantRef,
        });
    }

    async resolveScope(actor?: ActorRequestContext | null): Promise<ResolvedActorScope> {
        // M2M / Scoped API Key path
        if (actor?.apiKey) {
            return this.resolveApiKeyScope(actor);
        }

        // Unscoped unit test / internal service fallback
        if (!actor || !actor.userId) {
            return {
                userId: '',
                roles: ['SUPER_ADMIN'],
                isPlatformAdmin: true,
                tenant: null,
                memberRole: 'PLATFORM_ADMIN',
                canManageTenantAll: true,
                accessibleAppCodes: null,
                appOwnerFiltered: false,
            };
        }

        const isPlatformAdmin = this.isPlatformAdminRoles(actor.roles);
        const requestedRef = actor.tenantRef?.trim() || null;

        if (isPlatformAdmin) {
            if (!requestedRef || requestedRef === 'all') {
                return {
                    userId: actor.userId,
                    roles: actor.roles,
                    isPlatformAdmin: true,
                    tenant: null,
                    memberRole: 'PLATFORM_ADMIN',
                    canManageTenantAll: true,
                    accessibleAppCodes: null,
                    appOwnerFiltered: false,
                };
            }
            const target = await this.tenantsService.findByRefOrFail(requestedRef);
            const appsInTenant = await this.appRepo.find({
                where: { tenantId: target.id },
                select: { appCode: true },
            });
            return {
                userId: actor.userId,
                roles: actor.roles,
                isPlatformAdmin: true,
                tenant: target,
                memberRole: 'PLATFORM_ADMIN',
                canManageTenantAll: true,
                accessibleAppCodes: appsInTenant.map((a) => a.appCode),
                appOwnerFiltered: false,
            };
        }

        // Non-Platform-Admin (Friend / Developer / Tenant Owner / Tenant Admin)
        const myTenants = await this.tenantsService.listForActor(actor.userId, actor.roles);
        let activeTenant: Tenant | null = null;
        let memberRole: TenantMemberRole | 'PLATFORM_ADMIN' | null = null;

        if (requestedRef && requestedRef !== 'all') {
            const matched = myTenants.find(
                (t) => t.id === requestedRef || t.slug === requestedRef.toLowerCase(),
            );
            if (!matched) {
                throw new ForbiddenException('You do not have access to this workspace');
            }
            activeTenant = matched;
            memberRole = matched.memberRole;
        } else if (myTenants.length > 0) {
            const first = myTenants.find((t) => !t.isDefault) ?? myTenants[0];
            activeTenant = first;
            memberRole = first.memberRole;
        }

        const canManageTenantAll = memberRole === 'OWNER' || memberRole === 'ADMIN';
        let accessibleApps: AppSetting[] = [];
        if (activeTenant) {
            accessibleApps = canManageTenantAll
                ? await this.appRepo.find({
                      where: { tenantId: activeTenant.id },
                      select: { appCode: true },
                  })
                : await this.appRepo.find({
                      where: { tenantId: activeTenant.id, ownerUserId: actor.userId },
                      select: { appCode: true },
                  });
        } else {
            accessibleApps = await this.appRepo.find({
                where: { ownerUserId: actor.userId },
                select: { appCode: true },
            });
        }

        return {
            userId: actor.userId,
            roles: actor.roles,
            isPlatformAdmin: false,
            tenant: activeTenant,
            memberRole,
            canManageTenantAll,
            accessibleAppCodes: accessibleApps.map((a) => a.appCode),
            appOwnerFiltered: !canManageTenantAll,
        };
    }

    /** Resolves tenantId to stamp when creating a new resource (ensures default tenant exists when needed). */
    async resolveWritableTenantId(scope: ResolvedActorScope): Promise<string> {
        if (scope.tenant) {
            return scope.tenant.id;
        }
        if (scope.isPlatformAdmin) {
            const def = await this.tenantsService.ensureDefaultTenant(scope.userId || null);
            return def.id;
        }
        // Auto-create or resolve user's personal workspace if they have none yet? Better: attach to Default with ownerUserId isolation if allowed, OR require workspace!
        // Attaching to Default with `ownerUserId = actor.id` cleanly supports Option 1 immediately even before a friend creates a named Workspace!
        const def = await this.tenantsService.ensureDefaultTenant();
        return def.id;
    }

    assertAppAccess(scope: ResolvedActorScope, app: Pick<AppSetting, 'appCode' | 'tenantId' | 'ownerUserId'>): void {
        if (scope.isPlatformAdmin) {
            if (scope.tenant && app.tenantId && app.tenantId !== scope.tenant.id) {
                throw new ForbiddenException('Application does not belong to the active workspace');
            }
            return;
        }
        if (app.appCode === 'angkorgate-console') {
            throw new ForbiddenException('Platform admin console client cannot be modified');
        }
        if (scope.tenant && app.tenantId !== scope.tenant.id && app.ownerUserId !== scope.userId) {
            throw new ForbiddenException('You do not have access to this application');
        }
        if (!scope.canManageTenantAll && app.ownerUserId !== scope.userId) {
            throw new ForbiddenException('You can only manage applications you own');
        }
        if (!scope.tenant && app.ownerUserId !== scope.userId) {
            throw new ForbiddenException('You can only manage applications you own');
        }
    }

    assertAppCodeWritable(scope: ResolvedActorScope, appCode?: string | null): void {
        if (scope.isPlatformAdmin) return;
        const trimmed = appCode?.trim();
        if (!trimmed || trimmed === '_global' || trimmed === 'global') {
            if (scope.canManageTenantAll && scope.tenant) {
                return; // Tenant Owner / Admin can manage tenant-wide items inside their tenant
            }
            throw new ForbiddenException(
                'Please select one of your own applications (or manage inside an owned workspace)',
            );
        }
        if (!scope.accessibleAppCodes?.includes(trimmed)) {
            throw new ForbiddenException(`You do not own or administer application "${trimmed}"`);
        }
    }

    /** Resolves optional tenantId to assign when creating/inviting a user (only stamps when inside an explicit workspace). */
    resolveUserProvisioningTenantId(scope: ResolvedActorScope): string | null {
        return scope.tenant?.id ?? null;
    }

    /** Computes visible user IDs for scoped actors (`null` = unrestricted Platform Admin global view). */
    async getVisibleUserIds(scope: ResolvedActorScope): Promise<Set<string> | null> {
        if (scope.isPlatformAdmin && !scope.tenant) {
            return null;
        }

        const visible = new Set<string>();
        if (scope.userId) visible.add(scope.userId);

        // Only Workspace OWNER / ADMIN (or Platform Admin scoped to a workspace)
        // can enumerate all workspace members & primary-tenant users.
        // Non-owner DEVELOPER / MEMBER users only see themselves, users they created,
        // and users assigned to apps they own.
        if (scope.tenant && scope.canManageTenantAll) {
            const [members, tenantUsers] = await Promise.all([
                this.memberRepo.find({
                    where: { tenantId: scope.tenant.id },
                    select: { userId: true },
                }),
                this.userRepo.find({
                    where: { primaryTenantId: scope.tenant.id },
                    select: { id: true },
                }),
            ]);
            for (const m of members) visible.add(m.userId);
            for (const u of tenantUsers) visible.add(u.id);
        }

        if (scope.userId) {
            const createdUsers = await this.userRepo.find({
                where: { createdByUserId: scope.userId },
                select: { id: true },
            });
            for (const u of createdUsers) visible.add(u.id);
        }

        if (scope.accessibleAppCodes && scope.accessibleAppCodes.length > 0) {
            const apps = await this.appRepo.find({
                where: { appCode: In(scope.accessibleAppCodes) },
                select: { id: true },
            });
            const appIds = apps.map((a) => a.id);
            if (appIds.length > 0) {
                const accessRows = await this.userAppRepo.find({
                    where: { appId: In(appIds) },
                    select: { userId: true },
                });
                for (const row of accessRows) visible.add(row.userId);
            }
        }

        // Hide Platform Admins (`SUPER_ADMIN` / `ADMIN`) from non-platform-admins
        if (!scope.isPlatformAdmin && visible.size > 0) {
            const adminRoles = await this.userRoleRepo
                .createQueryBuilder('ur')
                .innerJoin('ur.role', 'r')
                .where('ur.userId IN (:...ids)', { ids: Array.from(visible) })
                .andWhere('r.code IN (:...adminCodes)', { adminCodes: ['SUPER_ADMIN', 'ADMIN'] })
                .select(['ur.userId'])
                .getMany();
            for (const ar of adminRoles) {
                if (ar.userId !== scope.userId) {
                    visible.delete(ar.userId);
                }
            }
        }

        return visible;
    }

    async assertUserManageAccess(scope: ResolvedActorScope, targetUserId: string): Promise<void> {
        if (scope.isPlatformAdmin && !scope.tenant) return;
        const target = await this.userRepo.findOne({
            where: { id: targetUserId },
            select: { id: true, primaryTenantId: true, createdByUserId: true },
        });
        if (!target) {
            throw new NotFoundException(`User ${targetUserId} not found`);
        }

        if (!scope.isPlatformAdmin) {
            const targetAdmin = await this.userRoleRepo
                .createQueryBuilder('ur')
                .innerJoin('ur.role', 'r')
                .where('ur.userId = :uid', { uid: targetUserId })
                .andWhere('r.code IN (:...adminCodes)', { adminCodes: ['SUPER_ADMIN', 'ADMIN'] })
                .getExists();
            if (targetAdmin && targetUserId !== scope.userId) {
                throw new ForbiddenException('Cannot modify platform administrator accounts');
            }
            if (targetUserId !== scope.userId) {
                if (
                    target.primaryTenantId &&
                    (!scope.tenant || target.primaryTenantId !== scope.tenant.id)
                ) {
                    throw new ForbiddenException(
                        'Cannot manage a user whose primary workspace belongs to another tenant',
                    );
                }
                if (
                    !target.primaryTenantId &&
                    target.createdByUserId !== scope.userId
                ) {
                    throw new ForbiddenException(
                        'Cannot manage a global account not provisioned by you',
                    );
                }
            }
        }

        const visible = await this.getVisibleUserIds(scope);
        if (visible !== null && !visible.has(targetUserId)) {
            throw new ForbiddenException('User is outside your workspace or application scope');
        }
    }

    /**
     * Batched variant of assertUserManageAccess() to avoid O(N × TenantSize) queries
     * when assigning multiple users (e.g. AppsService.setAppUsers).
     */
    async assertUsersManageAccess(scope: ResolvedActorScope, targetUserIds: string[]): Promise<void> {
        if (scope.isPlatformAdmin && !scope.tenant) return;
        const uniqueIds = Array.from(new Set(targetUserIds.filter(Boolean)));
        if (uniqueIds.length === 0) return;

        // Chunk queries to stay comfortably below PostgreSQL's 65,535 bind parameter limit
        const CHUNK_SIZE = 5_000;
        const targets: Array<Pick<User, 'id' | 'primaryTenantId' | 'createdByUserId'>> = [];
        for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
            const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
            const rows = await this.userRepo.find({
                where: { id: In(chunk) },
                select: { id: true, primaryTenantId: true, createdByUserId: true },
            });
            targets.push(...rows);
        }
        const targetMap = new Map(targets.map((t) => [t.id, t]));
        for (const uid of uniqueIds) {
            if (!targetMap.has(uid)) {
                throw new NotFoundException(`User ${uid} not found`);
            }
        }

        if (!scope.isPlatformAdmin) {
            const adminUserIds = new Set<string>();
            for (let i = 0; i < uniqueIds.length; i += CHUNK_SIZE) {
                const chunk = uniqueIds.slice(i, i + CHUNK_SIZE);
                const adminRows = await this.userRoleRepo
                    .createQueryBuilder('ur')
                    .innerJoin('ur.role', 'r')
                    .where('ur.userId IN (:...uids)', { uids: chunk })
                    .andWhere('r.code IN (:...adminCodes)', { adminCodes: ['SUPER_ADMIN', 'ADMIN'] })
                    .select(['ur.userId'])
                    .getMany();
                for (const r of adminRows) adminUserIds.add(r.userId);
            }

            for (const uid of uniqueIds) {
                if (uid === scope.userId) continue;
                if (adminUserIds.has(uid)) {
                    throw new ForbiddenException('Cannot modify platform administrator accounts');
                }
                const target = targetMap.get(uid)!;
                if (
                    target.primaryTenantId &&
                    (!scope.tenant || target.primaryTenantId !== scope.tenant.id)
                ) {
                    throw new ForbiddenException(
                        'Cannot manage a user whose primary workspace belongs to another tenant',
                    );
                }
                if (!target.primaryTenantId && target.createdByUserId !== scope.userId) {
                    throw new ForbiddenException(
                        'Cannot manage a global account not provisioned by you',
                    );
                }
            }
        }

        const visible = await this.getVisibleUserIds(scope);
        if (visible !== null) {
            for (const uid of uniqueIds) {
                if (!visible.has(uid)) {
                    throw new ForbiddenException('User is outside your workspace or application scope');
                }
            }
        }
    }

    assertRoleAssignableByActor(scope: ResolvedActorScope, roleCodes: string[]): void {
        if (scope.isPlatformAdmin) return;
        const blocked = roleCodes.filter(
            (c) => c.toUpperCase() === 'SUPER_ADMIN' || c.toUpperCase() === 'ADMIN',
        );
        if (blocked.length > 0) {
            throw new ForbiddenException(
                `Insufficient privileges to assign platform role(s): ${blocked.join(', ')}`,
            );
        }
    }

    /**
     * Resolves and validates that the actor has admin/owner permissions to transfer
     * a resource into the specified active target workspace (by UUID or slug).
     */
    async assertTargetTenantWritable(
        scope: ResolvedActorScope | null,
        targetTenantRef: string,
    ): Promise<Tenant> {
        const target = await this.tenantsService.findByRefOrFail(targetTenantRef);
        if (!target.isActive) {
            throw new BadRequestException(`Target workspace "${target.slug}" is inactive`);
        }
        if (!scope || scope.isPlatformAdmin) {
            return target;
        }
        await this.tenantsService.assertTenantAdmin(target, scope.userId, scope.roles, false);
        return target;
    }

    /** Checks whether an appCode exists inside the specified target workspace. */
    async assertAppBelongsToTenant(appCode: string, tenantId: string): Promise<void> {
        const app = await this.appRepo.findOne({
            where: { appCode },
            select: { id: true, appCode: true, tenantId: true },
        });
        if (!app) {
            throw new NotFoundException(`App ${appCode} not found`);
        }
        if (app.tenantId && app.tenantId !== tenantId) {
            throw new BadRequestException(
                `Application "${appCode}" does not belong to the target workspace`,
            );
        }
    }
}
