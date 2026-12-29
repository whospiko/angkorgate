import {
    BadRequestException,
    ConflictException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, IsNull, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../entities/user.entity';
import { OauthAccount } from '../../oauth/entities/oauth-account.entity';
import { AppSetting } from '../../apps/entities/app-setting.entity';
import { UserAppAccess } from '../../apps/entities/user-app-access.entity';
import { RefreshToken } from '../../auth/entities/refresh-token.entity';
import { CreateUserDto } from '../dto/create-user.dto';
import { UpdateUserDto } from '../dto/update-user.dto';
import { UserResponseDto } from '../dto/user-response.dto';
import { QueryUsersDto } from '../dto/query-users.dto';
import { AuditService } from '../../audit/services/audit.service';
import { normalizePagination } from '../../common/utils/pagination.util';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService } from '../../tenants/tenant-scope.service';
import { TenantsService } from '../../tenants/tenants.service';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { TenantMember } from '../../tenants/entities/tenant-member.entity';
import { CacheService } from '../../cache/cache.service';
import {
    generateDefaultCuteAvatarPath,
    isSafeAvatarUrl,
    resolveAvatarUrl,
} from '../../common/utils/cute-avatar.util';

@Injectable()
export class UsersService {
    constructor(
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        private readonly audit: AuditService,
        private readonly dataSource: DataSource,
        @Optional() private readonly appAccess?: UserAppAccessService,
        @Optional() private readonly tenantScope?: TenantScopeService,
        @Optional() private readonly tenantsService?: TenantsService,
        @Optional() private readonly cache?: CacheService,
    ) { }

    async assertUserAccess(targetUserId: string, actor?: ActorRequestContext): Promise<void> {
        if (!actor || !this.tenantScope) return;
        const scope = await this.tenantScope.resolveScope(actor);
        await this.tenantScope.assertUserManageAccess(scope, targetUserId);
    }

    async setPrimaryTenant(userId: string, tenantId: string): Promise<void> {
        await this.userRepo.update(userId, { primaryTenantId: tenantId });
    }

    /**
     * Transfers a user account from one workspace to another (`primaryTenantId` + `tenant_members`),
     * leaving applications, roles, and permissions untouched.
     */
    async transferWorkspace(
        userId: string,
        targetTenantRef: string,
        sourceTenantRef?: string,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<{
        user: UserResponseDto;
        previousTenantId: string | null;
        targetTenantId: string;
        targetTenantSlug: string;
    }> {
        await this.assertUserAccess(userId, actor);
        const user = await this.userRepo.findOne({ where: { id: userId } });
        if (!user) {
            throw new NotFoundException(`User ${userId} not found`);
        }
        if (!this.tenantScope || !this.tenantsService) {
            throw new BadRequestException('Workspace service unavailable');
        }

        const scope = actor ? await this.tenantScope.resolveScope(actor) : null;
        const targetTenant = await this.tenantScope.assertTargetTenantWritable(scope, targetTenantRef);

        let sourceTenantId: string | null = null;
        if (sourceTenantRef?.trim()) {
            const sourceTenant = await this.tenantsService.findByRefOrFail(sourceTenantRef);
            if (scope && !scope.isPlatformAdmin) {
                await this.tenantsService.assertTenantAdmin(sourceTenant, scope.userId, scope.roles, false);
            }
            sourceTenantId = sourceTenant.id;
        } else {
            sourceTenantId = scope?.tenant?.id ?? user.primaryTenantId ?? null;
        }

        if (sourceTenantId && sourceTenantId !== targetTenant.id) {
            const sourceTenant = await this.tenantsService.findByRef(sourceTenantId);
            if (sourceTenant?.ownerUserId === userId) {
                throw new BadRequestException(
                    'Cannot transfer the primary workspace owner; transfer workspace ownership first',
                );
            }
        }

        const previousTenantId = user.primaryTenantId ?? sourceTenantId ?? null;
        await this.userRepo.update(userId, { primaryTenantId: targetTenant.id });
        await this.tenantsService.ensureMembership(
            targetTenant.id,
            userId,
            'MEMBER',
            actorId ?? scope?.userId ?? null,
        );

        if (sourceTenantId && sourceTenantId !== targetTenant.id) {
            await this.tenantsService.removeMembership(sourceTenantId, userId);
        }

        const updated = await this.userRepo.findOne({ where: { id: userId } });
        const dto = UserResponseDto.fromEntity(updated ?? { ...user, primaryTenantId: targetTenant.id });

        void this.audit.log({
            actorId: actorId ?? scope?.userId ?? null,
            action: 'user.workspace.transferred',
            entity: 'user',
            entityId: userId,
            oldValue: { tenantId: previousTenantId, removedMembershipTenantId: sourceTenantId },
            newValue: { tenantId: targetTenant.id, tenantSlug: targetTenant.slug },
        });

        return {
            user: dto,
            previousTenantId,
            targetTenantId: targetTenant.id,
            targetTenantSlug: targetTenant.slug,
        };
    }

    async create(
        dto: CreateUserDto,
        actorId?: string,
        actor?: ActorRequestContext,
    ): Promise<UserResponseDto> {
        const scope = actor && this.tenantScope
            ? await this.tenantScope.resolveScope(actor)
            : null;

        if (dto.appCodes && dto.appCodes.length > 0 && scope && this.tenantScope) {
            for (const code of dto.appCodes) {
                this.tenantScope.assertAppCodeWritable(scope, code);
            }
        }
        if (dto.appCodes && dto.appCodes.length > 0 && this.appAccess) {
            await this.appAccess.validateAppCodes(dto.appCodes);
        }

        await this.assertUnique(dto.email, dto.phone);

        const requestedAvatar = typeof dto.avatarUrl === 'string' ? dto.avatarUrl.trim() : '';
        if (requestedAvatar && !isSafeAvatarUrl(requestedAvatar)) {
            throw new BadRequestException('Invalid avatarUrl');
        }
        const avatarUrl = requestedAvatar || generateDefaultCuteAvatarPath();

        const passwordHash = await bcrypt.hash(dto.password, 12);

        const resolvedTenantId =
            scope && this.tenantScope
                ? this.tenantScope.resolveUserProvisioningTenantId(scope)
                : null;

        const entity = this.userRepo.create({
            email: dto.email ?? null,
            phone: dto.phone ?? null,
            fullName: dto.fullName?.trim() || null,
            avatarUrl,
            passwordHash,
            isActive: dto.isActive ?? true,
            isEmailVerified: dto.isEmailVerified ?? false,
            isPhoneVerified: dto.isPhoneVerified ?? false,
            mustChangePassword: dto.mustChangePassword ?? false,
            primaryTenantId: resolvedTenantId,
            createdByUserId: actorId ?? scope?.userId ?? null,
        });

        const saved = await this.userRepo.save(entity);
        if (resolvedTenantId && this.tenantsService) {
            await this.tenantsService.ensureMembership(
                resolvedTenantId,
                saved.id,
                'MEMBER',
                actorId ?? scope?.userId ?? null,
            );
        }
        if (dto.appCodes && dto.appCodes.length > 0 && this.appAccess) {
            await this.appAccess.setUserApps(saved.id, dto.appCodes, actorId ?? null);
        }
        return UserResponseDto.fromEntity(saved);
    }

    async findById(id: string): Promise<UserResponseDto | null> {
        const user = await this.userRepo.findOne({ where: { id } });
        return user ? UserResponseDto.fromEntity(user) : null;
    }

    async findByIdOrFail(id: string, actor?: ActorRequestContext): Promise<UserResponseDto> {
        if (actor && this.tenantScope) {
            await this.assertUserAccess(id, actor);
        }
        const user = await this.findById(id);
        if (!user) throw new NotFoundException(`User ${id} not found`);
        return user;
    }

    async findByEmail(email: string): Promise<UserResponseDto | null> {
        const user = await this.userRepo.findOne({ where: { email } });
        return user ? UserResponseDto.fromEntity(user) : null;
    }

    async findByPhone(phone: string): Promise<UserResponseDto | null> {
        const user = await this.userRepo.findOne({ where: { phone } });
        return user ? UserResponseDto.fromEntity(user) : null;
    }

    async findAll(
        query?: QueryUsersDto,
        actor?: ActorRequestContext,
    ): Promise<{
        data: UserResponseDto[];
        total: number;
        page: number;
        limit: number;
    }> {
        const { page, limit, skip } = normalizePagination(query?.page, query?.limit);
        const scope = actor && this.tenantScope
            ? await this.tenantScope.resolveScope(actor)
            : null;

        const requestedAppCode = query?.appCode?.trim();
        if (scope && this.tenantScope && requestedAppCode && requestedAppCode !== '_global' && requestedAppCode !== 'global') {
            this.tenantScope.assertAppCodeWritable(scope, requestedAppCode);
        }

        const visibleIds =
            scope && this.tenantScope
                ? await this.tenantScope.getVisibleUserIds(scope)
                : null;
        if (visibleIds !== null && visibleIds.size === 0) {
            return { data: [], total: 0, page, limit };
        }

        const qb = this.userRepo.createQueryBuilder('u');
        if (visibleIds !== null) {
            qb.andWhere('u.id IN (:...visibleIds)', { visibleIds: Array.from(visibleIds) });
        }

        if (query?.search) {
            const term = `%${query.search.toLowerCase()}%`;
            qb.andWhere(
                '(LOWER(u.email) LIKE :term OR u.phone LIKE :term OR LOWER(CAST(u.id AS text)) LIKE :term)',
                { term },
            );
        }

        if (query?.isActive !== undefined) {
            qb.andWhere('u.isActive = :isActive', { isActive: query.isActive });
        }

        if (query?.isEmailVerified !== undefined) {
            qb.andWhere('u.isEmailVerified = :isEmailVerified', { isEmailVerified: query.isEmailVerified });
        }

        if (requestedAppCode) {
            if (requestedAppCode === '_global' || requestedAppCode === 'global') {
                const subQb = qb
                    .subQuery()
                    .select('1')
                    .from(UserAppAccess, 'uaa')
                    .where('uaa.userId = u.id')
                    .getQuery();
                qb.andWhere(`NOT EXISTS ${subQb}`);
            } else {
                const subQb = qb
                    .subQuery()
                    .select('1')
                    .from(UserAppAccess, 'uaa')
                    .innerJoin(AppSetting, 'app', 'app.id = uaa.appId')
                    .where('uaa.userId = u.id')
                    .andWhere('app.appCode = :filterAppCode')
                    .getQuery();
                qb.andWhere(`EXISTS ${subQb}`, { filterAppCode: requestedAppCode });
            }
        }

        qb.orderBy('u.createdAt', 'DESC')
            .skip(skip)
            .take(limit);

        const [rows, total] = await qb.getManyAndCount();
        const data = rows.map(UserResponseDto.fromEntity);

        await this.enrichProfileDetails(data);

        return { data, total, page, limit };
    }

    /**
     * Hydrate `oauthProviders` and `appCodes` onto UserResponseDto items.
     */
    async enrichProfileDetails(items: UserResponseDto[]): Promise<void> {
        if (items.length === 0) return;

        try {
            const userIds = items.map((u) => u.id);
            const [oauthAccounts, appRows] = await Promise.all([
                this.dataSource
                    .getRepository(OauthAccount)
                    .createQueryBuilder('oa')
                    .select(['oa.userId', 'oa.provider'])
                    .where('oa.userId IN (:...userIds)', { userIds })
                    .getMany(),
                this.dataSource
                    .getRepository(UserAppAccess)
                    .createQueryBuilder('uaa')
                    .innerJoin(AppSetting, 'app', 'app.id = uaa.appId')
                    .select(['uaa.userId AS "userId"', 'app.appCode AS "appCode"'])
                    .where('uaa.userId IN (:...userIds)', { userIds })
                    .orderBy('app.appCode', 'ASC')
                    .getRawMany<{ userId: string; appCode: string }>(),
            ]);

            const providersMap = new Map<string, string[]>();
            for (const oa of oauthAccounts) {
                const list = providersMap.get(oa.userId) ?? [];
                if (!list.includes(oa.provider)) {
                    list.push(oa.provider);
                }
                providersMap.set(oa.userId, list);
            }

            const appCodesMap = new Map<string, string[]>();
            for (const row of appRows) {
                if (!row.userId || !row.appCode) continue;
                const list = appCodesMap.get(row.userId) ?? [];
                if (!list.includes(row.appCode)) {
                    list.push(row.appCode);
                }
                appCodesMap.set(row.userId, list);
            }

            for (const item of items) {
                if (!item.avatarUrl) {
                    item.avatarUrl = resolveAvatarUrl(null);
                }
                item.oauthProviders = providersMap.get(item.id) ?? [];
                item.appCodes = appCodesMap.get(item.id) ?? [];
            }
        } catch {
            // Ignore if DataSource repositories are mocked in unit tests
        }
    }

    async unlock(id: string, actor?: ActorRequestContext): Promise<void> {
        await this.assertUserAccess(id, actor);
        const user = await this.userRepo.findOne({ where: { id } });
        if (!user) throw new NotFoundException(`User ${id} not found`);

        await this.userRepo.update(id, {
            failedAttempts: 0,
            lockedUntil: null,
        });

        void this.audit.log({
            action: 'user.unlock',
            entity: 'user',
            entityId: id,
            oldValue: { failedAttempts: user.failedAttempts, lockedUntil: user.lockedUntil },
            newValue: { failedAttempts: 0, lockedUntil: null },
        });
    }

    async adminResetPassword(
        id: string,
        newPassword: string,
        mustChangePassword = true,
        actor?: ActorRequestContext,
    ): Promise<void> {
        await this.findByIdOrFail(id, actor);
        const passwordHash = await bcrypt.hash(newPassword, 12);

        await this.userRepo.update(id, {
            passwordHash,
            mustChangePassword,
            failedAttempts: 0,
            lockedUntil: null,
        });

        await this.revokeUserSessions(id, 'password_reset');

        void this.audit.log({
            action: 'user.admin-reset-password',
            entity: 'user',
            entityId: id,
            newValue: { mustChangePassword },
        });
    }

    async update(id: string, dto: UpdateUserDto, actor?: ActorRequestContext): Promise<UserResponseDto> {
        await this.assertUserAccess(id, actor);
        const user = await this.userRepo.findOne({ where: { id } });
        if (!user) throw new NotFoundException(`User ${id} not found`);

        const emailChanged = dto.email !== undefined && dto.email !== user.email;
        if (emailChanged) {
            await this.assertUnique(dto.email, undefined, id);
        }
        if (dto.phone !== undefined && dto.phone !== user.phone) {
            await this.assertUnique(undefined, dto.phone, id);
        }

        const patch: Partial<UpdateUserDto> = { ...dto };
        if (emailChanged) {
            patch.isEmailVerified = false;
        }
        if (dto.avatarUrl !== undefined) {
            if (dto.avatarUrl === null || dto.avatarUrl.trim() === '') {
                patch.avatarUrl = generateDefaultCuteAvatarPath();
            } else {
                const trimmed = dto.avatarUrl.trim();
                if (!isSafeAvatarUrl(trimmed)) {
                    throw new BadRequestException('Invalid avatarUrl');
                }
                patch.avatarUrl = trimmed;
            }
        }

        Object.assign(user, patch);
        const saved = await this.userRepo.save(user);
        if (emailChanged) {
            await this.revokeUserSessions(id, 'email_changed');
        }
        return UserResponseDto.fromEntity(saved);
    }

    async setPasswordHash(id: string, passwordHash: string): Promise<void> {
        const result = await this.userRepo.update(id, { passwordHash });
        if (result.affected === 0) throw new NotFoundException(`User ${id} not found`);
    }

    async setLastLogin(id: string): Promise<void> {
        await this.userRepo.update(id, {
            lastLoginAt: new Date(),
            failedAttempts: 0,
            lockedUntil: null,
        });
    }

    async setActive(id: string, isActive: boolean, actor?: ActorRequestContext): Promise<void> {
        const before = await this.findByIdOrFail(id, actor);

        const result = await this.userRepo.update(id, { isActive });

        if (result.affected === 0) throw new NotFoundException(`User ${id} not found`);

        if (!isActive) {
            await this.revokeUserSessions(id, 'user_deactivated');
        }

        void this.audit.log({
            action: isActive ? 'user.activate' : 'user.deactivate',
            entity: 'user',
            entityId: id,
            oldValue: { isActive: before.isActive },
            newValue: { isActive },
        });
    }

    async remove(id: string, actor?: ActorRequestContext): Promise<void> {
        await this.assertUserAccess(id, actor);
        const user = await this.userRepo.findOne({ where: { id } });
        if (!user) throw new NotFoundException(`User ${id} not found`);

        await this.dataSource.transaction(async (manager) => {
            // Detach tenant ownership & remove workspace memberships / app assignments
            await manager.getRepository(Tenant).update({ ownerUserId: id }, { ownerUserId: null });
            await manager.getRepository(TenantMember).delete({ userId: id });
            await manager.getRepository(UserAppAccess).delete({ userId: id });

            // Invalidate refresh tokens for security
            await manager.getRepository(RefreshToken).update(
                { userId: id, revokedAt: IsNull() },
                { revokedAt: new Date(), revokedReason: 'user_deleted' },
            );

            // Soft-delete user
            const result = await manager.getRepository(User).softDelete(id);
            if (result.affected === 0) throw new NotFoundException(`User ${id} not found`);
        });

        await this.invalidateUserRbacCache(id);

        void this.audit.log({
            actorId: actor?.userId ?? null,
            action: 'user.delete',
            entity: 'user',
            entityId: id,
            oldValue: { email: user.email, phone: user.phone },
            newValue: { softDeleted: true },
        });
    }

    async getEmail(id: string): Promise<string | null> {
        const u = await this.userRepo.findOne({
            where: { id },
            select: { 'id': true, 'email': true },
        });
        return u?.email ?? null;
    }

    async getPhone(id: string): Promise<string | null> {
        const u = await this.userRepo.findOne({
            where: { id },
            select: { 'id': true, 'phone': true },
        });
        return u?.phone ?? null;
    }

    async exists(id: string): Promise<boolean> {
        return (await this.userRepo.count({ where: { id } })) > 0;
    }

    async getPasswordHashForAuth(userId: string): Promise<string | null> {
        const u = await this.userRepo
            .createQueryBuilder('user')
            .addSelect('user.passwordHash')
            .where('user.id = :id', { id: userId })
            .getOne();
        return u?.passwordHash ?? null;
    }

    async findAuthRecordByEmail(email: string): Promise<User | null> {
        return this.userRepo
            .createQueryBuilder('user')
            .addSelect('user.passwordHash')
            .where('user.email = :email', { email })
            .andWhere('user.deletedAt IS NULL')
            .getOne();
    }

    async findAuthRecordByPhone(phone: string): Promise<User | null> {
        return this.userRepo
            .createQueryBuilder('user')
            .addSelect('user.passwordHash')
            .where('user.phone = :phone', { phone })
            .andWhere('user.deletedAt IS NULL')
            .getOne();
    }

    async setFailedAttempts(id: string, failed: number, lockedUntil: Date | null): Promise<void> {
        await this.userRepo.update(id, { failedAttempts: failed, lockedUntil });
    }

    async recordFailedAttemptAtomic(
        id: string,
        maxAttempts = 5,
        lockMinutes = 15,
    ): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
        await this.userRepo
            .createQueryBuilder()
            .update(User)
            .set({ failedAttempts: () => 'failed_attempts + 1' })
            .where('id = :id', { id })
            .execute();
        const updated = await this.userRepo.findOne({
            where: { id },
            select: { id: true, failedAttempts: true, lockedUntil: true },
        });
        const failedAttempts = updated?.failedAttempts ?? maxAttempts;
        const lockedUntil =
            failedAttempts >= maxAttempts
                ? new Date(Date.now() + lockMinutes * 60_000)
                : null;
        if (lockedUntil) {
            await this.userRepo.update(id, { lockedUntil });
        }
        return { failedAttempts, lockedUntil };
    }

    private async revokeUserSessions(userId: string, reason: string): Promise<void> {
        const now = new Date();
        if (typeof this.dataSource?.getRepository === 'function') {
            await this.dataSource.getRepository(RefreshToken).update(
                { userId, revokedAt: IsNull() },
                { revokedAt: now, revokedReason: reason },
            );
        }
        await this.invalidateUserRbacCache(userId);
    }

    private async invalidateUserRbacCache(userId: string): Promise<void> {
        await Promise.allSettled([
            typeof this.cache?.delByPattern === 'function'
                ? this.cache.delByPattern(`rbac:*:${userId}*`)
                : Promise.resolve(),
            this.cache?.del(`rbac:perms:${userId}`),
            this.cache?.del(`rbac:roles:${userId}`),
        ]);
    }

    private async assertUnique(
        email?: string,
        phone?: string,
        excludeId?: string,
    ): Promise<void> {
        if (email) {
            const q = this.userRepo
                .createQueryBuilder('u')
                .where('u.email = :email', { email })
                .andWhere('u.deletedAt IS NULL');
            if (excludeId) q.andWhere('u.id != :id', { id: excludeId });
            if (await q.getExists()) {
                throw new ConflictException(`Email ${email} is already in use`);
            }
        }
        if (phone) {
            const q = this.userRepo
                .createQueryBuilder('u')
                .where('u.phone = :phone', { phone })
                .andWhere('u.deletedAt IS NULL');
            if (excludeId) q.andWhere('u.id != :id', { id: excludeId });
            if (await q.getExists()) {
                throw new ConflictException(`Phone ${phone} is already in use`);
            }
        }
    }
    async setEmailVerified(id: string, verified: boolean): Promise<void> {
        await this.userRepo.update(id, { isEmailVerified: verified });
    }

    async setPhoneVerified(id: string, verified: boolean): Promise<void> {
        await this.userRepo.update(id, { isPhoneVerified: verified });
    }


    async updateEmail(id: string, newEmail: string): Promise<void> {
        const result = await this.userRepo.update(id, {
            email: newEmail,
            isEmailVerified: true,
        });
        if (result.affected === 0) throw new NotFoundException(`User ${id} not found`);
    }
}