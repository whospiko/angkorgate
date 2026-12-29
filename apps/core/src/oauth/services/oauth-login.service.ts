import { ForbiddenException, Injectable, Logger, Optional } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { OauthAccount } from '../entities/oauth-account.entity';
import { OauthProfile } from '../interfaces/oauth-profile.interface';
import { UsersService } from '../../users/services/users.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { AuthService } from '../../auth/services/auth.service';
import { MfaService } from '../../auth/services/mfa.service';
import { AuditService } from '../../audit/services/audit.service';
import { TelegramAlertService } from '../../system/services/telegram-alert.service';
import { generateSecureToken } from '../../common/utils/crypto.util';
import { TenantsService } from '../../tenants/tenants.service';

export interface OauthLoginResult {
    userId: string;
    created: boolean;
    accountLinked: boolean;
}

@Injectable()
export class OauthLoginService {
    private readonly logger = new Logger(OauthLoginService.name);

    constructor(
        @InjectRepository(OauthAccount)
        private readonly accountsRepo: Repository<OauthAccount>,
        private readonly users: UsersService,
        private readonly rbac: RbacService,
        private readonly audit: AuditService,
        private readonly auth: AuthService,
        @Optional() private readonly telegramAlerts?: TelegramAlertService,
        @Optional() private readonly tenantsService?: TenantsService,
        @Optional() private readonly mfa?: MfaService,
    ) { }

    /**
     * Main flow:
     *  1. Look up oauth_accounts by (provider, providerUserId)
     *     → found: log them in (update last_login_at)
     *  2. Not found → look up users by email
     *     → found: link account to existing user (if allowed by policy)
     *     → not found: auto-create user + GUEST role
     *  3. Return AuthResponseDto (same shape as /auth/login)
     */
    async loginWithProfile(
        profile: OauthProfile,
        ctx: { ip?: string; userAgent?: string },
        appCode?: string | null,
    ): Promise<{ tokens: unknown; userId: string }> {
        // 1. Existing oauth link
        const existing = await this.accountsRepo.findOne({
            where: {
                provider: profile.provider,
                providerUserId: profile.providerUserId,
            },
        });

        if (existing) {
            const user = await this.users.findById(existing.userId);
            if (user) {
                await this.accountsRepo.update(existing.id, { lastLoginAt: new Date() });
                if (!user.isActive) {
                    this.telegramAlerts?.notifyLogin({
                        outcome: 'failure',
                        method: 'OAuth Social',
                        provider: profile.provider,
                        identifier: user.email ?? profile.email ?? profile.username ?? existing.userId,
                        userId: user.id,
                        reason: 'Account disabled',
                        ipAddress: ctx.ip ?? null,
                        userAgent: ctx.userAgent ?? null,
                    });
                    throw new ForbiddenException('Account disabled');
                }
                if (this.mfa && (await this.mfa.isEnabled(user.id))) {
                    this.telegramAlerts?.notifyLogin({
                        outcome: 'failure',
                        method: 'OAuth Social',
                        provider: profile.provider,
                        identifier: user.email ?? profile.email ?? profile.username ?? user.id,
                        userId: user.id,
                        reason: 'MFA required',
                        ipAddress: ctx.ip ?? null,
                        userAgent: ctx.userAgent ?? null,
                    });
                    throw new ForbiddenException(
                        'Multi-factor authentication is enabled on this account. Please sign in with your password and MFA code.',
                    );
                }

                void this.audit.log({
                    actorId: user.id,
                    action: `auth.oauth.${profile.provider}.login`,
                    entity: 'user',
                    entityId: user.id,
                    ipAddress: ctx.ip ?? null,
                });
                this.telegramAlerts?.notifyLogin({
                    outcome: 'success',
                    method: 'OAuth Social',
                    provider: profile.provider,
                    identifier: user.email ?? profile.email ?? profile.username ?? user.id,
                    userId: user.id,
                    ipAddress: ctx.ip ?? null,
                    userAgent: ctx.userAgent ?? null,
                });

                const tokens = await this.auth.issueTokensForUser(user.id, user.email, user.phone, ctx);
                return { tokens, userId: user.id };
            }
            // Linked user was soft-deleted: remove stale oauth_accounts row and re-provision
            await this.accountsRepo.delete(existing.id);
        }

        // 2. Existing user by email?
        if (profile.email) {
            const user = await this.users.findByEmail(profile.email);
            if (user) {
                if (!user.isActive) {
                    this.telegramAlerts?.notifyLogin({
                        outcome: 'failure',
                        method: 'OAuth Social',
                        provider: profile.provider,
                        identifier: user.email ?? profile.email ?? user.id,
                        userId: user.id,
                        reason: 'Account disabled',
                        ipAddress: ctx.ip ?? null,
                        userAgent: ctx.userAgent ?? null,
                    });
                    throw new ForbiddenException('Account disabled');
                }
                if (profile.emailVerified !== true) {
                    this.telegramAlerts?.notifyLogin({
                        outcome: 'failure',
                        method: 'OAuth Social',
                        provider: profile.provider,
                        identifier: user.email ?? profile.email ?? user.id,
                        userId: user.id,
                        reason: 'Unverified OAuth email auto-link blocked',
                        ipAddress: ctx.ip ?? null,
                        userAgent: ctx.userAgent ?? null,
                    });
                    throw new ForbiddenException(
                        'Cannot auto-link account because the OAuth provider has not verified this email address.',
                    );
                }
                if (this.mfa && (await this.mfa.isEnabled(user.id))) {
                    this.telegramAlerts?.notifyLogin({
                        outcome: 'failure',
                        method: 'OAuth Social',
                        provider: profile.provider,
                        identifier: user.email ?? profile.email ?? user.id,
                        userId: user.id,
                        reason: 'MFA required',
                        ipAddress: ctx.ip ?? null,
                        userAgent: ctx.userAgent ?? null,
                    });
                    throw new ForbiddenException(
                        'Multi-factor authentication is enabled on this account. Please sign in with your password and MFA code.',
                    );
                }
                await this.linkAccount(user.id, profile);

                void this.audit.log({
                    actorId: user.id,
                    action: `auth.oauth.${profile.provider}.linked`,
                    entity: 'user',
                    entityId: user.id,
                    ipAddress: ctx.ip ?? null,
                });
                this.telegramAlerts?.notifyLogin({
                    outcome: 'success',
                    method: 'OAuth Social',
                    provider: profile.provider,
                    identifier: user.email ?? profile.email ?? user.id,
                    userId: user.id,
                    ipAddress: ctx.ip ?? null,
                    userAgent: ctx.userAgent ?? null,
                });

                const tokens = await this.auth.issueTokensForUser(
                    user.id,
                    user.email,
                    user.phone,
                    ctx,
                );
                return { tokens, userId: user.id };
            }
        }

        // 3. Create user + link
        const created = await this.createUserWithProfile(profile, ctx, appCode);
        return created;
    }

    /** Called by /auth/oauth/:provider/link for an already-logged-in user. */
    async linkToCurrentUser(
        userId: string,
        profile: OauthProfile,
    ): Promise<OauthAccount> {
        const existing = await this.accountsRepo.findOne({
            where: {
                provider: profile.provider,
                providerUserId: profile.providerUserId,
            },
        });
        if (existing && existing.userId !== userId) {
            throw new ForbiddenException('This provider account is already linked to another user');
        }
        return this.linkAccount(userId, profile);
    }

    /** Internal Helper Methods */

    private async linkAccount(
        userId: string,
        profile: OauthProfile,
    ): Promise<OauthAccount> {
        const existing = await this.accountsRepo.findOne({
            where: { provider: profile.provider, userId },
        });
        if (existing) {
            // Update email/avatar if changed
            existing.email = profile.email ?? existing.email;
            existing.rawProfile = profile.raw;
            existing.lastLoginAt = new Date();
            return this.accountsRepo.save(existing);
        }
        return this.accountsRepo.save(
            this.accountsRepo.create({
                userId,
                provider: profile.provider,
                providerUserId: profile.providerUserId,
                email: profile.email,
                emailVerifiedAt: profile.emailVerified ? new Date() : null,
                rawProfile: profile.raw,
                lastLoginAt: new Date(),
            }),
        );
    }

    private async createUserWithProfile(
        profile: OauthProfile,
        ctx: { ip?: string; userAgent?: string },
        appCode?: string | null,
    ): Promise<{ tokens: unknown; userId: string }> {
        const allowEmailLess = profile.provider === 'telegram';
        if (!profile.email && !allowEmailLess) {
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: 'OAuth Social',
                provider: profile.provider,
                identifier: profile.username ?? profile.providerUserId,
                reason: 'Provider did not return an email address',
                ipAddress: ctx.ip ?? null,
                userAgent: ctx.userAgent ?? null,
            });
            throw new ForbiddenException(
                `Provider '${profile.provider}' did not return an email. Cannot auto-create account.`,
            );
        }

        const authWithPolicy = this.auth as AuthService & {
            resolveRegistrationPolicy?: AuthService['resolveRegistrationPolicy'];
            enrollRegisteredUser?: AuthService['enrollRegisteredUser'];
        };
        const policy =
            typeof authWithPolicy.resolveRegistrationPolicy === 'function'
                ? await authWithPolicy.resolveRegistrationPolicy(appCode ?? null)
                : {
                      app: null,
                      registrationEnabled: true,
                      emailVerificationRequired: true,
                      roles: ['GUEST'],
                      autoAssignOnRegister: true,
                  };

        if (!policy.registrationEnabled) {
            throw new ForbiddenException(
                policy.app
                    ? `Self-registration is disabled for "${policy.app.name}".`
                    : 'Self-registration is currently disabled.',
            );
        }

        // Create user (no password — they'll use OAuth)
        // Store a non-bcrypt marker containing "hash" so UsersService passes it through without hashing
        // and StepUpService knows this account has no local password.
        const randomPasswordHash = `oauth_no_password_hash_${generateSecureToken(24)}`;

        const fullName =
            profile.fullName?.trim() ||
            [profile.firstName, profile.lastName].filter(Boolean).join(' ').trim() ||
            undefined;

        const user = await this.users.create({
            email: profile.email ?? undefined,
            fullName,
            password: randomPasswordHash,
            isEmailVerified: profile.emailVerified,
            ...(profile.avatarUrl ? { avatarUrl: profile.avatarUrl } : {}),
        });

        const rolesToAssign = policy.roles.length > 0 ? policy.roles : ['GUEST'];
        if (typeof authWithPolicy.enrollRegisteredUser === 'function') {
            await authWithPolicy.enrollRegisteredUser(
                user.id,
                policy.app && policy.autoAssignOnRegister ? policy.app.appCode : null,
                rolesToAssign,
            );
        } else {
            await this.rbac.assignRoleToUser(user.id, 'GUEST', user.id);
        }
        await this.linkAccount(user.id, profile);

        if (policy.app?.tenantId) {
            if (typeof this.users.setPrimaryTenant === 'function') {
                await this.users.setPrimaryTenant(user.id, policy.app.tenantId);
            }
            if (this.tenantsService) {
                await this.tenantsService.ensureMembership(
                    policy.app.tenantId,
                    user.id,
                    'MEMBER',
                    user.id,
                );
            }
        }

        void this.audit.log({
            actorId: user.id,
            action: `auth.oauth.${profile.provider}.register`,
            entity: 'user',
            entityId: user.id,
            newValue: {
                email: profile.email,
                username: profile.username ?? null,
                provider: profile.provider,
            },
            ipAddress: ctx.ip ?? null,
        });
        this.telegramAlerts?.notifyLogin({
            outcome: 'success',
            method: 'OAuth Social (New Account)',
            provider: profile.provider,
            identifier: profile.email ?? profile.username ?? user.id,
            userId: user.id,
            ipAddress: ctx.ip ?? null,
            userAgent: ctx.userAgent ?? null,
        });

        const tokens = await this.auth.issueTokensForUser(
            user.id,
            user.email,
            user.phone,
            ctx,
        );
        return { tokens, userId: user.id };
    }
}