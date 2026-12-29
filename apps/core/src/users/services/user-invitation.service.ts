import {
    BadRequestException,
    ConflictException,
    ForbiddenException,
    Injectable,
    Optional,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import * as bcrypt from 'bcrypt';
import { DataSource, IsNull, Repository } from 'typeorm';
import { AuditService } from '../../audit/services/audit.service';
import { UserInvitationToken } from '../../auth/entities/user-invitation-token.entity';
import { inviteUserTemplate } from '../../auth/templates/invite-user.template';
import { generateSecureToken, hashSha256 } from '../../common/utils/crypto.util';
import { MailService } from '../../notifications/services/mail.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { RuntimeConfigService } from '../../system/services/runtime-config.service';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { generateDefaultCuteAvatarPath } from '../../common/utils/cute-avatar.util';
import type { ActorRequestContext } from '../../tenants/decorators/actor-scope.decorator';
import { TenantScopeService } from '../../tenants/tenant-scope.service';
import { TenantsService } from '../../tenants/tenants.service';
import { InviteUserDto } from '../dto/invite-user.dto';
import { UserResponseDto } from '../dto/user-response.dto';
import { User } from '../entities/user.entity';

const DEFAULT_INVITE_EXPIRY_HOURS = 72;
const BCRYPT_ROUNDS = 12;

export interface InviteUserResult {
    user: UserResponseDto;
    expiresAt: Date;
    message: string;
}

export interface AcceptInviteResult {
    message: string;
    email: string;
}

@Injectable()
export class UserInvitationService {
    constructor(
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
        @InjectRepository(UserInvitationToken)
        private readonly inviteRepo: Repository<UserInvitationToken>,
        private readonly rbacService: RbacService,
        private readonly mail: MailService,
        private readonly audit: AuditService,
        private readonly config: ConfigService,
        private readonly dataSource: DataSource,
        @Optional() private readonly runtimeConfig?: RuntimeConfigService,
        @Optional() private readonly appAccess?: UserAppAccessService,
        @Optional() private readonly tenantScope?: TenantScopeService,
        @Optional() private readonly tenantsService?: TenantsService,
    ) {}

    async inviteUser(
        dto: InviteUserDto,
        invitedById?: string | null,
        ipAddress?: string | null,
        actor?: ActorRequestContext,
    ): Promise<InviteUserResult> {
        const scope = actor && this.tenantScope
            ? await this.tenantScope.resolveScope(actor)
            : null;

        if (dto.roles && dto.roles.length > 0 && actor) {
            if (actor.apiKey) {
                const keyHasRoleWrite = Boolean(actor.apiKey.permissions?.includes('role:write'));
                const ownerHasRoleWrite = actor.userId
                    ? await this.rbacService.hasPermission(actor.userId, 'role:write')
                    : false;
                if (!keyHasRoleWrite || (actor.userId && !ownerHasRoleWrite)) {
                    throw new ForbiddenException(
                        'Missing role:write permission to assign roles during invitation',
                    );
                }
            } else if (actor.userId && (!scope || !scope.isPlatformAdmin)) {
                const isActorPlatformAdmin = Boolean(
                    actor.roles?.includes('SUPER_ADMIN') || actor.roles?.includes('ADMIN'),
                );
                if (!isActorPlatformAdmin) {
                    const canAssignRoles = await this.rbacService.hasPermission(
                        actor.userId,
                        'role:write',
                    );
                    if (!canAssignRoles) {
                        throw new ForbiddenException(
                            'Missing role:write permission to assign roles during invitation',
                        );
                    }
                }
            }
        }

        if (scope && this.tenantScope) {
            if (dto.roles && dto.roles.length > 0) {
                this.tenantScope.assertRoleAssignableByActor(scope, dto.roles);
            }
            if (dto.appCodes && dto.appCodes.length > 0) {
                for (const code of dto.appCodes) {
                    this.tenantScope.assertAppCodeWritable(scope, code);
                }
            }
        }

        if (dto.appCodes && dto.appCodes.length > 0 && this.appAccess) {
            await this.appAccess.validateAppCodes(dto.appCodes);
        }

        const email = dto.email.trim().toLowerCase();
        const expiresInHours = dto.expiresInHours ?? DEFAULT_INVITE_EXPIRY_HOURS;
        const resolvedTenantId =
            scope && this.tenantScope
                ? this.tenantScope.resolveUserProvisioningTenantId(scope)
                : null;

        const existing = await this.userRepo
            .createQueryBuilder('u')
            .where('u.email = :email', { email })
            .andWhere('u.deletedAt IS NULL')
            .getOne();

        if (existing && (existing.isActive || existing.isEmailVerified || existing.lastLoginAt)) {
            throw new ConflictException(`User with email ${email} already exists`);
        }

        let user: User;
        if (existing) {
            if (scope && this.tenantScope) {
                await this.tenantScope.assertUserManageAccess(scope, existing.id);
            }
            user = existing;
        } else {
            const placeholderHash = await bcrypt.hash(generateSecureToken(32), 10);
            user = await this.userRepo.save(
                this.userRepo.create({
                    email,
                    phone: null,
                    avatarUrl: generateDefaultCuteAvatarPath(),
                    passwordHash: placeholderHash,
                    isActive: false,
                    isEmailVerified: false,
                    isPhoneVerified: false,
                    mustChangePassword: false,
                    primaryTenantId: resolvedTenantId,
                    createdByUserId: invitedById ?? scope?.userId ?? null,
                }),
            );
        }

        if (resolvedTenantId && this.tenantsService) {
            await this.tenantsService.ensureMembership(
                resolvedTenantId,
                user.id,
                'MEMBER',
                invitedById ?? scope?.userId ?? null,
            );
        }

        if (dto.roles && dto.roles.length > 0) {
            await this.rbacService.replaceUserRoles(
                user.id,
                dto.roles,
                invitedById ?? undefined,
            );
        }

        if (dto.appCodes && dto.appCodes.length > 0 && this.appAccess) {
            await this.appAccess.setUserApps(
                user.id,
                dto.appCodes,
                invitedById ?? null,
            );
        }

        // Invalidate any prior unused invitation tokens for this user
        await this.inviteRepo.update(
            { userId: user.id, usedAt: IsNull() },
            { usedAt: new Date() },
        );

        const rawToken = generateSecureToken(32);
        const tokenHash = hashSha256(rawToken);
        const expiresAt = new Date(Date.now() + expiresInHours * 3600_000);

        await this.inviteRepo.save(
            this.inviteRepo.create({
                userId: user.id,
                email,
                tokenHash,
                expiresAt,
                invitedById: invitedById ?? null,
                ipAddress: ipAddress ?? null,
            }),
        );

        const baseUrl = this.resolveConsoleBaseUrl();
        const inviteUrl = `${baseUrl}/auth/accept-invite?token=${encodeURIComponent(rawToken)}`;

        const tpl = inviteUserTemplate({
            email,
            inviteUrl,
            expiresInHours,
        });

        await this.mail.send({
            to: email,
            subject: tpl.subject,
            html: tpl.html,
            text: tpl.text,
        });

        void this.audit.log({
            actorId: invitedById ?? undefined,
            action: 'user.invite',
            entity: 'user',
            entityId: user.id,
            newValue: { email, roles: dto.roles ?? [], appCodes: dto.appCodes ?? [], expiresAt },
            ipAddress: ipAddress ?? null,
        });

        const responseUser = UserResponseDto.fromEntity(user);
        responseUser.roles = await this.rbacService.getUserRoleCodes(user.id);

        return {
            user: responseUser,
            expiresAt,
            message: 'Invitation sent successfully',
        };
    }

    async acceptInvite(
        token: string,
        password: string,
        ipAddress?: string | null,
    ): Promise<AcceptInviteResult> {
        const tokenHash = hashSha256(token);
        const record = await this.inviteRepo.findOne({ where: { tokenHash } });

        if (!record) throw new BadRequestException('Invalid invitation token');
        if (record.usedAt) throw new BadRequestException('Invitation token already used');
        if (record.expiresAt < new Date()) throw new BadRequestException('Invitation token expired');

        const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        const now = new Date();

        await this.dataSource.transaction(async (manager) => {
            await manager.getRepository(User).update(record.userId, {
                passwordHash,
                isActive: true,
                isEmailVerified: true,
                mustChangePassword: false,
                failedAttempts: 0,
                lockedUntil: null,
            });

            await manager.getRepository(UserInvitationToken).update(
                { userId: record.userId, usedAt: IsNull() },
                { usedAt: now },
            );
        });

        void this.audit.log({
            actorId: record.userId,
            action: 'auth.invite.accepted',
            entity: 'user',
            entityId: record.userId,
            ipAddress: ipAddress ?? null,
        });

        return {
            message: 'Account activated successfully. You can now sign in.',
            email: record.email,
        };
    }

    private resolveConsoleBaseUrl(): string {
        const raw =
            this.runtimeConfig?.get('APP_WEB_URL') ??
            this.config.get<string>('APP_WEB_URL') ??
            this.config.get<string>('CONSOLE_URL') ??
            'http://localhost:4000';
        return raw.replace(/\/+$/, '');
    }
}
