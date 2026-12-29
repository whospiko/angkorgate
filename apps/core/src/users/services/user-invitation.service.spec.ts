import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { AuditService } from '../../audit/services/audit.service';
import { UserInvitationToken } from '../../auth/entities/user-invitation-token.entity';
import { hashSha256 } from '../../common/utils/crypto.util';
import { MailService } from '../../notifications/services/mail.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { User } from '../entities/user.entity';
import { UserInvitationService } from './user-invitation.service';

describe('UserInvitationService', () => {
    let service: UserInvitationService;
    let userRepo: ReturnType<typeof createMockRepository>;
    let inviteRepo: ReturnType<typeof createMockRepository>;
    let rbacService: { replaceUserRoles: jest.Mock; getUserRoleCodes: jest.Mock; hasPermission: jest.Mock };
    let appAccessService: { validateAppCodes: jest.Mock; setUserApps: jest.Mock };
    let mailService: { send: jest.Mock };
    let auditService: { log: jest.Mock };
    let mockDataSource: { transaction: jest.Mock };

    beforeEach(async () => {
        userRepo = createMockRepository<User>();
        inviteRepo = createMockRepository<UserInvitationToken>();

        const qb = {
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            getOne: jest.fn().mockResolvedValue(null),
        };
        userRepo.createQueryBuilder.mockReturnValue(qb as never);

        rbacService = {
            replaceUserRoles: jest.fn().mockResolvedValue(undefined),
            getUserRoleCodes: jest.fn().mockResolvedValue(['DOCTOR']),
            hasPermission: jest.fn().mockResolvedValue(true),
        };
        appAccessService = {
            validateAppCodes: jest.fn().mockResolvedValue([]),
            setUserApps: jest.fn().mockResolvedValue([]),
        };
        mailService = { send: jest.fn().mockResolvedValue(undefined) };
        auditService = { log: jest.fn().mockResolvedValue(undefined) };

        mockDataSource = {
            transaction: jest.fn().mockImplementation(async (cb) => {
                const manager = {
                    getRepository: jest.fn((entity) => {
                        if (entity === User) return userRepo;
                        if (entity === UserInvitationToken) return inviteRepo;
                        return userRepo;
                    }),
                };
                return cb(manager);
            }),
        };

        const module = await Test.createTestingModule({
            providers: [
                UserInvitationService,
                { provide: getRepositoryToken(User), useValue: userRepo },
                { provide: getRepositoryToken(UserInvitationToken), useValue: inviteRepo },
                { provide: RbacService, useValue: rbacService },
                { provide: UserAppAccessService, useValue: appAccessService },
                { provide: MailService, useValue: mailService },
                { provide: AuditService, useValue: auditService },
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn((key: string) =>
                            key === 'APP_WEB_URL' ? 'http://localhost:4000' : undefined,
                        ),
                    },
                },
                { provide: DataSource, useValue: mockDataSource },
            ],
        }).compile();

        service = module.get(UserInvitationService);
    });

    describe('inviteUser', () => {
        it('creates an inactive user, stores hashed token, assigns roles, and sends invite email', async () => {
            userRepo.create.mockImplementation((d) => d);
            userRepo.save.mockImplementation((d) =>
                Promise.resolve({ id: 'u-1', createdAt: new Date(), updatedAt: new Date(), ...d }),
            );
            inviteRepo.create.mockImplementation((d) => d);
            inviteRepo.save.mockImplementation((d) => Promise.resolve({ id: 'inv-1', ...d }));

            const result = await service.inviteUser(
                { email: 'Doctor@AngkorGate.local', roles: ['DOCTOR'], appCodes: ['clinic'], expiresInHours: 48 },
                'admin-1',
                '127.0.0.1',
            );

            expect(result.user.email).toBe('doctor@angkorgate.local');
            expect(result.user.isActive).toBe(false);
            expect(result.user.isEmailVerified).toBe(false);
            expect(result.user.roles).toEqual(['DOCTOR']);
            expect(rbacService.replaceUserRoles).toHaveBeenCalledWith('u-1', ['DOCTOR'], 'admin-1');
            expect(appAccessService.validateAppCodes).toHaveBeenCalledWith(['clinic']);
            expect(appAccessService.setUserApps).toHaveBeenCalledWith('u-1', ['clinic'], 'admin-1');
            expect(inviteRepo.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    userId: 'u-1',
                    email: 'doctor@angkorgate.local',
                    invitedById: 'admin-1',
                }),
            );
            expect(mailService.send).toHaveBeenCalledWith(
                expect.objectContaining({
                    to: 'doctor@angkorgate.local',
                    html: expect.stringContaining('http://localhost:4000/auth/accept-invite?token='),
                }),
            );
        });

        it('throws ConflictException when an active user with the email already exists', async () => {
            const qb = {
                where: jest.fn().mockReturnThis(),
                andWhere: jest.fn().mockReturnThis(),
                getOne: jest.fn().mockResolvedValue({
                    id: 'u-existing',
                    email: 'active@angkorgate.local',
                    isActive: true,
                    isEmailVerified: true,
                }),
            };
            userRepo.createQueryBuilder.mockReturnValue(qb as never);

            await expect(
                service.inviteUser({ email: 'active@angkorgate.local' }, 'admin-1'),
            ).rejects.toThrow(ConflictException);
        });

        it('rejects assigning roles on invite when non-admin caller lacks role:write', async () => {
            rbacService.hasPermission.mockResolvedValue(false);
            await expect(
                service.inviteUser(
                    { email: 'new@angkorgate.local', roles: ['DOCTOR'] },
                    'user-1',
                    '127.0.0.1',
                    { userId: 'user-1', roles: ['DEVELOPER'] },
                ),
            ).rejects.toThrow(ForbiddenException);
            expect(rbacService.hasPermission).toHaveBeenCalledWith('user-1', 'role:write');
        });

        it('allows assigning roles on invite for platform admin without checking role:write', async () => {
            rbacService.hasPermission.mockResolvedValue(false);
            userRepo.create.mockImplementation((d) => d);
            userRepo.save.mockImplementation((d) =>
                Promise.resolve({ id: 'u-2', createdAt: new Date(), updatedAt: new Date(), ...d }),
            );
            inviteRepo.create.mockImplementation((d) => d);
            inviteRepo.save.mockImplementation((d) => Promise.resolve({ id: 'inv-2', ...d }));

            const res = await service.inviteUser(
                { email: 'admin-invite@angkorgate.local', roles: ['DOCTOR'] },
                'admin-1',
                '127.0.0.1',
                { userId: 'admin-1', roles: ['ADMIN'] },
            );
            expect(res.user.email).toBe('admin-invite@angkorgate.local');
            expect(rbacService.hasPermission).not.toHaveBeenCalled();
        });
    });

    describe('acceptInvite', () => {
        it('validates token, sets password, activates user, and marks token used', async () => {
            const rawToken = 'valid-invitation-token-123456';
            inviteRepo.findOne.mockResolvedValue({
                id: 'inv-1',
                userId: 'u-1',
                email: 'invited@angkorgate.local',
                tokenHash: hashSha256(rawToken),
                expiresAt: new Date(Date.now() + 60_000),
                usedAt: null,
            });

            const result = await service.acceptInvite(rawToken, 'StrongPass!2026', '127.0.0.1');

            expect(result.email).toBe('invited@angkorgate.local');
            expect(userRepo.update).toHaveBeenCalledWith(
                'u-1',
                expect.objectContaining({
                    isActive: true,
                    isEmailVerified: true,
                    mustChangePassword: false,
                    failedAttempts: 0,
                    lockedUntil: null,
                }),
            );
            expect(inviteRepo.update).toHaveBeenCalled();
        });

        it('throws BadRequestException for invalid token', async () => {
            inviteRepo.findOne.mockResolvedValue(null);
            await expect(service.acceptInvite('missing-token-1234567890', 'StrongPass!2026')).rejects.toThrow(
                BadRequestException,
            );
        });

        it('throws BadRequestException for expired token', async () => {
            inviteRepo.findOne.mockResolvedValue({
                id: 'inv-1',
                userId: 'u-1',
                email: 'invited@angkorgate.local',
                expiresAt: new Date(Date.now() - 10_000),
                usedAt: null,
            });
            await expect(service.acceptInvite('expired-token-1234567890', 'StrongPass!2026')).rejects.toThrow(
                BadRequestException,
            );
        });

        it('throws BadRequestException for already used token', async () => {
            inviteRepo.findOne.mockResolvedValue({
                id: 'inv-1',
                userId: 'u-1',
                email: 'invited@angkorgate.local',
                expiresAt: new Date(Date.now() + 60_000),
                usedAt: new Date(),
            });
            await expect(service.acceptInvite('used-token-123456789012', 'StrongPass!2026')).rejects.toThrow(
                BadRequestException,
            );
        });
    });
});
