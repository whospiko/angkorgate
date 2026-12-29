import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    NotFoundException,
    Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Tenant } from './entities/tenant.entity';
import { TenantMember, type TenantMemberRole } from './entities/tenant-member.entity';
import { User } from '../users/entities/user.entity';
import { AppSetting } from '../apps/entities/app-setting.entity';
import { AuditService } from '../audit/services/audit.service';
import {
    AddTenantMemberDto,
    CreateTenantDto,
    UpdateTenantDto,
    UpdateTenantMemberDto,
} from './dto/tenants.dto';

export interface TenantWithRole extends Tenant {
    memberRole: TenantMemberRole | 'PLATFORM_ADMIN';
    appCount?: number;
    memberCount?: number;
}

export interface TenantMemberView {
    id: string;
    tenantId: string;
    userId: string;
    role: TenantMemberRole;
    invitedByUserId: string | null;
    createdAt: Date;
    user?: {
        id: string;
        email: string | null;
        fullName: string | null;
        avatarUrl: string | null;
        isActive: boolean;
    };
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class TenantsService {
    constructor(
        @InjectRepository(Tenant)
        private readonly tenantRepo: Repository<Tenant>,
        @InjectRepository(TenantMember)
        private readonly memberRepo: Repository<TenantMember>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(AppSetting)
        private readonly appRepo: Repository<AppSetting>,
        @Optional()
        private readonly audit?: AuditService,
    ) {}

    private isPlatformAdmin(roles: string[]): boolean {
        return roles.includes('SUPER_ADMIN') || roles.includes('ADMIN');
    }

    async ensureDefaultTenant(ownerUserId?: string | null): Promise<Tenant> {
        let def = await this.tenantRepo.findOne({ where: { isDefault: true } });
        if (!def) {
            def = await this.tenantRepo.findOne({ where: { slug: 'default' } });
        }
        if (!def) {
            def = await this.tenantRepo.save(
                this.tenantRepo.create({
                    slug: 'default',
                    name: 'Default Workspace',
                    description: 'Primary platform workspace for system applications and administrators.',
                    ownerUserId: ownerUserId ?? null,
                    isDefault: true,
                    isActive: true,
                }),
            );
        } else if (!def.ownerUserId && ownerUserId) {
            def.ownerUserId = ownerUserId;
            await this.tenantRepo.save(def);
        }
        return def;
    }

    async findByRef(idOrSlug: string): Promise<Tenant | null> {
        const ref = idOrSlug.trim();
        if (!ref) return null;
        if (UUID_RE.test(ref)) {
            return this.tenantRepo.findOne({ where: { id: ref } });
        }
        return this.tenantRepo.findOne({ where: { slug: ref.toLowerCase() } });
    }

    async findByRefOrFail(idOrSlug: string): Promise<Tenant> {
        const found = await this.findByRef(idOrSlug);
        if (!found) {
            throw new NotFoundException(`Workspace "${idOrSlug}" not found`);
        }
        return found;
    }

    async listForActor(actorId: string, roles: string[]): Promise<TenantWithRole[]> {
        await this.ensureDefaultTenant();
        const isAdmin = this.isPlatformAdmin(roles);

        const memberships = await this.memberRepo.find({
            where: { userId: actorId },
        });
        const memberRoleMap = new Map<string, TenantMemberRole>(
            memberships.map((m) => [m.tenantId, m.role]),
        );

        let tenants: Tenant[];
        if (isAdmin) {
            tenants = await this.tenantRepo.find({
                order: { isDefault: 'DESC', createdAt: 'ASC' },
            });
        } else {
            const memberTenantIds = Array.from(memberRoleMap.keys());
            const qb = this.tenantRepo
                .createQueryBuilder('t')
                .where('t.ownerUserId = :uid', { uid: actorId })
                .orderBy('t.isDefault', 'DESC')
                .addOrderBy('t.createdAt', 'ASC');
            if (memberTenantIds.length > 0) {
                qb.orWhere('t.id IN (:...tids)', { tids: memberTenantIds });
            }
            tenants = await qb.getMany();
        }

        if (tenants.length === 0) {
            return [];
        }

        const tenantIds = tenants.map((t) => t.id);
        const [apps, allMembers] = await Promise.all([
            this.appRepo.find({
                where: { tenantId: In(tenantIds) },
                select: { id: true, tenantId: true },
            }),
            this.memberRepo.find({
                where: { tenantId: In(tenantIds) },
                select: { id: true, tenantId: true },
            }),
        ]);

        const appCounts = new Map<string, number>();
        for (const a of apps) {
            if (a.tenantId) appCounts.set(a.tenantId, (appCounts.get(a.tenantId) ?? 0) + 1);
        }
        const memberCounts = new Map<string, number>();
        for (const m of allMembers) {
            memberCounts.set(m.tenantId, (memberCounts.get(m.tenantId) ?? 0) + 1);
        }

        return tenants.map((t) => ({
            ...t,
            memberRole:
                t.ownerUserId === actorId
                    ? 'OWNER'
                    : memberRoleMap.get(t.id) ?? (isAdmin ? 'PLATFORM_ADMIN' : 'MEMBER'),
            appCount: appCounts.get(t.id) ?? 0,
            memberCount: memberCounts.get(t.id) ?? 0,
        }));
    }

    async create(
        dto: CreateTenantDto,
        actorId: string,
        roles: string[],
    ): Promise<TenantWithRole> {
        const slug = dto.slug.trim().toLowerCase();
        if (slug === 'all' || slug === '_global' || slug === 'global') {
            throw new BadRequestException(`Slug "${slug}" is reserved`);
        }

        const existing = await this.tenantRepo.findOne({ where: { slug } });
        if (existing) {
            throw new ConflictException(`Workspace slug "${slug}" is already taken`);
        }

        const isAdmin = this.isPlatformAdmin(roles);
        const ownerUserId =
            isAdmin && dto.ownerUserId ? dto.ownerUserId : actorId;

        const ownerExists = await this.userRepo.findOne({
            where: { id: ownerUserId },
            select: { id: true },
        });
        if (!ownerExists) {
            throw new NotFoundException(`Owner user ${ownerUserId} not found`);
        }

        const created = await this.tenantRepo.save(
            this.tenantRepo.create({
                slug,
                name: dto.name.trim(),
                description: dto.description?.trim() || null,
                ownerUserId,
                isDefault: false,
                isActive: true,
                allowSelfRegistration: dto.allowSelfRegistration ?? null,
                requireEmailVerification: dto.requireEmailVerification ?? null,
            }),
        );

        await this.memberRepo.save(
            this.memberRepo.create({
                tenantId: created.id,
                userId: ownerUserId,
                role: 'OWNER',
                invitedByUserId: actorId,
            }),
        );

        void this.audit?.log({
            actorId,
            action: 'tenant.create',
            entity: 'tenant',
            entityId: created.id,
            newValue: { slug: created.slug, name: created.name, ownerUserId },
        });

        return {
            ...created,
            memberRole: ownerUserId === actorId ? 'OWNER' : 'PLATFORM_ADMIN',
            appCount: 0,
            memberCount: 1,
        };
    }

    async assertTenantAdmin(
        tenant: Tenant,
        actorId: string,
        roles: string[],
        requireOwner = false,
    ): Promise<TenantMemberRole | 'PLATFORM_ADMIN'> {
        if (this.isPlatformAdmin(roles)) {
            return 'PLATFORM_ADMIN';
        }
        if (tenant.ownerUserId === actorId) {
            return 'OWNER';
        }
        const member = await this.memberRepo.findOne({
            where: { tenantId: tenant.id, userId: actorId },
        });
        if (!member) {
            throw new ForbiddenException('You do not have access to this workspace');
        }
        if (requireOwner && member.role !== 'OWNER') {
            throw new ForbiddenException('Only the workspace owner can perform this action');
        }
        if (!requireOwner && member.role !== 'OWNER' && member.role !== 'ADMIN') {
            throw new ForbiddenException('Workspace admin or owner privileges required');
        }
        return member.role;
    }

    async assertTenantMemberOrOwner(
        tenant: Tenant,
        actorId: string,
        roles: string[],
    ): Promise<TenantMemberRole | 'PLATFORM_ADMIN'> {
        if (this.isPlatformAdmin(roles)) {
            return 'PLATFORM_ADMIN';
        }
        if (tenant.ownerUserId === actorId) {
            return 'OWNER';
        }
        const member = await this.memberRepo.findOne({
            where: { tenantId: tenant.id, userId: actorId },
        });
        if (!member) {
            throw new ForbiddenException('You are not a member of this workspace');
        }
        return member.role;
    }

    async update(
        idOrSlug: string,
        dto: UpdateTenantDto,
        actorId: string,
        roles: string[],
    ): Promise<Tenant> {
        const tenant = await this.findByRefOrFail(idOrSlug);
        await this.assertTenantAdmin(tenant, actorId, roles, false);

        if (tenant.isDefault && dto.isActive === false) {
            throw new BadRequestException('Default workspace cannot be deactivated');
        }

        const oldValue = { name: tenant.name, isActive: tenant.isActive };
        Object.assign(tenant, {
            ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
            ...(dto.description !== undefined
                ? { description: dto.description?.trim() || null }
                : {}),
            ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
            ...(dto.allowSelfRegistration !== undefined
                ? { allowSelfRegistration: dto.allowSelfRegistration }
                : {}),
            ...(dto.requireEmailVerification !== undefined
                ? { requireEmailVerification: dto.requireEmailVerification }
                : {}),
        });
        const saved = await this.tenantRepo.save(tenant);

        void this.audit?.log({
            actorId,
            action: 'tenant.update',
            entity: 'tenant',
            entityId: saved.id,
            oldValue,
            newValue: dto as unknown as Record<string, unknown>,
        });

        return saved;
    }

    async remove(idOrSlug: string, actorId: string, roles: string[]): Promise<{ deleted: true }> {
        const tenant = await this.findByRefOrFail(idOrSlug);
        await this.assertTenantAdmin(tenant, actorId, roles, true);

        if (tenant.isDefault) {
            throw new BadRequestException('Default workspace cannot be deleted');
        }

        await this.tenantRepo.delete(tenant.id);

        void this.audit?.log({
            actorId,
            action: 'tenant.delete',
            entity: 'tenant',
            entityId: tenant.id,
            oldValue: { slug: tenant.slug, name: tenant.name },
        });

        return { deleted: true };
    }

    async listMembers(
        idOrSlug: string,
        actorId: string,
        roles: string[],
    ): Promise<TenantMemberView[]> {
        const tenant = await this.findByRefOrFail(idOrSlug);
        const actorMemberRole = await this.assertTenantMemberOrOwner(tenant, actorId, roles);
        const canViewAll =
            this.isPlatformAdmin(roles) ||
            actorMemberRole === 'OWNER' ||
            actorMemberRole === 'ADMIN' ||
            (!tenant.isDefault && actorMemberRole === 'DEVELOPER');

        const members = await this.memberRepo.find({
            where: canViewAll ? { tenantId: tenant.id } : { tenantId: tenant.id, userId: actorId },
            relations: { user: true },
            order: { createdAt: 'ASC' },
        });

        return members
            .filter((m) => Boolean(m.user))
            .map((m) => ({
                id: m.id,
                tenantId: m.tenantId,
                userId: m.userId,
                role: m.role,
                invitedByUserId: m.invitedByUserId ?? null,
                createdAt: m.createdAt,
                user: m.user
                    ? {
                          id: m.user.id,
                          email: m.user.email,
                          fullName: m.user.fullName ?? null,
                          avatarUrl: m.user.avatarUrl ?? null,
                          isActive: m.user.isActive,
                      }
                    : undefined,
            }));
    }

    async addMember(
        idOrSlug: string,
        dto: AddTenantMemberDto,
        actorId: string,
        roles: string[],
    ): Promise<TenantMemberView> {
        const tenant = await this.findByRefOrFail(idOrSlug);
        const actorRole = await this.assertTenantAdmin(tenant, actorId, roles, false);
        const isActorOwnerOrPlatform = actorRole === 'OWNER' || actorRole === 'PLATFORM_ADMIN';

        if (!dto.userId && !dto.email) {
            throw new BadRequestException('Either userId or email is required');
        }

        const user = dto.userId
            ? await this.userRepo.findOne({ where: { id: dto.userId } })
            : await this.userRepo.findOne({ where: { email: dto.email!.trim().toLowerCase() } });

        if (!user) {
            throw new NotFoundException('Target user account not found');
        }

        let existing = await this.memberRepo.findOne({
            where: { tenantId: tenant.id, userId: user.id },
        });

        const nextRole: TenantMemberRole = dto.role ?? 'DEVELOPER';
        if (tenant.ownerUserId === user.id && nextRole !== 'OWNER') {
            throw new BadRequestException('Primary workspace owner must keep OWNER role');
        }
        if ((nextRole === 'OWNER' || nextRole === 'ADMIN') && !isActorOwnerOrPlatform) {
            throw new ForbiddenException(
                'Only the workspace owner or platform admin can assign OWNER or ADMIN roles',
            );
        }
        if (
            existing &&
            (existing.role === 'OWNER' || existing.role === 'ADMIN') &&
            !isActorOwnerOrPlatform
        ) {
            throw new ForbiddenException(
                'Only the workspace owner or platform admin can modify OWNER or ADMIN members',
            );
        }
        if (existing) {
            existing.role = nextRole;
            existing = await this.memberRepo.save(existing);
        } else {
            existing = await this.memberRepo.save(
                this.memberRepo.create({
                    tenantId: tenant.id,
                    userId: user.id,
                    role: nextRole,
                    invitedByUserId: actorId,
                }),
            );
        }

        void this.audit?.log({
            actorId,
            action: 'tenant.member.upsert',
            entity: 'tenant_member',
            entityId: existing.id,
            newValue: { tenantId: tenant.id, userId: user.id, role: nextRole },
        });

        return {
            id: existing.id,
            tenantId: existing.tenantId,
            userId: existing.userId,
            role: existing.role,
            invitedByUserId: existing.invitedByUserId ?? null,
            createdAt: existing.createdAt,
            user: {
                id: user.id,
                email: user.email,
                fullName: user.fullName ?? null,
                avatarUrl: user.avatarUrl ?? null,
                isActive: user.isActive,
            },
        };
    }

    async updateMemberRole(
        idOrSlug: string,
        memberUserId: string,
        dto: UpdateTenantMemberDto,
        actorId: string,
        roles: string[],
    ): Promise<TenantMember> {
        const tenant = await this.findByRefOrFail(idOrSlug);
        const actorRole = await this.assertTenantAdmin(tenant, actorId, roles, false);
        const isActorOwnerOrPlatform = actorRole === 'OWNER' || actorRole === 'PLATFORM_ADMIN';

        if (tenant.ownerUserId === memberUserId && dto.role !== 'OWNER') {
            throw new BadRequestException('Primary workspace owner must keep OWNER role');
        }

        const member = await this.memberRepo.findOne({
            where: { tenantId: tenant.id, userId: memberUserId },
        });
        if (!member) {
            throw new NotFoundException('Workspace member not found');
        }

        if (
            (dto.role === 'OWNER' ||
                dto.role === 'ADMIN' ||
                member.role === 'OWNER' ||
                member.role === 'ADMIN') &&
            !isActorOwnerOrPlatform
        ) {
            throw new ForbiddenException(
                'Only the workspace owner or platform admin can assign or modify OWNER or ADMIN roles',
            );
        }

        member.role = dto.role;
        return this.memberRepo.save(member);
    }

    async removeMember(
        idOrSlug: string,
        memberUserId: string,
        actorId: string,
        roles: string[],
    ): Promise<{ deleted: true }> {
        const tenant = await this.findByRefOrFail(idOrSlug);
        const actorRole = await this.assertTenantAdmin(tenant, actorId, roles, false);
        const isActorOwnerOrPlatform = actorRole === 'OWNER' || actorRole === 'PLATFORM_ADMIN';

        if (tenant.ownerUserId === memberUserId) {
            throw new BadRequestException('Cannot remove primary workspace owner');
        }

        const member = await this.memberRepo.findOne({
            where: { tenantId: tenant.id, userId: memberUserId },
        });
        if (
            member &&
            (member.role === 'OWNER' || member.role === 'ADMIN') &&
            !isActorOwnerOrPlatform
        ) {
            throw new ForbiddenException(
                'Only the workspace owner or platform admin can remove OWNER or ADMIN members',
            );
        }

        await this.memberRepo.delete({ tenantId: tenant.id, userId: memberUserId });

        void this.audit?.log({
            actorId,
            action: 'tenant.member.remove',
            entity: 'tenant_member',
            entityId: memberUserId,
            oldValue: { tenantId: tenant.id, userId: memberUserId },
        });

        return { deleted: true };
    }

    /** Idempotently enrolls a user into a tenant workspace (used on user create, invite, register). */
    async ensureMembership(
        tenantId: string,
        userId: string,
        role: TenantMemberRole = 'MEMBER',
        invitedByUserId?: string | null,
    ): Promise<void> {
        const exists = await this.memberRepo.findOne({ where: { tenantId, userId } });
        if (!exists) {
            await this.memberRepo.save(
                this.memberRepo.create({
                    tenantId,
                    userId,
                    role,
                    invitedByUserId: invitedByUserId ?? null,
                }),
            );
        }
    }

    /** Removes a user's membership row from a workspace without touching workspace ownership checks elsewhere. */
    async removeMembership(tenantId: string, userId: string): Promise<void> {
        await this.memberRepo.delete({ tenantId, userId });
    }
}
