import {
    BadRequestException,
    ConflictException,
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
import { CacheService } from '../../cache/cache.service';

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
    ) { }

    /** Public resolution API (effective permissions and roles) */
    async getUserPermissions(userId: string): Promise<string[]> {
        const fetcher = async () => {
            const rolePerms = await this.rolePermRepo
                .createQueryBuilder('rp')
                .innerJoin('rp.permission', 'p')
                .innerJoin('rp.role', 'r')
                .innerJoin('user_roles', 'ur', 'ur.role_id = r.id')
                .where('ur.user_id = :userId', { userId })
                .select('p.code', 'code')
                .getRawMany<{ code: string }>();

            const overrides = await this.overrideRepo
                .createQueryBuilder('o')
                .innerJoin('o.permission', 'p')
                .where('o.user_id = :userId', { userId })
                .select(['p.code AS code', 'o.effect AS effect'])
                .getRawMany<{ code: string; effect: OverrideEffect }>();

            const set = new Set(rolePerms.map((r) => r.code));
            for (const ov of overrides) {
                if (ov.effect === 'GRANT') set.add(ov.code);
            }
            for (const ov of overrides) {
                if (ov.effect === 'REVOKE') set.delete(ov.code);
            }
            return Array.from(set);
        };

        if (this.cache) {
            return this.cache.wrap(`rbac:perms:${userId}`, fetcher, 300);
        }
        return fetcher();
    }

    async getUserRoleCodes(userId: string): Promise<string[]> {
        const fetcher = async () => {
            const rows = await this.userRoleRepo
                .createQueryBuilder('ur')
                .innerJoin('ur.role', 'r')
                .where('ur.user_id = :userId', { userId })
                .select('r.code', 'code')
                .getRawMany<{ code: string }>();
            return rows.map((r) => r.code);
        };

        if (this.cache) {
            return this.cache.wrap(`rbac:roles:${userId}`, fetcher, 300);
        }
        return fetcher();
    }

    async hasPermission(userId: string, permissionCode: string): Promise<boolean> {
        const perms = await this.getUserPermissions(userId);
        return perms.includes(permissionCode);
    }

    async hasRole(userId: string, roleCode: string): Promise<boolean> {
        const roles = await this.getUserRoleCodes(userId);
        return roles.includes(roleCode);
    }

    /** Role administration */
    async createRole(dto: CreateRoleDto): Promise<Role> {
        const exists = await this.roleRepo.findOne({ where: { code: dto.code } });
        if (exists) throw new ConflictException(`Role ${dto.code} already exists`);

        const role = this.roleRepo.create({
            code: dto.code,
            appCode: dto.appCode?.trim() || null,
            name: dto.name,
            description: dto.description ?? null,
            isSystem: dto.isSystem ?? false,
        });
        const saved = await this.roleRepo.save(role);

        if (dto.permissionCodes?.length) {
            await this.setRolePermissions(saved.id, dto.permissionCodes);
        }
        return this.findRoleByIdOrFail(saved.id);
    }

    async findAllRoles(appCode?: string): Promise<Role[]> {
        if (appCode === '_global' || appCode === 'global') {
            return this.roleRepo.find({
                where: { appCode: IsNull() },
                relations: { rolePermissions: { permission: true } },
                order: { code: 'ASC' },
            });
        }
        if (appCode && appCode.trim()) {
            return this.roleRepo.find({
                where: { appCode: appCode.trim() },
                relations: { rolePermissions: { permission: true } },
                order: { code: 'ASC' },
            });
        }
        return this.roleRepo.find({
            relations: { rolePermissions: { permission: true } },
            order: { code: 'ASC' },
        });
    }

    async findRoleByIdOrFail(id: string): Promise<Role> {
        const role = await this.roleRepo.findOne({
            where: { id },
            relations: { rolePermissions: { permission: true } },
        });
        if (!role) throw new NotFoundException(`Role ${id} not found`);
        return role;
    }

    async findRoleByCodeOrFail(code: string): Promise<Role> {
        const role = await this.roleRepo.findOne({ where: { code } });
        if (!role) throw new NotFoundException(`Role ${code} not found`);
        return role;
    }

    async updateRole(id: string, dto: UpdateRoleDto): Promise<Role> {
        const role = await this.findRoleByIdOrFail(id);
        Object.assign(role, {
            ...dto,
            ...(dto.appCode !== undefined ? { appCode: dto.appCode?.trim() || null } : {}),
        });
        await this.roleRepo.save(role);
        await this.cache?.delByPattern('rbac:*');
        return this.findRoleByIdOrFail(id);
    }

    async deleteRole(id: string): Promise<void> {
        const role = await this.findRoleByIdOrFail(id);
        if (role.isSystem) {
            throw new BadRequestException('Cannot delete a system role');
        }
        await this.roleRepo.delete(id);
        await this.cache?.delByPattern('rbac:*');
    }

    async setRolePermissions(roleId: string, permissionCodes: string[]): Promise<void> {
        const perms = await this.permRepo.find({ where: { code: In(permissionCodes) } });
        if (perms.length !== permissionCodes.length) {
            const found = perms.map((p) => p.code);
            const missing = permissionCodes.filter((c) => !found.includes(c));
            throw new BadRequestException(`Unknown permissions: ${missing.join(', ')}`);
        }
        await this.rolePermRepo.delete({ roleId });
        await this.rolePermRepo.save(
            perms.map((p) => this.rolePermRepo.create({ roleId, permissionId: p.id })),
        );
        await this.cache?.delByPattern('rbac:perms:*');
    }

    async getRolePermissions(roleId: string): Promise<string[]> {
        const rows = await this.rolePermRepo
            .createQueryBuilder('rp')
            .innerJoin('rp.permission', 'p')
            .where('rp.role_id = :roleId', { roleId })
            .select('p.code', 'code')
            .getRawMany<{ code: string }>();
        return rows.map((r) => r.code);
    }

    /** Permission administration */
    async createPermission(dto: CreatePermissionDto): Promise<Permission> {
        const exists = await this.permRepo.findOne({ where: { code: dto.code } });
        if (exists) throw new ConflictException(`Permission ${dto.code} already exists`);

        const p = this.permRepo.create({
            code: dto.code,
            appCode: dto.appCode ?? null,
            resource: dto.resource,
            action: dto.action,
            description: dto.description ?? null,
        });
        return this.permRepo.save(p);
    }

    async createPermissionsBulk(items: CreatePermissionDto[]): Promise<{
        created: number;
        skipped: number;
        permissions: Permission[];
    }> {
        const codes = items.map((i) => i.code);
        const existing = await this.permRepo.find({ where: { code: In(codes) } });
        const existingMap = new Map(existing.map((p) => [p.code, p]));
        const toCreate: Permission[] = [];
        for (const item of items) {
            if (!existingMap.has(item.code)) {
                const entity = this.permRepo.create({
                    code: item.code,
                    appCode: item.appCode ?? null,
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

    async findAllPermissions(appCode?: string): Promise<Permission[]> {
        if (appCode === '_global' || appCode === 'global') {
            return this.permRepo.find({
                where: { appCode: IsNull() },
                order: { code: 'ASC' },
            });
        }
        if (appCode && appCode.trim()) {
            return this.permRepo.find({
                where: { appCode: appCode.trim() },
                order: { code: 'ASC' },
            });
        }
        return this.permRepo.find({ order: { code: 'ASC' } });
    }

    async deletePermission(code: string): Promise<void> {
        const p = await this.findPermissionByCodeOrFail(code);
        await this.permRepo.delete(p.id);
        await this.cache?.delByPattern('rbac:perms:*');
    }

    async findPermissionByCodeOrFail(code: string): Promise<Permission> {
        const p = await this.permRepo.findOne({ where: { code } });
        if (!p) throw new NotFoundException(`Permission ${code} not found`);
        return p;
    }

    async exportBundle(appCode?: string): Promise<{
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
            this.findAllPermissions(appCode),
            this.findAllRoles(appCode),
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

    async importBundle(dto: ImportRbacBundleDto): Promise<{
        permissionsCreated: number;
        permissionsSkipped: number;
        rolesCreated: number;
        rolesUpdated: number;
        rolesSynced: number;
        skippedSystemRoles: string[];
    }> {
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
            const permResult = await this.createPermissionsBulk(Array.from(uniqueByCode.values()));
            permissionsCreated = permResult.created;
            permissionsSkipped = permResult.skipped + (permItems.length - uniqueByCode.size);
        }

        const updateExistingRoles = dto.updateExistingRoles ?? true;
        for (const roleItem of dto.roles ?? []) {
            const normalizedAppCode = roleItem.appCode?.trim() || null;
            const existing = await this.roleRepo.findOne({ where: { code: roleItem.code } });

            let targetRole: Role;
            if (!existing) {
                const created = this.roleRepo.create({
                    code: roleItem.code,
                    name: roleItem.name,
                    appCode: normalizedAppCode,
                    description: roleItem.description ?? null,
                    isSystem: false,
                });
                targetRole = await this.roleRepo.save(created);
                rolesCreated += 1;
            } else if (existing.isSystem) {
                skippedSystemRoles.push(existing.code);
                continue;
            } else {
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
                await this.setRolePermissions(targetRole.id, uniquePerms);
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
    ): Promise<void> {
        const role = await this.findRoleByCodeOrFail(roleCode);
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
        await this.cache?.delByPattern(`rbac:*:${userId}`);
    }

    async replaceUserRoles(
        userId: string,
        roleCodes: string[],
        assignedBy?: string,
    ): Promise<void> {
        const roles = await this.roleRepo.find({ where: { code: In(roleCodes) } });
        if (roles.length !== roleCodes.length) {
            const found = roles.map((r) => r.code);
            const missing = roleCodes.filter((c) => !found.includes(c));
            throw new BadRequestException(`Unknown roles: ${missing.join(', ')}`);
        }
        await this.userRoleRepo.delete({ userId });
        if (roles.length === 0) {
            await this.cache?.delByPattern(`rbac:*:${userId}`);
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
        await this.cache?.delByPattern(`rbac:*:${userId}`);
    }

    async revokeRoleFromUser(userId: string, roleCode: string): Promise<void> {
        const role = await this.findRoleByCodeOrFail(roleCode);
        await this.userRoleRepo.delete({ userId, roleId: role.id });
        await this.cache?.delByPattern(`rbac:*:${userId}`);
    }

    /** User-specific permission overrides */
    async setUserPermissionOverride(
        userId: string,
        permissionCode: string,
        effect: OverrideEffect,
    ): Promise<void> {
        const perm = await this.findPermissionByCodeOrFail(permissionCode);
        await this.overrideRepo.upsert(
            { userId, permissionId: perm.id, effect },
            ['userId', 'permissionId'],
        );
        await this.cache?.delByPattern(`rbac:*:${userId}`);
    }

    async clearUserPermissionOverride(
        userId: string,
        permissionCode: string,
    ): Promise<void> {
        const perm = await this.findPermissionByCodeOrFail(permissionCode);
        await this.overrideRepo.delete({ userId, permissionId: perm.id });
        await this.cache?.delByPattern(`rbac:*:${userId}`);
    }

    async getUserOverrides(userId: string): Promise<Array<{ permissionCode: string; effect: OverrideEffect }>> {
        const rows = await this.overrideRepo
            .createQueryBuilder('o')
            .innerJoin('o.permission', 'p')
            .where('o.user_id = :userId', { userId })
            .select(['p.code AS code', 'o.effect AS effect'])
            .getRawMany<{ code: string; effect: OverrideEffect }>();
        return rows.map((r) => ({ permissionCode: r.code, effect: r.effect }));
    }
}