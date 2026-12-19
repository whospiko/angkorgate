import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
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

    async resolveScope(actor?: ActorRequestContext | null): Promise<ResolvedActorScope> {
        // M2M / Scoped API Key path (no JWT user attached)
        if (actor && !actor.userId && actor.apiKey) {
            const tenant = actor.apiKey.tenantId
                ? await this.tenantRepo.findOne({ where: { id: actor.apiKey.tenantId } })
                : null;
            return {
                userId: actor.apiKey.userId || '',
                roles: [],
                isPlatformAdmin: !actor.apiKey.tenantId && !actor.apiKey.appCode,
                tenant,
                memberRole: null,
                canManageTenantAll: Boolean(actor.apiKey.tenantId && !actor.apiKey.appCode),
                accessibleAppCodes: actor.apiKey.appCode ? [actor.apiKey.appCode] : null,
                appOwnerFiltered: Boolean(actor.apiKey.appCode),
                apiKeyTenantId: actor.apiKey.tenantId ?? null,
                apiKeyAppCode: actor.apiKey.appCode ?? null,
            };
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
        }

        const visible = await this.getVisibleUserIds(scope);
        if (visible !== null && !visible.has(targetUserId)) {
            throw new ForbiddenException('User is outside your workspace or application scope');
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
}
