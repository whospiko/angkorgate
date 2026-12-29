import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
    UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { In, IsNull, Repository } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { randomUUID } from 'crypto';
import { generateNumericOtp, generateSecureToken, hashSha256 } from '../../common/utils/crypto.util';

import { UsersService } from '../../users/services/users.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { RefreshToken } from '../entities/refresh-token.entity';
import { LoginAttempt } from '../entities/login-attempt.entity';
import { LoginDto } from '../dto/login.dto';
import { AuthResponseDto, LoginResponseDto, MfaChallengeDto } from '../dto/auth-response.dto';
import { SessionResponseDto } from '../dto/session-response.dto';
import { JwtPayload } from '../interfaces/jwt-payload.interface';
import { EmailVerificationToken } from '../entities/email-verification-token.entity';
import { PasswordResetToken } from '../entities/password-reset-token.entity';
import { MailService } from '../../notifications/services/mail.service';
import { resetPasswordTemplate } from '../templates/reset-password.template';
import { verifyEmailTemplate } from '../templates/verify-email.template';
import { RegisterCustomerDto } from '../dto/register-customer.dto';
import { AuditService } from '../../audit/services/audit.service';
import { UserPasskey } from '../entities/user-passkey.entity';
import { UserProfileDto } from '../dto/user-profile.dto';
import { UpdateProfileDto } from '../dto/update-profile.dto';

import { MfaService } from './mfa.service';
import { RuntimeConfigService } from '../../system/services/runtime-config.service';
import { TelegramAlertService } from '../../system/services/telegram-alert.service';
import { CacheService } from '../../cache/cache.service';
import { AppSetting } from '../../apps/entities/app-setting.entity';
import { SystemConfig } from '../../system/entities/system-config.entity';
import { Role } from '../../rbac/entities/role.entity';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { TenantsService } from '../../tenants/tenants.service';
import { Tenant } from '../../tenants/entities/tenant.entity';
import { parseUserAgent } from '../utils/user-agent.util';
import {
    buildCuteAvatarPath,
    generateDefaultCuteAvatarPath,
    isSafeAvatarUrl,
    resolveAvatarUrl,
} from '../../common/utils/cute-avatar.util';

export interface RefreshTokenFamilyState {
    familyId: string;
    userId: string;
    currentTokenHash: string;
    revoked: boolean;
    revokedReason?: string;
    revokedAt?: string;
    lastActiveAt: string;
}


const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const BCRYPT_ROUNDS = 12;

const EMAIL_VERIFY_TTL_HOURS = 24;
const PASSWORD_RESET_TTL_MINUTES = 30;
const RESEND_COOLDOWN_SECONDS = 60;

const MFA_PENDING_TTL_SECONDS = 300; // 5 minutes

@Injectable()
export class AuthService {

    private readonly logger = new Logger(AuthService.name);

    constructor(
        private readonly users: UsersService,
        private readonly rbac: RbacService,
        private readonly jwt: JwtService,
        private readonly config: ConfigService,
        @InjectRepository(RefreshToken)
        private readonly refreshRepo: Repository<RefreshToken>,
        @InjectRepository(LoginAttempt)
        private readonly attemptRepo: Repository<LoginAttempt>,
        private readonly audit: AuditService,
        @InjectRepository(EmailVerificationToken)
        private readonly evtRepo: Repository<EmailVerificationToken>,
        @InjectRepository(PasswordResetToken)
        private readonly prtRepo: Repository<PasswordResetToken>,
        private readonly mail: MailService,
        private readonly mfa: MfaService,
        @InjectRepository(UserPasskey)
        private readonly passkeyRepo: Repository<UserPasskey>,
        @Optional() private readonly runtimeConfig?: RuntimeConfigService,
        @Optional() private readonly cache?: CacheService,
        @Optional() private readonly telegramAlerts?: TelegramAlertService,
        @Optional()
        @InjectRepository(AppSetting)
        private readonly appRepo?: Repository<AppSetting>,
        @Optional()
        @InjectRepository(SystemConfig)
        private readonly systemConfigRepo?: Repository<SystemConfig>,
        @Optional()
        @InjectRepository(Role)
        private readonly roleRepo?: Repository<Role>,
        @Optional()
        private readonly appAccess?: UserAppAccessService,
        @Optional()
        private readonly tenantsService?: TenantsService,
    ) { }

    async hashPassword(plain: string): Promise<string> {
        return bcrypt.hash(plain, BCRYPT_ROUNDS);
    }

    async recordLoginAttempt(
        identifier: string,
        success: boolean,
        userId: string | null,
        reason?: string,
        ctx: LoginContext = {},
    ): Promise<void> {
        await this.attemptRepo.save(
            this.attemptRepo.create({
                userId,
                emailPhone: identifier,
                success,
                ipAddress: ctx.ip ?? null,
                userAgent: ctx.userAgent ?? null,
            }),
        );
        this.telegramAlerts?.notifyLogin({
            outcome: success ? 'success' : 'failure',
            method: 'Password',
            identifier,
            userId,
            reason,
            ipAddress: ctx.ip ?? null,
            userAgent: ctx.userAgent ?? null,
        });
    }

    async recordFailedLoginAttempt(
        user: { id: string; failedAttempts?: number | null },
        identifier: string,
        reason: string,
        ctx: LoginContext = {},
    ): Promise<{ failedAttempts: number; lockedUntil: Date | null }> {
        const result =
            typeof this.users.recordFailedAttemptAtomic === 'function'
                ? await this.users.recordFailedAttemptAtomic(user.id, MAX_FAILED_ATTEMPTS, LOCK_MINUTES)
                : await (async () => {
                      const failedAttempts = (user.failedAttempts ?? 0) + 1;
                      const lockedUntil =
                          failedAttempts >= MAX_FAILED_ATTEMPTS
                              ? new Date(Date.now() + LOCK_MINUTES * 60_000)
                              : null;
                      await this.users.setFailedAttempts(user.id, failedAttempts, lockedUntil);
                      return { failedAttempts, lockedUntil };
                  })();

        await this.recordLoginAttempt(
            identifier,
            false,
            user.id,
            result.lockedUntil
                ? `${reason} — account locked (${result.failedAttempts}/${MAX_FAILED_ATTEMPTS})`
                : `${reason} (attempt ${result.failedAttempts}/${MAX_FAILED_ATTEMPTS})`,
            ctx,
        );
        return result;
    }

    async verifyPassword(plain: string, hash: string): Promise<boolean> {
        return bcrypt.compare(plain, hash);
    }

    async getUserPermissions(userId: string): Promise<string[]> {
        return this.rbac.getUserPermissions(userId);
    }

    async login(
        dto: LoginDto,
        ctx: LoginContext,
    ): Promise<LoginResponseDto> {
        const identifier = dto.email ?? dto.phone ?? '';
        const audit = async (
            success: boolean,
            userId: string | null = null,
            reason?: string,
        ) => {
            await this.attemptRepo.save(
                this.attemptRepo.create({
                    userId,
                    emailPhone: identifier,
                    success,
                    ipAddress: ctx.ip ?? null,
                    userAgent: ctx.userAgent ?? null,
                }),
            );
            this.telegramAlerts?.notifyLogin({
                outcome: success ? 'success' : 'failure',
                method: 'Password',
                identifier,
                userId,
                reason,
                ipAddress: ctx.ip ?? null,
                userAgent: ctx.userAgent ?? null,
            });
        };

        // 1. Look up user
        const record = dto.email
            ? await this.users.findAuthRecordByEmail(dto.email)
            : await this.users.findAuthRecordByPhone(dto.phone!);

        if (!record) {
            await audit(false, null, 'Account not found');
            throw new UnauthorizedException('Invalid credentials');
        }

        // 2. Check active and lockout status
        if (!record.isActive) {
            await audit(false, record.id, 'Account disabled');
            throw new ForbiddenException('Account disabled');
        }
        if (record.lockedUntil && record.lockedUntil > new Date()) {
            await audit(false, record.id, `Account locked until ${record.lockedUntil.toISOString()}`);
            throw new ForbiddenException(
                `Account locked until ${record.lockedUntil.toISOString()}`,
            );
        }

        // 3. Verify password
        const ok = await this.verifyPassword(dto.password, record.passwordHash);
        if (!ok) {
            await this.recordFailedLoginAttempt(
                record,
                identifier,
                'Invalid password',
                ctx,
            );
            throw new UnauthorizedException('Invalid credentials');
        }

        // 4. Check email verification before MFA
        if (record.email && !record.isEmailVerified) {
            await audit(false, record.id, 'Email not verified');
            throw new ForbiddenException(
                'Email not verified. Check your inbox or request a new link.',
            );
        }

        // 5. MFA challenge gate
        const mfaEnabled = await this.mfa.isEnabled(record.id);
        if (mfaEnabled) {
            const mfaToken = await this.jwt.signAsync(
                { sub: record.id, mfaPending: true },
                {
                    secret: this.config.get<string>('JWT_ACCESS_SECRET')!,
                    expiresIn: MFA_PENDING_TTL_SECONDS,
                    algorithm: 'HS256',
                    issuer: 'angkorgate-core',
                    audience: 'angkorgate-mfa',
                },
            );

            // Do NOT reset failedAttempts here; only clear after MFA succeeds in completeMfaLogin()
            void this.audit.log({
                actorId: record.id,
                action: 'auth.login.mfa_challenge_issued',
                entity: 'user',
                entityId: record.id,
                ipAddress: ctx.ip ?? null,
            });

            const { remainingBackupCodes } = await this.mfa.getStatus(record.id);

            const challenge: MfaChallengeDto = {
                mfaRequired: true,
                mfaToken,
                backupCodesRemaining: remainingBackupCodes,
            };
            return challenge;
        }

        // 6. Login success path
        await this.users.setLastLogin(record.id);
        await audit(true, record.id);

        void this.audit.log({
            actorId: record.id,
            action: 'auth.login',
            entity: 'user',
            entityId: record.id,
            ipAddress: ctx.ip ?? null,
        });

        const roles = await this.rbac.getUserRoleCodes(record.id);
        return this.issueTokens(record.id, record.email, record.phone, roles, ctx);
    }

    async completeMfaLogin(
        userId: string,
        code: string,
        ctx: LoginContext,
    ): Promise<AuthResponseDto> {
        const record = await this.users.findByIdOrFail(userId);
        if (record.lockedUntil && record.lockedUntil > new Date()) {
            await this.recordLoginAttempt(
                record.email ?? record.phone ?? userId,
                false,
                userId,
                `Account locked until ${record.lockedUntil.toISOString()}`,
                ctx,
            );
            throw new ForbiddenException(
                `Account locked until ${record.lockedUntil.toISOString()}`,
            );
        }

        const result = await this.mfa.verifyCodeOrBackup(userId, code);

        if (!result.valid) {
            // Atomic increment + lockout enforcement on MFA brute-force failures
            const identifier =
                (record as { email?: string; phone?: string }).email ??
                (record as { phone?: string }).phone ??
                userId;
            await this.recordFailedLoginAttempt(
                record,
                identifier,
                'Invalid MFA code',
                ctx,
            );

            void this.audit.log({
                actorId: userId,
                action: 'auth.login.mfa.failed',
                entity: 'user',
                entityId: userId,
                ipAddress: ctx.ip ?? null,
            });
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: 'MFA',
                identifier,
                userId,
                reason: 'Invalid MFA code',
                ipAddress: ctx.ip ?? null,
                userAgent: ctx.userAgent ?? null,
            });

            throw new UnauthorizedException('Invalid MFA code');
        }

        // Success — reset failed attempts, set last login
        await this.users.setLastLogin(userId);

        const user = await this.users.findByIdOrFail(userId);
        if (!user.isActive) {
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: `MFA (${result.method})`,
                identifier: user.email ?? user.phone ?? userId,
                userId,
                reason: 'Account disabled',
                ipAddress: ctx.ip ?? null,
                userAgent: ctx.userAgent ?? null,
            });
            throw new ForbiddenException('Account disabled');
        }

        const roles = await this.rbac.getUserRoleCodes(userId);

        void this.audit.log({
            actorId: userId,
            action: `auth.login.mfa.success.${result.method}`,
            entity: 'user',
            entityId: userId,
            ipAddress: ctx.ip ?? null,
            newValue: { method: result.method, remaining: result.remaining },
        });
        this.telegramAlerts?.notifyLogin({
            outcome: 'success',
            method: `MFA (${result.method})`,
            identifier: user.email ?? user.phone ?? userId,
            userId,
            ipAddress: ctx.ip ?? null,
            userAgent: ctx.userAgent ?? null,
        });

        // Issue tokens (existing helper)
        const tokens = await this.issueTokens(
            userId,
            user.email,
            user.phone,
            roles,
            ctx,
        );

        return {
            ...tokens,
            // extra context for frontend
            ...(result.remaining <= 2
                ? { warning: `Only ${result.remaining} backup codes remaining` }
                : {}),
        };
    }

    async resolveRegistrationPolicy(
        appCode?: string | null,
        preloadedApp?: AppSetting | null,
    ): Promise<{
        app: AppSetting | null;
        tenant: Tenant | null;
        registrationEnabled: boolean;
        emailVerificationRequired: boolean;
        roles: string[];
        autoAssignOnRegister: boolean;
    }> {
        const normalizedCode = appCode?.trim() || null;
        let app: AppSetting | null = preloadedApp ?? null;
        if (!app && normalizedCode && this.appRepo) {
            app = await this.appRepo.findOne({ where: { appCode: normalizedCode } });
            if (!app) {
                throw new NotFoundException(`Application ${normalizedCode} not found`);
            }
        }

        const systemConfig = this.systemConfigRepo
            ? await this.systemConfigRepo.findOne({ where: { id: 'default' } })
            : null;
        const tenant =
            app?.tenantId && this.tenantsService
                ? await this.tenantsService.findByRef(app.tenantId)
                : null;

        const workspaceAllowsRegister = tenant
            ? Boolean(tenant.isActive) && tenant.allowSelfRegistration !== false
            : true;
        const registrationEnabled = Boolean(
            workspaceAllowsRegister &&
                (app ? app.registrationEnabled : (systemConfig?.allowSelfRegistration ?? true)),
        );
        const emailVerificationRequired = app
            ? app.emailVerificationRequired
            : (tenant?.requireEmailVerification ??
              systemConfig?.requireEmailVerificationOnRegister ??
              true);
        const autoAssignOnRegister = app ? (app.autoAssignOnRegister ?? true) : false;

        const candidateRoles =
            app?.defaultRegisterRoles && app.defaultRegisterRoles.length > 0
                ? app.defaultRegisterRoles
                : systemConfig?.defaultRegisterRoles && systemConfig.defaultRegisterRoles.length > 0
                  ? systemConfig.defaultRegisterRoles
                  : ['GUEST'];

        const cleanCandidates = Array.from(
            new Set(candidateRoles.map((r) => String(r).trim()).filter(Boolean)),
        );

        let roles = cleanCandidates;
        if (registrationEnabled && this.roleRepo && cleanCandidates.length > 0) {
            const existing =
                (await this.roleRepo.find({
                    where: { code: In(cleanCandidates) },
                })) ?? [];
            const existingCodes = new Set(existing.map((r) => r.code));
            roles = cleanCandidates.filter((c) => existingCodes.has(c));
            if (roles.length === 0) {
                const guestRole = await this.roleRepo.findOne({ where: { code: 'GUEST' } });
                roles = guestRole ? ['GUEST'] : [];
            }
        }

        return {
            app,
            tenant,
            registrationEnabled,
            emailVerificationRequired,
            roles,
            autoAssignOnRegister,
        };
    }

    async enrollRegisteredUser(
        userId: string,
        appCode?: string | null,
        roles: string[] = ['GUEST'],
    ): Promise<{ assignedRoles: string[]; enrolledAppCode: string | null }> {
        const assignedRoles: string[] = [];
        for (const roleCode of roles) {
            await this.rbac.assignRoleToUser(userId, roleCode, userId);
            assignedRoles.push(roleCode);
        }

        let enrolledAppCode: string | null = null;
        if (appCode && this.appAccess) {
            await this.appAccess.assignUserToApp(appCode, userId, userId);
            enrolledAppCode = appCode;
        }

        return { assignedRoles, enrolledAppCode };
    }

    async registerCustomer(
        dto: RegisterCustomerDto,
        ctx: LoginContext,
        explicitAppContext?: AppSetting | null,
    ): Promise<
        {
            message: string;
            userId: string;
            verificationRequired: boolean;
            appCode: string | null;
            assignedRoles: string[];
        } & Partial<AuthResponseDto>
    > {
        const requestedAppCode = dto.appCode?.trim() || null;
        if (explicitAppContext && requestedAppCode && requestedAppCode !== explicitAppContext.appCode) {
            throw new ForbiddenException(
                'Registration appCode does not match the active application context',
            );
        }
        const effectiveAppCode = explicitAppContext?.appCode || requestedAppCode || null;
        const preloadedApp = explicitAppContext ?? null;

        const policy = await this.resolveRegistrationPolicy(
            effectiveAppCode,
            preloadedApp,
        );

        if (!policy.registrationEnabled) {
            if (policy.tenant && !policy.tenant.isActive) {
                throw new ForbiddenException(
                    `Workspace "${policy.tenant.name || policy.tenant.slug}" is inactive; self-registration is disabled.`,
                );
            }
            if (policy.tenant && policy.tenant.allowSelfRegistration === false) {
                throw new ForbiddenException(
                    `Self-registration is disabled at workspace level for "${policy.tenant.name || policy.tenant.slug}". Enable "Allow Self-Registration" in Workspaces.`,
                );
            }
            throw new ForbiddenException(
                policy.app
                    ? `Self-registration is disabled for "${policy.app.name}".`
                    : 'Self-registration is currently disabled.',
            );
        }

        // 1. Create user
        const passwordHash = await this.hashPassword(dto.password);
        const trimmedName = dto.fullName?.trim();
        const user = await this.users.create({
            email: dto.email,
            phone: dto.phone,
            fullName: trimmedName || undefined,
            password: passwordHash,
            isEmailVerified: Boolean(dto.email && !policy.emailVerificationRequired),
            isPhoneVerified: Boolean(dto.phone && !policy.emailVerificationRequired),
        });

        // 2. Assign configured role(s) and enroll into application (if registering from an app)
        const rolesToAssign = policy.roles.length > 0 ? policy.roles : ['GUEST'];
        const { assignedRoles, enrolledAppCode } = await this.enrollRegisteredUser(
            user.id,
            policy.app && policy.autoAssignOnRegister ? policy.app.appCode : null,
            rolesToAssign,
        );

        // 2b. Enroll user into the target app's Tenant Workspace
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
            action: 'auth.register.customer',
            entity: 'user',
            entityId: user.id,
            newValue: {
                email: dto.email,
                phone: dto.phone,
                fullName: trimmedName ?? null,
                appCode: policy.app?.appCode ?? null,
                enrolledAppCode,
                assignedRoles,
                verificationRequired: policy.emailVerificationRequired,
            },
            ipAddress: ctx.ip ?? null,
        });

        // 3. Send verification or immediately issue tokens
        if (policy.emailVerificationRequired) {
            if (dto.email) {
                await this.sendVerificationEmail(
                    user.id,
                    dto.email,
                    dto.fullName,
                    policy.app?.appCode ?? null,
                );
            } else if (dto.phone) {
                await this.sendVerificationSms(user.id, dto.phone);
            }

            return {
                message: dto.email
                    ? 'Registration successful. Please check your email to verify your account.'
                    : 'Registration successful. Please verify your phone number to activate your account.',
                userId: user.id,
                verificationRequired: true,
                appCode: policy.app?.appCode ?? null,
                assignedRoles,
            };
        }

        const tokens = await this.issueTokens(
            user.id,
            user.email,
            user.phone,
            assignedRoles,
            ctx,
        );

        return {
            ...tokens,
            message: 'Registration successful.',
            userId: user.id,
            verificationRequired: false,
            appCode: policy.app?.appCode ?? null,
            assignedRoles,
        };
    }

    async refresh(refreshToken: string, ctx: LoginContext): Promise<AuthResponseDto> {
        const tokenHash = this.hashToken(refreshToken);
        const stored = await this.refreshRepo.findOne({
            where: { tokenHash },
        });

        if (!stored) throw new UnauthorizedException('Invalid refresh token');

        const familyId = stored.familyId ?? stored.id;
        const familyState = await this.cache?.get<RefreshTokenFamilyState>(
            this.familyCacheKey(familyId),
        );
        const isReplayedInRedis = Boolean(
            familyState &&
                (familyState.revoked ||
                    (familyState.currentTokenHash &&
                        familyState.currentTokenHash !== tokenHash)),
        );

        if (stored.revokedAt || isReplayedInRedis) {
            // Refresh token reuse / replay detected — revoke the entire token family immediately
            await this.revokeTokenFamily(
                familyId,
                stored.userId,
                'reuse_detected',
                ctx,
                stored.id,
                Boolean(stored.familyId),
            );
            throw new UnauthorizedException('Refresh token reuse detected; session family revoked');
        }

        if (stored.expiresAt < new Date()) {
            throw new UnauthorizedException('Refresh token expired');
        }

        const user = await this.users.findByIdOrFail(stored.userId);
        if (!user.isActive) throw new ForbiddenException('Account disabled');

        // Atomic rotation: only one concurrent caller can consume the active token
        const rotatedAt = new Date();
        const rotateResult = await this.refreshRepo.update(
            { id: stored.id, revokedAt: IsNull() },
            { revokedAt: rotatedAt, revokedReason: 'rotated' },
        );
        if (rotateResult?.affected === 0) {
            await this.revokeTokenFamily(
                familyId,
                stored.userId,
                'reuse_detected',
                ctx,
                stored.id,
                Boolean(stored.familyId),
            );
            throw new UnauthorizedException('Refresh token reuse detected; session family revoked');
        }

        const roles = await this.rbac.getUserRoleCodes(user.id);
        const { response, tokenId } = await this.issueTokensWithMeta(
            user.id,
            user.email,
            user.phone,
            roles,
            {
                ip: ctx.ip ?? stored.ipAddress ?? undefined,
                userAgent: ctx.userAgent ?? stored.userAgent ?? undefined,
            },
            familyId,
        );

        if (tokenId) {
            await this.refreshRepo.update(stored.id, { replacedById: tokenId });
        }

        return response;
    }

    async logout(refreshToken: string): Promise<void> {
        const tokenHash = this.hashToken(refreshToken);
        const stored = await this.refreshRepo.findOne({ where: { tokenHash } });
        if (!stored) {
            await this.refreshRepo.update(
                { tokenHash, revokedAt: IsNull() },
                { revokedAt: new Date(), revokedReason: 'logout' },
            );
            return;
        }

        const familyId = stored.familyId ?? stored.id;
        await this.revokeTokenFamily(
            familyId,
            stored.userId,
            'logout',
            undefined,
            stored.id,
            Boolean(stored.familyId),
        );
    }

    async logoutAll(userId: string, reason = 'logout_all'): Promise<{ revokedCount: number }> {
        const activeTokens =
            (await this.refreshRepo.find({
                where: { userId, revokedAt: IsNull() },
            })) ?? [];

        const now = new Date();
        await this.refreshRepo.update(
            { userId, revokedAt: IsNull() },
            { revokedAt: now, revokedReason: reason },
        );

        const familyIds = Array.from(
            new Set(activeTokens.map((t) => t.familyId ?? t.id)),
        );
        await Promise.all(
            familyIds.map((fid) =>
                this.markFamilyRevokedInCache(fid, userId, reason, now),
            ),
        );

        return { revokedCount: familyIds.length || activeTokens.length };
    }

    async changePassword(
        userId: string,
        oldPassword: string,
        newPassword: string,
    ): Promise<void> {
        const currentHash = await this.users.getPasswordHashForAuth(userId);
        if (!currentHash) throw new UnauthorizedException('User not found');

        const ok = await this.verifyPassword(oldPassword, currentHash);
        if (!ok) throw new BadRequestException('Old password is incorrect');

        const newHash = await this.hashPassword(newPassword);
        await this.users.setPasswordHash(userId, newHash);

        // Revoke all refresh tokens so stolen sessions die
        await this.logoutAll(userId, 'password_changed');
    }

    private async issueTokens(
        userId: string,
        email: string | null,
        phone: string | null,
        roles: string[],
        ctx: LoginContext,
        existingFamilyId?: string,
    ): Promise<AuthResponseDto> {
        const { response } = await this.issueTokensWithMeta(
            userId,
            email,
            phone,
            roles,
            ctx,
            existingFamilyId,
        );
        return response;
    }

    private async issueTokensWithMeta(
        userId: string,
        email: string | null,
        phone: string | null,
        roles: string[],
        ctx: LoginContext,
        existingFamilyId?: string,
    ): Promise<{ response: AuthResponseDto; tokenId?: string }> {
        // Parse TTLs as integers so jsonwebtoken treats them as seconds, not milliseconds
        const accessTtl = this.getAccessTtlSeconds();
        const refreshTtl = this.getRefreshTtlSeconds();
        const refreshSecret = this.config.get<string>('JWT_REFRESH_SECRET')!;

        const payload: JwtPayload = { sub: userId, email, phone, roles };

        const accessToken = await this.jwt.signAsync(payload, {
            secret: this.config.get<string>('JWT_ACCESS_SECRET')!,
            expiresIn: accessTtl, // Now properly passed as a Number
            algorithm: 'HS256',
            issuer: 'angkorgate-core',
            audience: 'angkorgate-api',
        });

        // Refresh token = random opaque string (NOT a JWT). We store its hash.
        const refreshToken = generateSecureToken(48);
        const tokenHash = this.hashToken(refreshToken);
        const familyId = existingFamilyId ?? randomUUID();
        const now = new Date();

        const saved = await this.refreshRepo.save(
            this.refreshRepo.create({
                userId,
                familyId,
                tokenHash,
                userAgent: ctx.userAgent ?? null,
                ipAddress: ctx.ip ?? null,
                lastUsedAt: now,
                expiresAt: new Date(now.getTime() + refreshTtl * 1000),
            }),
        );

        await this.cache?.set<RefreshTokenFamilyState>(
            this.familyCacheKey(familyId),
            {
                familyId,
                userId,
                currentTokenHash: tokenHash,
                revoked: false,
                lastActiveAt: now.toISOString(),
            },
            refreshTtl,
        );

        // Touch the refresh secret so TypeScript doesn't complain — not used for JWT
        void refreshSecret;

        const user = await this.users.findByIdOrFail(userId);

        return {
            tokenId: saved?.id,
            response: {
                accessToken,
                refreshToken,
                accessTokenExpiresIn: accessTtl,
                refreshTokenExpiresIn: refreshTtl,
                user: {
                    id: user.id,
                    email: user.email,
                    phone: user.phone,
                    avatarUrl: user.avatarUrl ?? resolveAvatarUrl(buildCuteAvatarPath(user.id)),
                    roles,
                    mustChangePassword: user.mustChangePassword,
                },
            },
        };
    }

    private familyCacheKey(familyId: string): string {
        return `auth:rt:family:${familyId}`;
    }

    private getAccessTtlSeconds(): number {
        return (
            this.runtimeConfig?.getNumber('JWT_ACCESS_TTL', 3600) ??
            parseInt(this.config.get<string>('JWT_ACCESS_TTL') ?? '3600', 10)
        );
    }

    private getRefreshTtlSeconds(): number {
        return (
            this.runtimeConfig?.getNumber('JWT_REFRESH_TTL', 15552000) ??
            parseInt(this.config.get<string>('JWT_REFRESH_TTL') ?? '15552000', 10)
        );
    }

    private async markFamilyRevokedInCache(
        familyId: string,
        userId: string,
        reason: string,
        revokedAt: Date,
    ): Promise<void> {
        if (!this.cache) return;
        const existing = await this.cache.get<RefreshTokenFamilyState>(
            this.familyCacheKey(familyId),
        );
        await this.cache.set<RefreshTokenFamilyState>(
            this.familyCacheKey(familyId),
            {
                familyId,
                userId,
                currentTokenHash: existing?.currentTokenHash ?? '',
                revoked: true,
                revokedReason: reason,
                revokedAt: revokedAt.toISOString(),
                lastActiveAt: existing?.lastActiveAt ?? revokedAt.toISOString(),
            },
            this.getRefreshTtlSeconds(),
        );
    }

    private async revokeTokenFamily(
        familyId: string,
        userId: string,
        reason: string,
        ctx?: LoginContext,
        replayedTokenId?: string,
        hasExplicitFamilyId = true,
    ): Promise<void> {
        const now = new Date();
        if (hasExplicitFamilyId) {
            await this.refreshRepo.update(
                { familyId, revokedAt: IsNull() },
                { revokedAt: now, revokedReason: reason },
            );
        } else {
            await this.refreshRepo.update(
                { id: familyId, revokedAt: IsNull() },
                { revokedAt: now, revokedReason: reason },
            );
        }

        await this.markFamilyRevokedInCache(familyId, userId, reason, now);

        if (reason === 'reuse_detected') {
            this.logger.warn(
                `Refresh token reuse detected for user=${userId} family=${familyId}; family revoked.`,
            );
            void this.audit.log({
                actorId: userId,
                action: 'auth.refresh.reuse_detected',
                entity: 'refresh_token_family',
                entityId: familyId,
                ipAddress: ctx?.ip ?? null,
                newValue: {
                    familyId,
                    replayedTokenId: replayedTokenId ?? null,
                    userAgent: ctx?.userAgent ?? null,
                },
            });
        }
    }

    private hashToken(token: string): string {
        return hashSha256(token);
    }

    async sendVerificationEmail(
        userId: string,
        email: string,
        fullName: string,
        appCode?: string | null,
    ): Promise<void> {
        // Invalidate old unused tokens
        await this.evtRepo.update(
            { userId, usedAt: IsNull() },
            { usedAt: new Date() },
        );

        const raw = generateSecureToken(32);
        const tokenHash = this.hashToken(raw);

        await this.evtRepo.save(
            this.evtRepo.create({
                userId,
                tokenHash,
                expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_HOURS * 3600_000),
            }),
        );

        const webUrl = (
            this.runtimeConfig?.get('APP_WEB_URL') ||
            this.config.get<string>('CONSOLE_URL') ||
            this.config.get<string>('APP_WEB_URL') ||
            'http://localhost:4000'
        ).replace(/\/+$/, '');
        const appParam = appCode ? `&app=${encodeURIComponent(appCode)}` : '';
        const verifyUrl = `${webUrl}/verify-email?token=${raw}${appParam}`;

        const tpl = verifyEmailTemplate({
            fullName,
            verifyUrl,
            expiresInHours: EMAIL_VERIFY_TTL_HOURS,
        });

        await this.mail.send({
            to: email,
            subject: tpl.subject,
            html: tpl.html,
            text: tpl.text,
        });
    }

    async sendVerificationSms(userId: string, _phone: string): Promise<void> {
        // Invalidate prior unused verification tokens/OTPs before issuing a new one
        await this.evtRepo.update(
            { userId, usedAt: IsNull() },
            { usedAt: new Date() },
        );

        // Generate a 6-digit code, store hashed, compare on verify
        const code = generateNumericOtp(6);
        const tokenHash = this.hashToken(code);

        await this.evtRepo.save(
            this.evtRepo.create({
                userId,
                tokenHash,
                expiresAt: new Date(Date.now() + 10 * 60_000),
            }),
        );

        // Never log plaintext OTPs or phone PII
        this.logger.log(`SMS verification OTP generated for user ${userId} (SMS provider delivery not configured)`);
    }

    async verifyEmail(token: string, ctx: LoginContext): Promise<{ message: string }> {
        const tokenHash = this.hashToken(token);
        const record = await this.evtRepo.findOne({ where: { tokenHash } });

        if (!record) throw new BadRequestException('Invalid token');
        if (record.usedAt) throw new BadRequestException('Token already used');
        if (record.expiresAt < new Date()) throw new BadRequestException('Token expired');

        // Atomic conditional consume prevents concurrent replay
        const consumed = await this.evtRepo.update(
            { id: record.id, usedAt: IsNull() },
            { usedAt: new Date() },
        );
        if (consumed.affected !== 1) {
            throw new BadRequestException('Token already used');
        }

        await this.users['setEmailVerified']?.(record.userId, true);
        // ↑ fallback if method not on UsersService yet — see note below

        void this.audit.log({
            actorId: record.userId,
            action: 'auth.email.verified',
            entity: 'user',
            entityId: record.userId,
            ipAddress: ctx.ip ?? null,
        });

        return { message: 'Email verified successfully' };
    }

    async resendVerification(
        identifier: { email?: string; phone?: string },
        ctx: LoginContext,
    ): Promise<{ message: string }> {
        const user = identifier.email
            ? await this.users.findByEmail(identifier.email)
            : await this.users.findByPhone(identifier.phone!);

        // Generic response — don't reveal whether user exists
        const generic = {
            message: 'If the account exists and is unverified, we sent a new verification link.',
        };

        if (!user) return generic;
        if (user.isEmailVerified || user.isPhoneVerified) return generic;

        // Cooldown: max 1 resend per 60 seconds per user
        const latest = await this.evtRepo.findOne({
            where: { userId: user.id },
            order: { createdAt: 'DESC' },
        });
        if (
            latest &&
            Date.now() - latest.createdAt.getTime() < RESEND_COOLDOWN_SECONDS * 1000
        ) {
            return generic;
        }

        if (identifier.email && user.email) {
            await this.sendVerificationEmail(user.id, user.email, user.email);
        } else if (identifier.phone && user.phone) {
            await this.sendVerificationSms(user.id, user.phone);
        }

        void this.audit.log({
            actorId: user.id,
            action: 'auth.verification.resent',
            entity: 'user',
            entityId: user.id,
            ipAddress: ctx.ip ?? null,
        });

        return generic;
    }

    async forgotPassword(
        email: string,
        ctx: LoginContext,
    ): Promise<{ message: string }> {
        // Generic response — never reveal whether the email exists
        const generic = {
            message: 'If the account exists, we sent a password reset link to that email.',
        };

        const user = await this.users.findByEmail(email);
        if (!user) return generic;
        if (!user.isActive) return generic;

        // Invalidate older unused reset tokens for this user
        await this.prtRepo.update(
            { userId: user.id, usedAt: IsNull() },
            { usedAt: new Date() },
        );

        const raw = generateSecureToken(32);
        const tokenHash = this.hashToken(raw);

        await this.prtRepo.save(
            this.prtRepo.create({
                userId: user.id,
                tokenHash,
                expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60_000),
                ipAddress: ctx.ip ?? null,
            }),
        );

        const webUrl = this.config.get<string>('APP_WEB_URL') ?? 'http://localhost:5173';
        const resetUrl = `${webUrl}/reset-password?token=${raw}`;

        const tpl = resetPasswordTemplate({
            fullName: email.split('@')[0],
            resetUrl,
            expiresInMinutes: PASSWORD_RESET_TTL_MINUTES,
        });

        await this.mail.send({
            to: email,
            subject: tpl.subject,
            html: tpl.html,
            text: tpl.text,
        });

        void this.audit.log({
            actorId: user.id,
            action: 'auth.password.reset.requested',
            entity: 'user',
            entityId: user.id,
            ipAddress: ctx.ip ?? null,
        });

        return generic;
    }

    async resetPassword(
        token: string,
        newPassword: string,
        ctx: LoginContext,
    ): Promise<{ message: string }> {
        const tokenHash = this.hashToken(token);
        const record = await this.prtRepo.findOne({ where: { tokenHash } });

        if (!record) throw new BadRequestException('Invalid token');
        if (record.usedAt) throw new BadRequestException('Token already used');
        if (record.expiresAt < new Date()) throw new BadRequestException('Token expired');

        // Atomic conditional consume before mutating password or revoking sessions
        const consumed = await this.prtRepo.update(
            { id: record.id, usedAt: IsNull() },
            { usedAt: new Date() },
        );
        if (consumed.affected !== 1) {
            throw new BadRequestException('Token already used');
        }

        const passwordHash = await this.hashPassword(newPassword);
        await this.users.setPasswordHash(record.userId, passwordHash);
        await this.users.setFailedAttempts?.(record.userId, 0, null);

        // Security: revoke all refresh tokens on password reset
        await this.logoutAll(record.userId);

        void this.audit.log({
            actorId: record.userId,
            action: 'auth.password.reset.completed',
            entity: 'user',
            entityId: record.userId,
            ipAddress: ctx.ip ?? null,
        });

        return { message: 'Password reset successful. You can now log in.' };
    }

    async listSessions(
        userId: string,
        currentRefreshToken?: string,
    ): Promise<SessionResponseDto[]> {
        const tokens = await this.refreshRepo.find({
            where: { userId, revokedAt: IsNull() },
            order: { lastUsedAt: 'DESC', createdAt: 'DESC' },
        });

        const currentHash = currentRefreshToken
            ? this.hashToken(currentRefreshToken)
            : null;
        const now = new Date();
        const seenFamilies = new Set<string>();
        const sessions: SessionResponseDto[] = [];

        for (const t of tokens) {
            if (t.expiresAt <= now) continue;
            const familyId = t.familyId ?? t.id;
            if (seenFamilies.has(familyId)) continue;

            if (this.cache) {
                const familyState = await this.cache.get<RefreshTokenFamilyState>(
                    this.familyCacheKey(familyId),
                );
                if (familyState?.revoked) continue;
            }

            seenFamilies.add(familyId);
            const parsed = parseUserAgent(t.userAgent);
            sessions.push({
                id: t.id,
                familyId,
                userAgent: t.userAgent ?? undefined,
                browser: parsed.browser,
                os: parsed.os,
                deviceType: parsed.deviceType,
                ipAddress: t.ipAddress ?? undefined,
                lastActiveAt: t.lastUsedAt ?? t.createdAt,
                createdAt: t.createdAt,
                expiresAt: t.expiresAt,
                isCurrent: currentHash ? t.tokenHash === currentHash : false,
            });
        }

        return sessions;
    }

    async revokeSession(
        userId: string,
        sessionId: string,
        reason = 'session_revoked',
    ): Promise<void> {
        const session = await this.refreshRepo.findOne({
            where: { id: sessionId, userId, revokedAt: IsNull() },
        });
        if (!session) {
            throw new NotFoundException('Session not found');
        }

        const familyId = session.familyId ?? session.id;
        await this.revokeTokenFamily(
            familyId,
            userId,
            reason,
            undefined,
            session.id,
            Boolean(session.familyId),
        );
    }

    async revokeOtherSessions(
        userId: string,
        opts: { currentRefreshToken?: string; keepSessionId?: string },
    ): Promise<{ revokedCount: number }> {
        const currentHash = opts.currentRefreshToken
            ? this.hashToken(opts.currentRefreshToken)
            : null;

        let keepToken: RefreshToken | null = null;
        if (currentHash) {
            keepToken = await this.refreshRepo.findOne({
                where: { userId, tokenHash: currentHash, revokedAt: IsNull() },
            });
        } else if (opts.keepSessionId) {
            keepToken = await this.refreshRepo.findOne({
                where: { id: opts.keepSessionId, userId, revokedAt: IsNull() },
            });
        } else {
            throw new BadRequestException(
                'Current refresh token or keepSessionId is required',
            );
        }

        if (!keepToken || keepToken.expiresAt <= new Date()) {
            throw new UnauthorizedException('Current session is invalid or expired');
        }

        const keepFamilyId = keepToken.familyId ?? keepToken.id;
        const activeTokens =
            (await this.refreshRepo.find({
                where: { userId, revokedAt: IsNull() },
            })) ?? [];

        const others = activeTokens.filter((t) => {
            const fid = t.familyId ?? t.id;
            return fid !== keepFamilyId && t.id !== keepToken.id;
        });

        if (others.length === 0) {
            return { revokedCount: 0 };
        }

        const now = new Date();
        const otherIds = others.map((t) => t.id);
        await this.refreshRepo.update(
            { id: In(otherIds), userId, revokedAt: IsNull() },
            { revokedAt: now, revokedReason: 'revoke_other_sessions' },
        );

        const otherFamilyIds = Array.from(
            new Set(others.map((t) => t.familyId ?? t.id)),
        );
        await Promise.all(
            otherFamilyIds.map((fid) =>
                this.markFamilyRevokedInCache(
                    fid,
                    userId,
                    'revoke_other_sessions',
                    now,
                ),
            ),
        );

        void this.audit.log({
            actorId: userId,
            action: 'auth.sessions.revoked_others',
            entity: 'user',
            entityId: userId,
            newValue: { keepFamilyId, revokedCount: otherFamilyIds.length },
        });

        return { revokedCount: otherFamilyIds.length };
    }

    /** Issue authentication tokens for a user ID */
    async issueTokensForUser(
        userId: string,
        email: string | null,
        phone: string | null,
        ctx: LoginContext,
    ): Promise<AuthResponseDto> {
        const roles = await this.rbac.getUserRoleCodes(userId);
        return this.issueTokens(userId, email, phone, roles, ctx);
    }

    /**
     * Get rich self profile including permissions, MFA status, and registered passkeys count.
     */
    async getMeProfile(userId: string): Promise<UserProfileDto> {
        const user = await this.users.findByIdOrFail(userId);

        const [roles, permissions, mfaEnabled, passkeysCount] =
            await Promise.all([
                this.rbac.getUserRoleCodes(userId),
                this.rbac.getUserPermissions(userId),
                this.mfa.isEnabled(userId),
                this.passkeyRepo.count({ where: { userId } }),
            ]);

        const fullName = user.fullName ?? null;
        const avatarUrl =
            user.avatarUrl ??
            resolveAvatarUrl(buildCuteAvatarPath(user.id));

        return {
            id: user.id,
            email: user.email,
            phone: user.phone,
            fullName,
            avatarUrl,
            roles,
            permissions,
            isEmailVerified: user.isEmailVerified,
            isPhoneVerified: user.isPhoneVerified,
            mfaEnabled,
            passkeysCount,
            createdAt: user.createdAt,
        };
    }

    /**
     * Update current authenticated user's profile (name, phone).
     */
    async updateMeProfile(
        userId: string,
        dto: UpdateProfileDto,
        ctx?: LoginContext,
    ): Promise<UserProfileDto> {
        const user = await this.users.findByIdOrFail(userId);
        const oldPhone = user.phone;
        const oldAvatarUrl = user.avatarUrl ?? null;

        // 1. Update fullName / phone / avatarUrl directly on User entity
        const userPatch: { fullName?: string; phone?: string; avatarUrl?: string } = {};
        if (dto.fullName !== undefined && dto.fullName !== user.fullName) {
            userPatch.fullName = dto.fullName;
        }
        if (dto.phone !== undefined && dto.phone !== user.phone) {
            userPatch.phone = dto.phone;
        }
        if (dto.avatarUrl !== undefined) {
            if (dto.avatarUrl === null || dto.avatarUrl.trim() === '') {
                userPatch.avatarUrl = generateDefaultCuteAvatarPath();
            } else {
                const trimmedAvatar = dto.avatarUrl.trim();
                if (!isSafeAvatarUrl(trimmedAvatar)) {
                    throw new BadRequestException('Invalid avatarUrl');
                }
                userPatch.avatarUrl = trimmedAvatar;
            }
        }
        if (Object.keys(userPatch).length > 0) {
            await this.users.update(userId, userPatch);
        }

        // 2. Audit log
        void this.audit.log({
            actorId: userId,
            action: 'auth.profile.updated',
            entity: 'user',
            entityId: userId,
            oldValue: { phone: oldPhone, avatarUrl: oldAvatarUrl },
            newValue: { phone: dto.phone, fullName: dto.fullName, avatarUrl: userPatch.avatarUrl },
            ipAddress: ctx?.ip ?? null,
        });

        return this.getMeProfile(userId);
    }
}

export interface LoginContext {
    ip?: string;
    userAgent?: string;
}