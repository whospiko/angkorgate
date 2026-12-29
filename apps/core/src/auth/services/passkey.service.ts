import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
    Optional,
    UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import {
    generateAuthenticationOptions,
    generateRegistrationOptions,
    verifyAuthenticationResponse,
    verifyRegistrationResponse,
} from '@simplewebauthn/server';
import { UserPasskey } from '../entities/user-passkey.entity';
import { UsersService } from '../../users/services/users.service';
import { AuthService, LoginContext } from './auth.service';
import { CacheService } from '../../cache/cache.service';
import { AuditService } from '../../audit/services/audit.service';
import { RuntimeConfigService } from '../../system/services/runtime-config.service';
import { TelegramAlertService } from '../../system/services/telegram-alert.service';

@Injectable()
export class PasskeyService {
    private readonly logger = new Logger(PasskeyService.name);

    constructor(
        @InjectRepository(UserPasskey)
        private readonly passkeyRepo: Repository<UserPasskey>,
        private readonly usersService: UsersService,
        private readonly authService: AuthService,
        private readonly cacheService: CacheService,
        private readonly configService: ConfigService,
        private readonly auditService: AuditService,
        @Optional() private readonly runtimeConfig?: RuntimeConfigService,
        @Optional() private readonly telegramAlerts?: TelegramAlertService,
    ) { }

    private assertPasskeyEnabled(): void {
        const enabled = this.runtimeConfig?.getBoolean('WEBAUTHN_ENABLED', false) ?? false;
        if (!enabled) {
            throw new ForbiddenException('Passkey authentication is currently disabled by administrator.');
        }
    }

    private getRpID(reqHost?: string): string {
        const configuredRpId =
            this.runtimeConfig?.get('WEBAUTHN_RP_ID') ??
            this.configService.get<string>('webauthn.rpId', 'localhost');
        if (process.env.NODE_ENV !== 'production' && reqHost) {
            const hostWithoutPort = reqHost.split(':')[0];
            if (hostWithoutPort === 'localhost' || hostWithoutPort === '127.0.0.1') {
                return 'localhost';
            }
        }
        return configuredRpId;
    }

    private getAllowedOrigins(reqOrigin?: string): string[] {
        const isProd = process.env.NODE_ENV === 'production';
        const runtimeOrigins = this.runtimeConfig?.get('WEBAUTHN_ORIGINS');
        const configured = runtimeOrigins
            ? runtimeOrigins.split(',').map((o) => o.trim()).filter(Boolean)
            : this.configService.get<string[]>('webauthn.origins') ||
              (isProd
                  ? []
                  : [
                        'http://localhost:4000',
                        'http://localhost:3000',
                        'http://localhost:8080',
                        'http://127.0.0.1:4000',
                        'http://127.0.0.1:3000',
                    ]);

        const origins = new Set<string>(configured.map((o) => o.trim()));
        if (!isProd && reqOrigin) {
            try {
                const url = new URL(reqOrigin);
                if (url.hostname === 'localhost' || url.hostname === '127.0.0.1') {
                    origins.add(url.origin);
                }
            } catch {
                // Ignore URL parsing failure
            }
        }
        return Array.from(origins);
    }

    /**
     * Generate registration options for a logged-in user to register a new Passkey.
     */
    async generateRegistrationOptions(
        userId: string,
        reqOrigin?: string,
        reqHost?: string,
        userDisplayName?: string,
    ) {
        this.assertPasskeyEnabled();
        const user = await this.usersService.findByIdOrFail(userId);
        const existingPasskeys = await this.passkeyRepo.find({ where: { userId } });

        const rpID = this.getRpID(reqHost);
        const rpName =
            this.runtimeConfig?.get('WEBAUTHN_RP_NAME') ??
            this.configService.get<string>('webauthn.rpName', 'AngkorGate');

        const options = await generateRegistrationOptions({
            rpName,
            rpID,
            userID: new Uint8Array(Buffer.from(user.id)),
            userName: user.email || user.phone || user.id,
            userDisplayName: userDisplayName || user.email || 'AngkorGate User',
            attestationType: 'none',
            excludeCredentials: existingPasskeys.map((p) => ({
                id: p.credentialId,
                transports: p.transports ? (p.transports.split(',') as any) : undefined,
            })),
            authenticatorSelection: {
                residentKey: 'preferred',
                userVerification: 'required',
            },
        });

        // Cache registration challenge with 5 min TTL
        await this.cacheService.set(`passkey:reg-challenge:${userId}`, options.challenge, 300);

        return options;
    }

    /**
     * Verify registration assertion and persist user passkey.
     */
    async verifyRegistration(
        userId: string,
        response: any,
        friendlyName?: string,
        reqOrigin?: string,
        reqHost?: string,
        ctx?: LoginContext,
    ) {
        this.assertPasskeyEnabled();
        const challengeKey = `passkey:reg-challenge:${userId}`;
        const expectedChallenge = await this.cacheService.get<string>(challengeKey);
        if (!expectedChallenge) {
            throw new BadRequestException('Passkey registration challenge expired or not found. Please try again.');
        }
        // Consume challenge before verification to prevent replay/race attacks
        await this.cacheService.del(challengeKey);

        const rpID = this.getRpID(reqHost);
        const expectedOrigins = this.getAllowedOrigins(reqOrigin);

        let verification;
        try {
            verification = await verifyRegistrationResponse({
                response,
                expectedChallenge,
                expectedOrigin: expectedOrigins,
                expectedRPID: rpID,
                requireUserVerification: true,
            });
        } catch (err: any) {
            this.logger.warn(`Passkey registration verification failed for user ${userId}: ${err.message}`);
            throw new BadRequestException(`Passkey verification failed: ${err.message}`);
        }

        if (!verification.verified || !verification.registrationInfo) {
            throw new BadRequestException('Passkey verification could not be completed.');
        }

        const { credential, credentialDeviceType, credentialBackedUp, aaguid } = verification.registrationInfo;

        const passkey = this.passkeyRepo.create({
            userId,
            credentialId: credential.id,
            publicKey: Buffer.from(credential.publicKey).toString('base64url'),
            counter: credential.counter,
            deviceType: credentialDeviceType,
            backedUp: credentialBackedUp,
            transports: credential.transports ? credential.transports.join(',') : null,
            friendlyName: friendlyName?.trim() || 'Biometric Passkey',
            aaguid: aaguid || null,
        });

        const saved = await this.passkeyRepo.save(passkey);

        void this.auditService.log({
            actorId: userId,
            action: 'auth.passkey.registered',
            entity: 'user_passkey',
            entityId: saved.id,
            ipAddress: ctx?.ip ?? null,
            newValue: {
                friendlyName: saved.friendlyName,
                deviceType: saved.deviceType,
                credentialId: saved.credentialId,
            },
        });

        return {
            id: saved.id,
            credentialId: saved.credentialId,
            friendlyName: saved.friendlyName,
            deviceType: saved.deviceType,
            backedUp: saved.backedUp,
            createdAt: saved.createdAt,
        };
    }

    /**
     * Generate authentication options for passkey sign-in (supports discoverable credentials / resident keys).
     */
    async generateAuthenticationOptions(email?: string, reqHost?: string) {
        this.assertPasskeyEnabled();
        const challengeId = randomUUID();
        const rpID = this.getRpID(reqHost);

        let allowCredentials: any[] | undefined = undefined;
        let targetUserId: string | null = null;

        if (email) {
            const user = await this.usersService.findAuthRecordByEmail(email);
            if (user) {
                targetUserId = user.id;
                const userPasskeys = await this.passkeyRepo.find({ where: { userId: user.id } });
                if (userPasskeys.length > 0) {
                    allowCredentials = userPasskeys.map((p) => ({
                        id: p.credentialId,
                        transports: p.transports ? (p.transports.split(',') as any) : undefined,
                    }));
                }
            }
        }

        const options = await generateAuthenticationOptions({
            rpID,
            userVerification: 'required',
            allowCredentials,
        });

        await this.cacheService.set(
            `passkey:auth-challenge:${challengeId}`,
            JSON.stringify({ challenge: options.challenge, targetUserId }),
            300,
        );

        return {
            ...options,
            challengeId,
        };
    }

    /**
     * Generate WebAuthn authentication options scoped strictly to a specific authenticated user (Step-Up / Sudo mode).
     */
    async generateAuthenticationOptionsForUser(userId: string, reqHost?: string) {
        this.assertPasskeyEnabled();
        const userPasskeys = await this.passkeyRepo.find({ where: { userId } });
        if (userPasskeys.length === 0) {
            throw new BadRequestException('No passkeys registered for this account.');
        }

        const challengeId = randomUUID();
        const rpID = this.getRpID(reqHost);
        const allowCredentials = userPasskeys.map((p) => ({
            id: p.credentialId,
            transports: p.transports ? (p.transports.split(',') as any) : undefined,
        }));

        const options = await generateAuthenticationOptions({
            rpID,
            userVerification: 'required',
            allowCredentials,
        });

        await this.cacheService.set(
            `passkey:stepup-challenge:${challengeId}`,
            JSON.stringify({ challenge: options.challenge, userId }),
            300,
        );

        return {
            ...options,
            challengeId,
        };
    }

    /**
     * Verify a WebAuthn assertion for an already-authenticated user without issuing new login tokens.
     */
    async verifyAuthenticationForUser(
        userId: string,
        challengeId: string,
        response: any,
        reqOrigin?: string,
        reqHost?: string,
    ): Promise<{ verified: boolean; passkeyId: string }> {
        this.assertPasskeyEnabled();
        const challengeKey = `passkey:stepup-challenge:${challengeId}`;
        const cachedRaw = await this.cacheService.get<string>(challengeKey);
        if (!cachedRaw) {
            throw new BadRequestException('Step-up passkey challenge expired or invalid.');
        }
        // Consume challenge before verification to prevent replay/race attacks
        await this.cacheService.del(challengeKey);

        let parsed: { challenge: string; userId: string };
        try {
            parsed = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
        } catch {
            throw new BadRequestException('Invalid step-up passkey challenge.');
        }

        if (parsed.userId !== userId) {
            throw new ForbiddenException('Step-up challenge does not belong to current user.');
        }

        const credentialId = response?.id;
        const passkey = await this.passkeyRepo.findOne({
            where: { credentialId, userId },
        });
        if (!passkey) {
            throw new UnauthorizedException('Passkey credential not recognized for this account.');
        }

        const rpID = this.getRpID(reqHost);
        const expectedOrigins = this.getAllowedOrigins(reqOrigin);

        let verification;
        try {
            verification = await verifyAuthenticationResponse({
                response,
                expectedChallenge: parsed.challenge,
                expectedOrigin: expectedOrigins,
                expectedRPID: rpID,
                credential: {
                    id: passkey.credentialId,
                    publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
                    counter: Number(passkey.counter),
                    transports: passkey.transports ? (passkey.transports.split(',') as any) : undefined,
                },
                requireUserVerification: true,
            });
        } catch (err: any) {
            throw new UnauthorizedException(`Passkey verification failed: ${err.message}`);
        }

        if (!verification.verified) {
            throw new UnauthorizedException('Passkey verification failed.');
        }

        passkey.counter = Number(verification.authenticationInfo.newCounter);
        passkey.lastUsedAt = new Date();
        await this.passkeyRepo.save(passkey);

        return { verified: true, passkeyId: passkey.id };
    }

    /**
     * Verify passkey authentication assertion and issue authentication tokens.
     */
    async verifyAuthentication(
        challengeId: string,
        response: any,
        reqOrigin?: string,
        reqHost?: string,
        ctx?: LoginContext,
    ) {
        this.assertPasskeyEnabled();
        const challengeKey = `passkey:auth-challenge:${challengeId}`;
        const cachedRaw = await this.cacheService.get<string>(challengeKey);
        if (!cachedRaw) {
            throw new BadRequestException('Passkey authentication challenge expired or invalid. Please try again.');
        }
        // Consume challenge before verification to prevent replay/race attacks
        await this.cacheService.del(challengeKey);

        let cachedChallenge: string;
        try {
            const parsed = typeof cachedRaw === 'string' ? JSON.parse(cachedRaw) : cachedRaw;
            cachedChallenge = parsed.challenge;
        } catch {
            cachedChallenge = cachedRaw;
        }

        const credentialId = response.id;
        const passkey = await this.passkeyRepo.findOne({
            where: { credentialId },
            relations: { user: true },
        });

        if (!passkey || !passkey.user) {
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: 'Passkey',
                identifier: credentialId || 'unknown-credential',
                reason: 'Unrecognized passkey credential',
                ipAddress: ctx?.ip ?? null,
                userAgent: ctx?.userAgent ?? null,
            });
            throw new UnauthorizedException('Unrecognized passkey credential. Please sign in with password or register this passkey.');
        }

        if (!passkey.user.isActive) {
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: 'Passkey',
                identifier: passkey.user.email ?? passkey.user.phone ?? passkey.userId,
                userId: passkey.userId,
                reason: 'Account disabled',
                ipAddress: ctx?.ip ?? null,
                userAgent: ctx?.userAgent ?? null,
            });
            throw new ForbiddenException('Account disabled');
        }
        if (passkey.user.lockedUntil && passkey.user.lockedUntil > new Date()) {
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: 'Passkey',
                identifier: passkey.user.email ?? passkey.user.phone ?? passkey.userId,
                userId: passkey.userId,
                reason: `Account locked until ${passkey.user.lockedUntil.toISOString()}`,
                ipAddress: ctx?.ip ?? null,
                userAgent: ctx?.userAgent ?? null,
            });
            throw new ForbiddenException(`Account locked until ${passkey.user.lockedUntil.toISOString()}`);
        }

        const rpID = this.getRpID(reqHost);
        const expectedOrigins = this.getAllowedOrigins(reqOrigin);

        let verification;
        try {
            verification = await verifyAuthenticationResponse({
                response,
                expectedChallenge: cachedChallenge,
                expectedOrigin: expectedOrigins,
                expectedRPID: rpID,
                credential: {
                    id: passkey.credentialId,
                    publicKey: new Uint8Array(Buffer.from(passkey.publicKey, 'base64url')),
                    counter: Number(passkey.counter),
                    transports: passkey.transports ? (passkey.transports.split(',') as any) : undefined,
                },
                requireUserVerification: true,
            });
        } catch (err: any) {
            this.logger.warn(`Passkey auth failed for user ${passkey.userId}: ${err.message}`);
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: 'Passkey',
                identifier: passkey.user.email ?? passkey.user.phone ?? passkey.userId,
                userId: passkey.userId,
                reason: err?.message || 'Passkey verification error',
                ipAddress: ctx?.ip ?? null,
                userAgent: ctx?.userAgent ?? null,
            });
            throw new UnauthorizedException(`Passkey authentication failed: ${err.message}`);
        }

        if (!verification.verified) {
            this.telegramAlerts?.notifyLogin({
                outcome: 'failure',
                method: 'Passkey',
                identifier: passkey.user.email ?? passkey.user.phone ?? passkey.userId,
                userId: passkey.userId,
                reason: 'Passkey verification failed',
                ipAddress: ctx?.ip ?? null,
                userAgent: ctx?.userAgent ?? null,
            });
            throw new UnauthorizedException('Passkey verification failed.');
        }

        // Update counter and lastUsedAt
        passkey.counter = verification.authenticationInfo.newCounter;
        passkey.lastUsedAt = new Date();
        await this.passkeyRepo.save(passkey);

        // Reset user failed attempts & update last login
        await this.usersService.setFailedAttempts(passkey.userId, 0, null);
        await this.usersService.setLastLogin(passkey.userId);

        void this.auditService.log({
            actorId: passkey.userId,
            action: 'auth.login.passkey',
            entity: 'user',
            entityId: passkey.userId,
            ipAddress: ctx?.ip ?? null,
            newValue: {
                credentialId: passkey.credentialId,
                friendlyName: passkey.friendlyName,
            },
        });
        this.telegramAlerts?.notifyLogin({
            outcome: 'success',
            method: 'Passkey',
            identifier: passkey.user.email ?? passkey.user.phone ?? passkey.userId,
            userId: passkey.userId,
            ipAddress: ctx?.ip ?? null,
            userAgent: ctx?.userAgent ?? null,
        });

        // Issue tokens
        return this.authService.issueTokensForUser(
            passkey.userId,
            passkey.user.email,
            passkey.user.phone,
            ctx || {},
        );
    }

    /**
     * List registered passkeys for a user.
     */
    async listUserPasskeys(userId: string) {
        const passkeys = await this.passkeyRepo.find({
            where: { userId },
            order: { createdAt: 'DESC' },
        });

        return passkeys.map((p) => ({
            id: p.id,
            credentialId: p.credentialId,
            friendlyName: p.friendlyName,
            deviceType: p.deviceType,
            backedUp: p.backedUp,
            lastUsedAt: p.lastUsedAt,
            createdAt: p.createdAt,
        }));
    }

    /**
     * Delete a passkey belonging to the user.
     */
    async deleteUserPasskey(userId: string, passkeyId: string) {
        const passkey = await this.passkeyRepo.findOne({
            where: { id: passkeyId, userId },
        });

        if (!passkey) {
            throw new NotFoundException('Passkey not found');
        }

        await this.passkeyRepo.remove(passkey);

        void this.auditService.log({
            actorId: userId,
            action: 'auth.passkey.deleted',
            entity: 'user_passkey',
            entityId: passkeyId,
            oldValue: {
                friendlyName: passkey.friendlyName,
                credentialId: passkey.credentialId,
            },
        });

        return { success: true, message: 'Passkey deleted successfully' };
    }

    /**
     * Rename a passkey.
     */
    async renameUserPasskey(userId: string, passkeyId: string, friendlyName: string) {
        const passkey = await this.passkeyRepo.findOne({
            where: { id: passkeyId, userId },
        });

        if (!passkey) {
            throw new NotFoundException('Passkey not found');
        }

        const oldName = passkey.friendlyName;
        passkey.friendlyName = friendlyName.trim();
        const updated = await this.passkeyRepo.save(passkey);

        void this.auditService.log({
            actorId: userId,
            action: 'auth.passkey.renamed',
            entity: 'user_passkey',
            entityId: passkeyId,
            oldValue: { friendlyName: oldName },
            newValue: { friendlyName: updated.friendlyName },
        });

        return {
            id: updated.id,
            friendlyName: updated.friendlyName,
            updatedAt: updated.updatedAt,
        };
    }

    /**
     * Admin: list passkeys for any user ID.
     */
    async adminListUserPasskeys(targetUserId: string) {
        return this.listUserPasskeys(targetUserId);
    }

    /**
     * Admin: revoke/delete a user's passkey.
     */
    async adminDeleteUserPasskey(targetUserId: string, passkeyId: string, adminId: string) {
        const passkey = await this.passkeyRepo.findOne({
            where: { id: passkeyId, userId: targetUserId },
        });

        if (!passkey) {
            throw new NotFoundException('Passkey not found');
        }

        await this.passkeyRepo.remove(passkey);

        void this.auditService.log({
            actorId: adminId,
            action: 'auth.passkey.admin_revoked',
            entity: 'user_passkey',
            entityId: passkeyId,
            oldValue: {
                userId: targetUserId,
                friendlyName: passkey.friendlyName,
                credentialId: passkey.credentialId,
            },
        });

        return { success: true, message: 'Passkey revoked by administrator' };
    }
}
