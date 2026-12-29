import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import { Role } from '../entities/role.entity';
import { Permission } from '../entities/permission.entity';
import { RolePermission } from '../entities/role-permission.entity';
import { UserRole } from '../entities/user-role.entity';
import {
    UserPermissionOverride,
    OverrideEffect,
} from '../entities/user-permission-override.entity';
import { CreateRoleDto } from '../dto/create-role.dto';
import { UpdateRoleDto } from '../dto/update-role.dto';
import { CreatePermissionDto } from '../dto/create-permission.dto';
import { ImportRbacBundleDto } from '../dto/rbac-bundle.dto';
import { TransferRbacWorkspaceDto } from '../dto/transfer-rbac-workspace.dto';
import { CacheService } from '../../cache/cache.service';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService, type ResolvedActorScope } from '../../tenants/tenant-scope.service';

const PLATFORM_RESERVED_ROLE_CODES = new Set(['SUPER_ADMIN', 'ADMIN', 'DEVELOPER']);
const PLATFORM_SENSITIVE_PERMISSIONS = new Set([
    'role:write',
    'permission:write',
    'oauth:write',
]);
export const PLATFORM_CONSOLE_APP_CODE = 'angkorgate-console';

function normalizeScopedAppCode(appCode?: string | null): string | undefined {
    const trimmed = appCode?.trim();
    if (!trimmed || trimmed === PLATFORM_CONSOLE_APP_CODE) {
        return undefined;
    }
    return trimmed;
}

@Injectable()
export class RbacService {
    constructor(
        @InjectRepository(Role)
        private readonly roleRepo: Repository<Role>,
        @InjectRepository(Permission)
        private readonly permRepo: Repository<Permission>,
        @InjectRepository(RolePermission)
        private readonly rolePermRepo: Repository<RolePermission>,
        @InjectRepository(UserRole)
        private readonly userRoleRepo: Repository<UserRole>,
        @InjectRepository(UserPermissionOverride)
        private readonly overrideRepo: Repository<UserPermissionOverride>,
        @Optional()
        private readonly cache?: CacheService,
        @Optional()
        private readonly tenantScope?: TenantScopeService,
    ) { }

    private async resolveActorScope(actor?: ActorRequestContext): Promise<ResolvedActorScope | null> {
        if (!actor || !this.tenantScope) return null;
        return this.tenantScope.resolveScope(actor);
    }

    private isRoleReadableByScope(scope: ResolvedActorScope, role: Role): boolean {
        if (scope.isPlatformAdmin) {
            if (!scope.tenant) return true;
            return !role.tenantId || role.tenantId === scope.tenant.id;
        }
        if (PLATFORM_RESERVED_ROLE_CODES.has(role.code.toUpperCase())) {
            return false;
        }
        if (scope.tenant && role.tenantId && role.tenantId !== scope.tenant.id) {
            return false;
        }
        if (scope.tenant && role.tenantId === scope.tenant.id && scope.canManageTenantAll) {
            return true;
        }
        if (role.appCode) {
            return Boolean(scope.accessibleAppCodes?.includes(role.appCode));
        }
        if (scope.tenant && role.tenantId === scope.tenant.id) {
            return true;
        }
        return !role.tenantId;
    }

    private assertRoleWritable(scope: ResolvedActorScope, role: Role): void {
        if (scope.isPlatformAdmin) {
            if (scope.tenant && role.tenantId && role.tenantId !== scope.tenant.id) {
                throw new ForbiddenException('Role belongs to another workspace');
            }
            return;
        }
        if (role.isSystem || PLATFORM_RESERVED_ROLE_CODES.has(role.code.toUpperCase())) {
            throw new ForbiddenException('System roles cannot be modified');
        }
        if (scope.tenant && role.tenantId && role.tenantId !== scope.tenant.id) {
            throw new ForbiddenException('Role belongs to another workspace');
        }
        if (scope.canManageTenantAll && scope.tenant && role.tenantId === scope.tenant.id) {
            return;
        }
        if (role.appCode) {
            if (!scope.accessibleAppCodes?.includes(role.appCode)) {
                throw new ForbiddenException(`You do not have access to role "${role.code}"`);
            }
            return;
        }
        if (!scope.canManageTenantAll || !scope.tenant || role.tenantId !== scope.tenant.id) {
            throw new ForbiddenException(`You do not have permission to modify role "${role.code}"`);
        }
    }

    private isPermissionReadableByScope(scope: ResolvedActorScope, perm: Permission): boolean {
        if (scope.isPlatformAdmin) {
            if (!scope.tenant) return true;
            return !perm.tenantId || perm.tenantId === scope.tenant.id;
        }
        if (scope.tenant && perm.tenantId && perm.tenantId !== scope.tenant.id) {
            return false;
        }
        if (scope.tenant && perm.tenantId === scope.tenant.id && scope.canManageTenantAll) {
            return true;
        }
        if (perm.appCode) {
            return Boolean(scope.accessibleAppCodes?.includes(perm.appCode));
        }
        if (scope.tenant && perm.tenantId === scope.tenant.id) {
            return true;
        }
        return !perm.tenantId && !perm.code.startsWith('tenant:') && !perm.code.startsWith('system:');
    }

    private isPlatformOnlyPermissionCode(code: string): boolean {
        const normalized = code.trim().toLowerCase();
        return (
            normalized.startsWith('tenant:') ||
            normalized.startsWith('system:') ||
            PLATFORM_SENSITIVE_PERMISSIONS.has(normalized)
        );
    }

    private async assertPermissionsGrantableByActor(
        scope: ResolvedActorScope,
        permissionCodes: string[],
        actor?: ActorRequestContext,
    ): Promise<void> {
        if (permissionCodes.length === 0) return;

        if (actor?.apiKey) {
            const keyPerms = new Set(actor.apiKey.permissions ?? []);
            const keyMissing = permissionCodes.filter((code) => !keyPerms.has(code));
            if (keyMissing.length > 0) {
                throw new ForbiddenException(
                    `API Key cannot grant permission(s) it does not hold: ${keyMissing.join(', ')}`,
                );
            }
        }

        if (scope.isPlatformAdmin) return;

        const platformOnly = permissionCodes.filter((code) =>
            this.isPlatformOnlyPermissionCode(code),
        );
        if (platformOnly.length > 0) {
            throw new ForbiddenException(
                `Cannot grant platform-privileged permission(s): ${platformOnly.join(', ')}`,
            );
        }

        const actorPerms = new Set(
            scope.userId ? await this.getUserPermissions(scope.userId) : [],
        );
        const unheld = permissionCodes.filter((code) => !actorPerms.has(code));
        if (unheld.length > 0) {
            throw new ForbiddenException(
                `Cannot grant permission(s) you do not hold: ${unheld.join(', ')}`,
            );
        }
    }

    private assertPermissionWritable(scope: ResolvedActorScope, perm: Permission): void {
        if (scope.isPlatformAdmin) {
            if (scope.tenant && perm.tenantId && perm.tenantId !== scope.tenant.id) {
                throw new ForbiddenException('Permission belongs to another workspace');
            }
            return;
        }
        if (scope.tenant && perm.tenantId && perm.tenantId !== scope.tenant.id) {
            throw new ForbiddenException('Permission belongs to another workspace');
        }
        if (scope.canManageTenantAll && scope.tenant && perm.tenantId === scope.tenant.id) {
            return;
        }
        if (perm.appCode) {
            if (!scope.accessibleAppCodes?.includes(perm.appCode)) {
                throw new ForbiddenException(`You do not have access to permission "${perm.code}"`);
            }
            return;
        }
        if (!scope.canManageTenantAll || !scope.tenant || perm.tenantId !== scope.tenant.id) {
            throw new ForbiddenException(`Global platform permission "${perm.code}" cannot be modified`);
        }
    }

    /** Public resolution API (effective permissions and roles) */
    async getUserPermissions(userId: string, appCode?: string): Promise<string[]> {
        const scopedAppCode = normalizeScopedAppCode(appCode);
        const fetcher = async () => {
            const rolePermsQb = this.rolePermRepo
                .createQueryBuilder('rp')
                .innerJoin('rp.permission', 'p')
                .innerJoin('rp.role', 'r')
                .innerJoin('user_roles', 'ur', 'ur.role_id = r.id')
                .where('ur.user_id = :userId', { userId })
                .select('p.code', 'code');

            if (scopedAppCode) {
                rolePermsQb.andWhere('(r.app_code IS NULL OR r.app_code = :appCode)', {
                    appCode: scopedAppCode,
                });
            }

            const rolePerms = await rolePermsQb.getRawMany<{ code: string }>();

            const overridesQb = this.overrideRepo
                .createQueryBuilder('o')
                .innerJoin('o.permission', 'p')
                .where('o.user_id = :userId', { userId })
                .select(['p.code AS code', 'o.effect AS effect']);

            if (scopedAppCode) {
                overridesQb.andWhere('(p.app_code IS NULL OR p.app_code = :appCode)', {
                    appCode: scopedAppCode,
                });
            }

            const overrides = await overridesQb.getRawMany<{
                code: string;
                effect: OverrideEffect;
            }>();

            const set = new Set(rolePerms.map((r) => r.code));
            for (const ov of overrides) {
                if (ov.effect === 'GRANT') set.add(ov.code);
            }
            for (const ov of overrides) {
                if (ov.effect === 'REVOKE') set.delete(ov.code);
            }
            return Array.from(set);
        };

        const cacheKey = scopedAppCode
            ? `rbac:perms:${userId}:app:${scopedAppCode}`
            : `rbac:perms:${userId}`;

        if (this.cache) {
            return this.cache.wrap(cacheKey, fetcher, 300);
        }
        return fetcher();
    }

    async getUserRoleCodes(userId: string, appCode?: string): Promise<string[]> {
        const scopedAppCode = normalizeScopedAppCode(appCode);
        const fetcher = async () => {
            const qb = this.userRoleRepo
                .createQueryBuilder('ur')
                .innerJoin('ur.role', 'r')
                .where('ur.user_id = :userId', { userId })
                .select('r.code', 'code');

            if (scopedAppCode) {
                qb.andWhere('(r.app_code IS NULL OR r.app_code = :appCode)', {
                    appCode: scopedAppCode,
                });
            }

            const rows = await qb.getRawMany<{ code: string }>();
            return rows.map((r) => r.code);
        };

        const cacheKey = scopedAppCode
            ? `rbac:roles:${userId}:app:${scopedAppCode}`
            : `rbac:roles:${userId}`;

        if (this.cache) {
            return this.cache.wrap(cacheKey, fetcher, 300);
        }
        return fetcher();
    }

    /** Returns only roles strictly scoped to `appCode` (excludes global roles). */
    async getUserAppRoleCodes(userId: string, appCode: string): Promise<string[]> {
        const scopedAppCode = normalizeScopedAppCode(appCode);
        if (!scopedAppCode) {
            return [];
        }
        const fetcher = async () => {
            const rows = await this.userRoleRepo
                .createQueryBuilder('ur')
                .innerJoin('ur.role', 'r')
                .where('ur.user_id = :userId', { userId })
                .andWhere('r.app_code = :appCode', { appCode: scopedAppCode })
                .select('r.code', 'code')
                .getRawMany<{ code: string }>();
            return rows.map((r) => r.code);
        };

        const cacheKey = `rbac:roles:${userId}:app-only:${scopedAppCode}`;
        if (this.cache) {
            return this.cache.wrap(cacheKey, fetcher, 300);
        }
        return fetcher();
    }

    async hasPermission(userId: string, permissionCode: string, appCode?: string): Promise<boolean> {
        const perms = await this.getUserPermissions(userId, appCode);
        return perms.includes(permissionCode);
    }

    async hasRole(userId: string, roleCode: string, appCode?: string): Promise<boolean> {
        const roles = await this.getUserRoleCodes(userId, appCode);
        return roles.includes(roleCode);
    }

    /** Role administration */
    async createRole(dto: CreateRoleDto, actor?: ActorRequestContext): Promise<Role> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            this.tenantScope.assertAppCodeWritable(scope, dto.appCode);
            if (!scope.isPlatformAdmin) {
                this.tenantScope.assertRoleAssignableByActor(scope, [dto.code]);
            }
        }
        const exists = await this.roleRepo.findOne({ where: { code: dto.code } });
        if (exists) throw new ConflictException(`Role ${dto.code} already exists`);

        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;

        const role = this.roleRepo.create({
            code: dto.code,
            appCode: dto.appCode?.trim() || null,
            tenantId,
            name: dto.name,
            description: dto.description ?? null,
            isSystem: scope && !scope.isPlatformAdmin ? false : (dto.isSystem ?? false),
        });
        const saved = await this.roleRepo.save(role);

        if (dto.permissionCodes?.length) {
            await this.setRolePermissions(saved.id, dto.permissionCodes, actor);
        }
        return this.findRoleByIdOrFail(saved.id, actor);
    }

    async findAllRoles(appCode?: string, actor?: ActorRequestContext): Promise<Role[]> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope && appCode && appCode.trim() && appCode !== '_global' && appCode !== 'global') {
            this.tenantScope.assertAppCodeWritable(scope, appCode);
        }

        let rows: Role[];
        if (appCode === '_global' || appCode === 'global') {
            rows = await this.roleRepo.find({
                where: { appCode: IsNull() },
                relations: { rolePermissions: { permission: true } },
                order: { code: 'ASC' },
            });
        } else if (appCode && appCode.trim()) {
            rows = await this.roleRepo.find({
                where: { appCode: appCode.trim() },
                relations: { rolePermissions: { permission: true } },
                order: { code: 'ASC' },
            });
        } else {
            rows = await this.roleRepo.find({
                relations: { rolePermissions: { permission: true } },
                order: { code: 'ASC' },
            });
        }

        if (!scope) return rows;
        return rows.filter((r) => this.isRoleReadableByScope(scope, r));
    }

    async findRoleByIdOrFail(id: string, actor?: ActorRequestContext): Promise<Role> {
        const role = await this.roleRepo.findOne({
            where: { id },
            relations: { rolePermissions: { permission: true } },
        });
        if (!role) throw new NotFoundException(`Role ${id} not found`);
        const scope = await this.resolveActorScope(actor);
        if (scope && !this.isRoleReadableByScope(scope, role)) {
            throw new ForbiddenException('You do not have access to this role');
        }
        return role;
    }

    async findRoleByCodeOrFail(code: string): Promise<Role> {
        const role = await this.roleRepo.findOne({ where: { code } });
        if (!role) throw new NotFoundException(`Role ${code} not found`);
        return role;
    }

    async updateRole(id: string, dto: UpdateRoleDto, actor?: ActorRequestContext): Promise<Role> {
        const scope = await this.resolveActorScope(actor);
        const role = await this.findRoleByIdOrFail(id);
        if (scope) {
            this.assertRoleWritable(scope, role);
            if (dto.appCode !== undefined && this.tenantScope) {
                this.tenantScope.assertAppCodeWritable(scope, dto.appCode);
            }
        }
        Object.assign(role, {
            ...dto,
            ...(dto.appCode !== undefined ? { appCode: dto.appCode?.trim() || null } : {}),
        });
        await this.roleRepo.save(role);
        await this.cache?.delByPattern('rbac:*');
        return this.findRoleByIdOrFail(id, actor);
    }

    async deleteRole(id: string, actor?: ActorRequestContext): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        const role = await this.findRoleByIdOrFail(id);
        if (scope) {
            this.assertRoleWritable(scope, role);
        }
        if (role.isSystem) {
            throw new BadRequestException('Cannot delete a system role');
        }
        await this.roleRepo.delete(id);
        await this.cache?.delByPattern('rbac:*');
    }

    /**
     * Transfers ONLY a custom role (`tenantId` and optional `appCode`) to another workspace.
     */
    async transferRoleWorkspace(
        id: string,
        dto: TransferRbacWorkspaceDto,
        actor?: ActorRequestContext,
    ): Promise<{
        role: Role;
        previousTenantId: string | null;
        targetTenantId: string;
        targetTenantSlug: string;
    }> {
        const scope = await this.resolveActorScope(actor);
        const role = await this.findRoleByIdOrFail(id);
        if (role.isSystem || PLATFORM_RESERVED_ROLE_CODES.has(role.code.toUpperCase())) {
            throw new ForbiddenException('System roles cannot be transferred between workspaces');
        }
        if (scope) {
            this.assertRoleWritable(scope, role);
        }
        if (!this.tenantScope) {
            throw new BadRequestException('Workspace service unavailable');
        }

        const targetTenant = await this.tenantScope.assertTargetTenantWritable(
            scope,
            dto.targetTenantId,
        );
        let nextAppCode = role.appCode ?? null;
        if (dto.appCode !== undefined) {
            const trimmed = dto.appCode?.trim() || null;
            nextAppCode = trimmed === '_global' || trimmed === 'global' ? null : trimmed;
            if (nextAppCode) {
                await this.tenantScope.assertAppBelongsToTenant(nextAppCode, targetTenant.id);
            }
        }

        const previousTenantId = role.tenantId ?? null;
        role.tenantId = targetTenant.id;
        role.appCode = nextAppCode;
        await this.roleRepo.save(role);
        await this.cache?.delByPattern('rbac:*');

        const updated = await this.roleRepo.findOne({
            where: { id },
            relations: { rolePermissions: { permission: true } },
        });
        return {
            role: updated ?? role,
            previousTenantId,
            targetTenantId: targetTenant.id,
            targetTenantSlug: targetTenant.slug,
        };
    }

    async setRolePermissions(
        roleId: string,
        permissionCodes: string[],
        actor?: ActorRequestContext,
    ): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        if (scope) {
            const role = await this.findRoleByIdOrFail(roleId);
            this.assertRoleWritable(scope, role);
        }
        const uniqueCodes = Array.from(new Set(permissionCodes));
        const perms = uniqueCodes.length
            ? await this.permRepo.find({ where: { code: In(uniqueCodes) } })
            : [];
        if (perms.length !== uniqueCodes.length) {
            const found = perms.map((p) => p.code);
            const missing = uniqueCodes.filter((c) => !found.includes(c));
            throw new BadRequestException(`Unknown permissions: ${missing.join(', ')}`);
        }
        if (scope && !scope.isPlatformAdmin) {
            const disallowed = perms.filter((p) => !this.isPermissionReadableByScope(scope, p));
            if (disallowed.length > 0) {
                throw new ForbiddenException(
                    `Permissions outside your workspace scope: ${disallowed.map((d) => d.code).join(', ')}`,
                );
            }
        }
        if (scope) {
            await this.assertPermissionsGrantableByActor(
                scope,
                perms.map((p) => p.code),
                actor,
            );
        }
        await this.rolePermRepo.delete({ roleId });
        if (perms.length > 0) {
            await this.rolePermRepo.save(
                perms.map((p) => this.rolePermRepo.create({ roleId, permissionId: p.id })),
            );
        }
        await this.cache?.delByPattern('rbac:perms:*');
    }

    async getRolePermissions(roleId: string, actor?: ActorRequestContext): Promise<string[]> {
        await this.findRoleByIdOrFail(roleId, actor);
        const rows = await this.rolePermRepo
            .createQueryBuilder('rp')
            .innerJoin('rp.permission', 'p')
            .where('rp.role_id = :roleId', { roleId })
            .select('p.code', 'code')
            .getRawMany<{ code: string }>();
        return rows.map((r) => r.code);
    }

    /** Permission administration */
    async createPermission(
        dto: CreatePermissionDto,
        actor?: ActorRequestContext,
    ): Promise<Permission> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            this.tenantScope.assertAppCodeWritable(scope, dto.appCode);
        }
        const exists = await this.permRepo.findOne({ where: { code: dto.code } });
        if (exists) throw new ConflictException(`Permission ${dto.code} already exists`);

        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;

        const p = this.permRepo.create({
            code: dto.code,
            appCode: dto.appCode?.trim() || null,
            tenantId,
            resource: dto.resource,
            action: dto.action,
            description: dto.description ?? null,
        });
        return this.permRepo.save(p);
    }

    async createPermissionsBulk(
        items: CreatePermissionDto[],
        actor?: ActorRequestContext,
    ): Promise<{
        created: number;
        skipped: number;
        permissions: Permission[];
    }> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            for (const item of items) {
                this.tenantScope.assertAppCodeWritable(scope, item.appCode);
            }
        }
        const tenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;

        const codes = items.map((i) => i.code);
        const existing = codes.length
            ? await this.permRepo.find({ where: { code: In(codes) } })
            : [];
        const existingMap = new Map(existing.map((p) => [p.code, p]));
        const toCreate: Permission[] = [];
        for (const item of items) {
            if (!existingMap.has(item.code)) {
                const entity = this.permRepo.create({
                    code: item.code,
                    appCode: item.appCode?.trim() || null,
                    tenantId,
                    resource: item.resource,
                    action: item.action,
                    description: item.description ?? null,
                });
                toCreate.push(entity);
                existingMap.set(item.code, entity);
            }
        }
        const saved = toCreate.length > 0 ? await this.permRepo.save(toCreate) : [];
        return {
            created: saved.length,
            skipped: items.length - saved.length,
            permissions: [...existing, ...saved].sort((a, b) => a.code.localeCompare(b.code)),
        };
    }

    async findAllPermissions(appCode?: string, actor?: ActorRequestContext): Promise<Permission[]> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope && appCode && appCode.trim() && appCode !== '_global' && appCode !== 'global') {
            this.tenantScope.assertAppCodeWritable(scope, appCode);
        }

        let rows: Permission[];
        if (appCode === '_global' || appCode === 'global') {
            rows = await this.permRepo.find({
                where: { appCode: IsNull() },
                order: { code: 'ASC' },
            });
        } else if (appCode && appCode.trim()) {
            rows = await this.permRepo.find({
                where: { appCode: appCode.trim() },
                order: { code: 'ASC' },
            });
        } else {
            rows = await this.permRepo.find({ order: { code: 'ASC' } });
        }

        if (!scope) return rows;
        return rows.filter((p) => this.isPermissionReadableByScope(scope, p));
    }

    async deletePermission(code: string, actor?: ActorRequestContext): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        const p = await this.findPermissionByCodeOrFail(code);
        if (scope) {
            this.assertPermissionWritable(scope, p);
        }
        await this.permRepo.delete(p.id);
        await this.cache?.delByPattern('rbac:perms:*');
    }

    /**
     * Transfers ONLY a permission (`tenantId` and optional `appCode`) to another workspace.
     */
    async transferPermissionWorkspace(
        code: string,
        dto: TransferRbacWorkspaceDto,
        actor?: ActorRequestContext,
    ): Promise<{
        permission: Permission;
        previousTenantId: string | null;
        targetTenantId: string;
        targetTenantSlug: string;
    }> {
        const scope = await this.resolveActorScope(actor);
        const perm = await this.findPermissionByCodeOrFail(code);
        if (perm.code.startsWith('tenant:') || perm.code.startsWith('system:')) {
            throw new ForbiddenException(
                'Platform system permissions cannot be transferred between workspaces',
            );
        }
        if (scope) {
            this.assertPermissionWritable(scope, perm);
        }
        if (!this.tenantScope) {
            throw new BadRequestException('Workspace service unavailable');
        }

        const targetTenant = await this.tenantScope.assertTargetTenantWritable(
            scope,
            dto.targetTenantId,
        );
        let nextAppCode = perm.appCode ?? null;
        if (dto.appCode !== undefined) {
            const trimmed = dto.appCode?.trim() || null;
            nextAppCode = trimmed === '_global' || trimmed === 'global' ? null : trimmed;
            if (nextAppCode) {
                await this.tenantScope.assertAppBelongsToTenant(nextAppCode, targetTenant.id);
            }
        }

        const previousTenantId = perm.tenantId ?? null;
        perm.tenantId = targetTenant.id;
        perm.appCode = nextAppCode;
        const saved = await this.permRepo.save(perm);
        await this.cache?.delByPattern('rbac:*');

        return {
            permission: saved,
            previousTenantId,
            targetTenantId: targetTenant.id,
            targetTenantSlug: targetTenant.slug,
        };
    }

    async findPermissionByCodeOrFail(code: string, actor?: ActorRequestContext): Promise<Permission> {
        const p = await this.permRepo.findOne({ where: { code } });
        if (!p) throw new NotFoundException(`Permission ${code} not found`);
        const scope = await this.resolveActorScope(actor);
        if (scope && !this.isPermissionReadableByScope(scope, p)) {
            throw new ForbiddenException('Permission is outside your workspace scope');
        }
        return p;
    }

    async exportBundle(appCode?: string, actor?: ActorRequestContext): Promise<{
        version: '1';
        exportedAt: string;
        appCode: string | null;
        permissions: Array<{
            code: string;
            appCode: string | null;
            resource: string;
            action: string;
            description: string | null;
        }>;
        roles: Array<{
            code: string;
            name: string;
            appCode: string | null;
            description: string | null;
            isSystem: boolean;
            permissions: string[];
        }>;
    }> {
        const [permissions, roles] = await Promise.all([
            this.findAllPermissions(appCode, actor),
            this.findAllRoles(appCode, actor),
        ]);

        const normalizedScope =
            appCode === '_global' || appCode === 'global'
                ? '_global'
                : appCode?.trim() || null;

        return {
            version: '1',
            exportedAt: new Date().toISOString(),
            appCode: normalizedScope,
            permissions: permissions.map((p) => ({
                code: p.code,
                appCode: p.appCode ?? null,
                resource: p.resource,
                action: p.action,
                description: p.description ?? null,
            })),
            roles: roles.map((r) => ({
                code: r.code,
                name: r.name,
                appCode: r.appCode ?? null,
                description: r.description ?? null,
                isSystem: Boolean(r.isSystem),
                permissions: (r.rolePermissions ?? [])
                    .map((rp) => rp.permission?.code)
                    .filter((c): c is string => Boolean(c))
                    .sort(),
            })),
        };
    }

    async importBundle(
        dto: ImportRbacBundleDto,
        actor?: ActorRequestContext,
    ): Promise<{
        permissionsCreated: number;
        permissionsSkipped: number;
        rolesCreated: number;
        rolesUpdated: number;
        rolesSynced: number;
        skippedSystemRoles: string[];
    }> {
        const scope = await this.resolveActorScope(actor);
        const writableTenantId =
            scope && this.tenantScope
                ? await this.tenantScope.resolveWritableTenantId(scope)
                : null;
        let permissionsCreated = 0;
        let permissionsSkipped = 0;
        let rolesCreated = 0;
        let rolesUpdated = 0;
        let rolesSynced = 0;
        const skippedSystemRoles: string[] = [];

        const permItems = dto.permissions ?? [];
        if (permItems.length > 0) {
            const uniqueByCode = new Map<string, CreatePermissionDto>();
            for (const item of permItems) {
                if (!uniqueByCode.has(item.code)) {
                    uniqueByCode.set(item.code, item);
                }
            }
            const permResult = await this.createPermissionsBulk(
                Array.from(uniqueByCode.values()),
                actor,
            );
            permissionsCreated = permResult.created;
            permissionsSkipped = permResult.skipped + (permItems.length - uniqueByCode.size);
        }

        const updateExistingRoles = dto.updateExistingRoles ?? true;
        for (const roleItem of dto.roles ?? []) {
            const normalizedAppCode = roleItem.appCode?.trim() || null;
            if (scope && this.tenantScope) {
                this.tenantScope.assertAppCodeWritable(scope, normalizedAppCode);
                if (!scope.isPlatformAdmin) {
                    this.tenantScope.assertRoleAssignableByActor(scope, [roleItem.code]);
                }
            }
            const existing = await this.roleRepo.findOne({ where: { code: roleItem.code } });

            let targetRole: Role;
            if (!existing) {
                const created = this.roleRepo.create({
                    code: roleItem.code,
                    name: roleItem.name,
                    appCode: normalizedAppCode,
                    tenantId: writableTenantId,
                    description: roleItem.description ?? null,
                    isSystem: false,
                });
                targetRole = await this.roleRepo.save(created);
                rolesCreated += 1;
            } else if (existing.isSystem) {
                skippedSystemRoles.push(existing.code);
                continue;
            } else {
                if (scope) {
                    this.assertRoleWritable(scope, existing);
                }
                targetRole = existing;
                if (updateExistingRoles) {
                    targetRole.name = roleItem.name;
                    targetRole.description = roleItem.description ?? null;
                    if (roleItem.appCode !== undefined) {
                        targetRole.appCode = normalizedAppCode;
                    }
                    targetRole = await this.roleRepo.save(targetRole);
                    rolesUpdated += 1;
                }
            }

            if (Array.isArray(roleItem.permissions)) {
                const uniquePerms = Array.from(new Set(roleItem.permissions));
                await this.setRolePermissions(targetRole.id, uniquePerms, actor);
                rolesSynced += 1;
            }
        }

        await this.cache?.delByPattern('rbac:*');

        return {
            permissionsCreated,
            permissionsSkipped,
            rolesCreated,
            rolesUpdated,
            rolesSynced,
            skippedSystemRoles,
        };
    }

    /** User-role assignment management */
    async assignRoleToUser(
        userId: string,
        roleCode: string,
        assignedBy?: string,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        const role = await this.findRoleByCodeOrFail(roleCode);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
            this.tenantScope.assertRoleAssignableByActor(scope, [role.code]);
            if (!this.isRoleReadableByScope(scope, role)) {
                throw new ForbiddenException(`Cannot assign role "${role.code}" outside your workspace`);
            }
        }
        const existing = await this.userRoleRepo.findOne({
            where: { userId, roleId: role.id },
        });
        if (existing) return; // idempotent
        await this.userRoleRepo.save(
            this.userRoleRepo.create({
                userId,
                roleId: role.id,
                assignedBy: assignedBy ?? null,
            }),
        );
        await this.cache?.delByPattern(`rbac:*:${userId}*`);
    }

    async replaceUserRoles(
        userId: string,
        roleCodes: string[],
        assignedBy?: string,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
            this.tenantScope.assertRoleAssignableByActor(scope, roleCodes);
        }
        const roles = roleCodes.length
            ? await this.roleRepo.find({ where: { code: In(roleCodes) } })
            : [];
        if (roles.length !== roleCodes.length) {
            const found = roles.map((r) => r.code);
            const missing = roleCodes.filter((c) => !found.includes(c));
            throw new BadRequestException(`Unknown roles: ${missing.join(', ')}`);
        }
        if (scope && !scope.isPlatformAdmin) {
            const unauthorized = roles.filter((r) => !this.isRoleReadableByScope(scope, r));
            if (unauthorized.length > 0) {
                throw new ForbiddenException(
                    `Cannot assign role(s) outside your workspace: ${unauthorized.map((r) => r.code).join(', ')}`,
                );
            }
            // Preserve existing roles outside this actor's scope
            const currentAssignments = await this.userRoleRepo.find({
                where: { userId },
                relations: { role: true },
            });
            const preservedRoleIds = currentAssignments
                .filter((ur) => ur.role && !this.isRoleReadableByScope(scope, ur.role))
                .map((ur) => ur.roleId);
            const nextRoleIds = Array.from(new Set([...preservedRoleIds, ...roles.map((r) => r.id)]));

            await this.userRoleRepo.delete({ userId });
            if (nextRoleIds.length > 0) {
                await this.userRoleRepo.save(
                    nextRoleIds.map((rid) =>
                        this.userRoleRepo.create({
                            userId,
                            roleId: rid,
                            assignedBy: assignedBy ?? null,
                        }),
                    ),
                );
            }
            await this.cache?.delByPattern(`rbac:*:${userId}*`);
            return;
        }
        await this.userRoleRepo.delete({ userId });
        if (roles.length === 0) {
            await this.cache?.delByPattern(`rbac:*:${userId}*`);
            return;
        }
        await this.userRoleRepo.save(
            roles.map((r) =>
                this.userRoleRepo.create({
                    userId,
                    roleId: r.id,
                    assignedBy: assignedBy ?? null,
                }),
            ),
        );
        await this.cache?.delByPattern(`rbac:*:${userId}*`);
    }

    async revokeRoleFromUser(
        userId: string,
        roleCode: string,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        const role = await this.findRoleByCodeOrFail(roleCode);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
            this.tenantScope.assertRoleAssignableByActor(scope, [role.code]);
            if (!this.isRoleReadableByScope(scope, role)) {
                throw new ForbiddenException(`Cannot revoke role "${role.code}" outside your workspace`);
            }
        }
        await this.userRoleRepo.delete({ userId, roleId: role.id });
        await this.cache?.delByPattern(`rbac:*:${userId}*`);
    }

    /** User-specific permission overrides */
    async setUserPermissionOverride(
        userId: string,
        permissionCode: string,
        effect: OverrideEffect,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        const perm = await this.findPermissionByCodeOrFail(permissionCode, actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        if (scope && effect === 'GRANT') {
            await this.assertPermissionsGrantableByActor(scope, [perm.code], actor);
        } else if (actor?.apiKey) {
            const keyPerms = new Set(actor.apiKey.permissions ?? []);
            if (!keyPerms.has(perm.code)) {
                throw new ForbiddenException(
                    `API Key cannot modify permission override it does not hold: ${perm.code}`,
                );
            }
        }
        await this.overrideRepo.upsert(
            { userId, permissionId: perm.id, effect },
            ['userId', 'permissionId'],
        );
        await this.cache?.delByPattern(`rbac:*:${userId}*`);
    }

    async clearUserPermissionOverride(
        userId: string,
        permissionCode: string,
        actor?: ActorRequestContext,
    ): Promise<void> {
        const scope = await this.resolveActorScope(actor);
        const perm = await this.findPermissionByCodeOrFail(permissionCode, actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        await this.overrideRepo.delete({ userId, permissionId: perm.id });
        await this.cache?.delByPattern(`rbac:*:${userId}*`);
    }

    async getUserOverrides(
        userId: string,
        actor?: ActorRequestContext,
    ): Promise<Array<{ permissionCode: string; effect: OverrideEffect }>> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        const rows = await this.overrideRepo
            .createQueryBuilder('o')
            .innerJoin('o.permission', 'p')
            .where('o.user_id = :userId', { userId })
            .select(['p.code AS code', 'o.effect AS effect'])
            .getRawMany<{ code: string; effect: OverrideEffect }>();
        return rows.map((r) => ({ permissionCode: r.code, effect: r.effect }));
    }

    async getUserPermissionsForActor(userId: string, actor?: ActorRequestContext): Promise<string[]> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        return this.getUserPermissions(userId);
    }

    async getUserRoleCodesForActor(userId: string, actor?: ActorRequestContext): Promise<string[]> {
        const scope = await this.resolveActorScope(actor);
        if (scope && this.tenantScope) {
            await this.tenantScope.assertUserManageAccess(scope, userId);
        }
        return this.getUserRoleCodes(userId);
    }
}