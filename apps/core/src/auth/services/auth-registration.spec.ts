import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';

import { createMockRepository } from '../../../test/mocks/repository.mock';
import { AuditService } from '../../audit/services/audit.service';
import { AppSetting } from '../../apps/entities/app-setting.entity';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { CacheService } from '../../cache/cache.service';
import { MailService } from '../../notifications/services/mail.service';
import { Role } from '../../rbac/entities/role.entity';
import { RbacService } from '../../rbac/services/rbac.service';
import { SystemConfig } from '../../system/entities/system-config.entity';
import { UsersService } from '../../users/services/users.service';
import { TenantsService } from '../../tenants/tenants.service';
import { EmailVerificationToken } from '../entities/email-verification-token.entity';
import { LoginAttempt } from '../entities/login-attempt.entity';
import { PasswordResetToken } from '../entities/password-reset-token.entity';
import { RefreshToken } from '../entities/refresh-token.entity';
import { UserPasskey } from '../entities/user-passkey.entity';
import { AuthService } from './auth.service';
import { MfaService } from './mfa.service';

describe('AuthService - Configurable App-Scoped Self-Registration', () => {
    let service: AuthService;
    let users: Record<string, jest.Mock>;
    let rbac: Record<string, jest.Mock>;
    let mail: { send: jest.Mock };
    let appRepo: ReturnType<typeof createMockRepository>;
    let systemConfigRepo: ReturnType<typeof createMockRepository>;
    let roleRepo: ReturnType<typeof createMockRepository>;
    let evtRepo: ReturnType<typeof createMockRepository>;
    let refreshRepo: ReturnType<typeof createMockRepository>;
    let appAccess: { assignUserToApp: jest.Mock };
    let tenantsService: { findByRef: jest.Mock; ensureMembership: jest.Mock };

    beforeEach(async () => {
        users = {
            create: jest.fn().mockImplementation(async (dto) => ({
                id: 'new-user-1',
                email: dto.email ?? null,
                phone: dto.phone ?? null,
                fullName: dto.fullName ?? null,
                isActive: true,
                isEmailVerified: dto.isEmailVerified ?? false,
                isPhoneVerified: dto.isPhoneVerified ?? false,
                mustChangePassword: false,
            })),
            findByIdOrFail: jest.fn().mockResolvedValue({
                id: 'new-user-1',
                email: 'student@school.edu',
                phone: null,
                fullName: 'Dara Student',
                avatarUrl: '/auth/avatars/cute/cute-123.svg',
                mustChangePassword: false,
            }),
        };
        rbac = {
            assignRoleToUser: jest.fn().mockResolvedValue(undefined),
            getUserRoleCodes: jest.fn().mockResolvedValue(['STUDENT']),
        };
        mail = { send: jest.fn().mockResolvedValue(undefined) };
        appRepo = createMockRepository<AppSetting>();
        systemConfigRepo = createMockRepository<SystemConfig>();
        roleRepo = createMockRepository<Role>();
        evtRepo = createMockRepository<EmailVerificationToken>();
        refreshRepo = createMockRepository<RefreshToken>();
        refreshRepo.create.mockImplementation((d) => d);
        refreshRepo.save.mockResolvedValue({ id: 'rt-1' });
        evtRepo.create.mockImplementation((d) => d);
        evtRepo.save.mockResolvedValue({ id: 'evt-1' });

        appAccess = {
            assignUserToApp: jest.fn().mockResolvedValue({
                appCode: 'shortcourse',
                userId: 'new-user-1',
                assigned: true,
            }),
        };

        tenantsService = {
            findByRef: jest.fn().mockResolvedValue(null),
            ensureMembership: jest.fn().mockResolvedValue(undefined),
        };
        const module = await Test.createTestingModule({
            providers: [
                AuthService,
                { provide: UsersService, useValue: users },
                { provide: RbacService, useValue: rbac },
                { provide: JwtService, useValue: { signAsync: jest.fn().mockResolvedValue('jwt.tok') } },
                {
                    provide: ConfigService,
                    useValue: {
                        get: jest.fn((k: string) => {
                            if (k === 'JWT_ACCESS_SECRET') return 'a'.repeat(32);
                            if (k === 'JWT_REFRESH_SECRET') return 'b'.repeat(32);
                            if (k === 'APP_WEB_URL') return 'http://localhost:4000';
                            return undefined;
                        }),
                    },
                },
                { provide: MailService, useValue: mail },
                { provide: AuditService, useValue: { log: jest.fn() } },
                { provide: MfaService, useValue: { isEnabled: jest.fn().mockResolvedValue(false) } },
                { provide: CacheService, useValue: { get: jest.fn(), set: jest.fn(), del: jest.fn() } },
                { provide: getRepositoryToken(RefreshToken), useValue: refreshRepo },
                { provide: getRepositoryToken(LoginAttempt), useValue: createMockRepository<LoginAttempt>() },
                { provide: getRepositoryToken(EmailVerificationToken), useValue: evtRepo },
                { provide: getRepositoryToken(PasswordResetToken), useValue: createMockRepository<PasswordResetToken>() },
                { provide: getRepositoryToken(UserPasskey), useValue: createMockRepository<UserPasskey>() },
                { provide: getRepositoryToken(AppSetting), useValue: appRepo },
                { provide: getRepositoryToken(SystemConfig), useValue: systemConfigRepo },
                { provide: getRepositoryToken(Role), useValue: roleRepo },
                { provide: UserAppAccessService, useValue: appAccess },
                { provide: TenantsService, useValue: tenantsService },
            ],
        }).compile();

        service = module.get(AuthService);
    });

    it('registers user into target app with configured app defaultRegisterRoles and assigns app access', async () => {
        appRepo.findOne.mockResolvedValue({
            id: 'app-sc',
            appCode: 'shortcourse',
            name: 'Short Course Portal',
            registrationEnabled: true,
            emailVerificationRequired: false,
            defaultRegisterRoles: ['STUDENT', 'COURSE_MEMBER'],
            autoAssignOnRegister: true,
        });
        systemConfigRepo.findOne.mockResolvedValue({
            id: 'default',
            allowSelfRegistration: true,
            requireEmailVerificationOnRegister: true,
            defaultRegisterRoles: ['GUEST'],
        });
        roleRepo.find.mockResolvedValue([
            { id: 'r1', code: 'STUDENT' },
            { id: 'r2', code: 'COURSE_MEMBER' },
        ]);

        const res = await service.registerCustomer(
            {
                email: 'student@school.edu',
                password: 'Str0ngPass!2026',
                fullName: 'Dara Student',
                appCode: 'shortcourse',
            },
            { ip: '127.0.0.1' },
        );

        expect(users.create).toHaveBeenCalledWith(
            expect.objectContaining({
                email: 'student@school.edu',
                password: 'Str0ngPass!2026',
            }),
        );
        expect(rbac.assignRoleToUser).toHaveBeenCalledWith('new-user-1', 'STUDENT', 'new-user-1');
        expect(rbac.assignRoleToUser).toHaveBeenCalledWith('new-user-1', 'COURSE_MEMBER', 'new-user-1');
        expect(appAccess.assignUserToApp).toHaveBeenCalledWith('shortcourse', 'new-user-1', 'new-user-1');
        expect(res.verificationRequired).toBe(false);
        expect(res.accessToken).toBe('jwt.tok');
        expect(res.appCode).toBe('shortcourse');
        expect(res.assignedRoles).toEqual(['STUDENT', 'COURSE_MEMBER']);
        expect(mail.send).not.toHaveBeenCalled();
    });

    it('uses global defaultRegisterRoles when app does not override defaultRegisterRoles and sends verify email when required', async () => {
        appRepo.findOne.mockResolvedValue({
            id: 'app-cl',
            appCode: 'clinic-prod',
            name: 'Clinic Prod',
            registrationEnabled: true,
            emailVerificationRequired: true,
            defaultRegisterRoles: [],
            autoAssignOnRegister: true,
        });
        systemConfigRepo.findOne.mockResolvedValue({
            id: 'default',
            allowSelfRegistration: true,
            requireEmailVerificationOnRegister: true,
            defaultRegisterRoles: ['MEMBER'],
        });
        roleRepo.find.mockResolvedValue([{ id: 'r-member', code: 'MEMBER' }]);

        const res = await service.registerCustomer(
            {
                email: 'patient@clinic.local',
                password: 'Str0ngPass!2026',
                fullName: 'Sokha',
                appCode: 'clinic-prod',
            },
            {},
        );

        expect(rbac.assignRoleToUser).toHaveBeenCalledWith('new-user-1', 'MEMBER', 'new-user-1');
        expect(appAccess.assignUserToApp).toHaveBeenCalledWith('clinic-prod', 'new-user-1', 'new-user-1');
        expect(res.verificationRequired).toBe(true);
        expect(res.accessToken).toBeUndefined();
        expect(mail.send).toHaveBeenCalledWith(
            expect.objectContaining({
                to: 'patient@clinic.local',
                text: expect.stringContaining('app=clinic-prod'),
            }),
        );
    });

    it('blocks registration when app.registrationEnabled is false', async () => {
        appRepo.findOne.mockResolvedValue({
            id: 'app-closed',
            appCode: 'internal-hr',
            name: 'Internal HR',
            registrationEnabled: false,
            emailVerificationRequired: true,
            defaultRegisterRoles: [],
            autoAssignOnRegister: true,
        });

        await expect(
            service.registerCustomer(
                {
                    email: 'outsider@example.com',
                    password: 'Str0ngPass!2026',
                    fullName: 'Outsider',
                    appCode: 'internal-hr',
                },
                {},
            ),
        ).rejects.toThrow(ForbiddenException);
        expect(users.create).not.toHaveBeenCalled();
    });

    it('blocks global registration when system allowSelfRegistration is false', async () => {
        systemConfigRepo.findOne.mockResolvedValue({
            id: 'default',
            allowSelfRegistration: false,
            requireEmailVerificationOnRegister: true,
            defaultRegisterRoles: ['GUEST'],
        });

        await expect(
            service.registerCustomer(
                {
                    email: 'user@example.com',
                    password: 'Str0ngPass!2026',
                    fullName: 'Test User',
                },
                {},
            ),
        ).rejects.toThrow(ForbiddenException);
    });

    it('throws NotFoundException when appCode refers to an unknown application', async () => {
        appRepo.findOne.mockResolvedValue(null);

        await expect(
            service.registerCustomer(
                {
                    email: 'user@example.com',
                    password: 'Str0ngPass!2026',
                    fullName: 'Test User',
                    appCode: 'missing-app',
                },
                {},
            ),
        ).rejects.toThrow(NotFoundException);
    });

    it('allows registration when workspace allowSelfRegistration is null (inherit app policy) and enrolls user in tenant', async () => {
        appRepo.findOne.mockResolvedValue({
            id: 'app-sokha',
            appCode: 'sokha-pos',
            name: 'sokha-pos',
            tenantId: 'tenant-sokha',
            registrationEnabled: true,
            emailVerificationRequired: false,
            defaultRegisterRoles: ['CASHIER'],
            autoAssignOnRegister: true,
        });
        tenantsService.findByRef.mockResolvedValue({
            id: 'tenant-sokha',
            slug: 'sokha-labs',
            isActive: true,
            allowSelfRegistration: null,
            requireEmailVerification: null,
        });
        roleRepo.find.mockResolvedValue([{ id: 'r-cashier', code: 'CASHIER' }]);
        users.setPrimaryTenant = jest.fn().mockResolvedValue(undefined);

        const res = await service.registerCustomer(
            {
                email: 'cashier@sokha.com',
                password: 'Str0ngPass!2026',
                fullName: 'Sokha Cashier',
                appCode: 'sokha-pos',
            },
            {},
        );

        expect(res.userId).toBe('new-user-1');
        expect(res.assignedRoles).toEqual(['CASHIER']);
        expect(tenantsService.ensureMembership).toHaveBeenCalledWith(
            'tenant-sokha',
            'new-user-1',
            'MEMBER',
            'new-user-1',
        );
    });

    it('blocks registration when workspace explicitly sets allowSelfRegistration=false', async () => {
        appRepo.findOne.mockResolvedValue({
            id: 'app-sokha',
            appCode: 'sokha-pos',
            name: 'sokha-pos',
            tenantId: 'tenant-sokha',
            registrationEnabled: true,
            emailVerificationRequired: false,
            defaultRegisterRoles: ['CASHIER'],
            autoAssignOnRegister: true,
        });
        tenantsService.findByRef.mockResolvedValue({
            id: 'tenant-sokha',
            slug: 'sokha-labs',
            name: 'Sokha Labs',
            isActive: true,
            allowSelfRegistration: false,
            requireEmailVerification: null,
        });

        await expect(
            service.registerCustomer(
                {
                    email: 'blocked@sokha.com',
                    password: 'Str0ngPass!2026',
                    fullName: 'Blocked',
                    appCode: 'sokha-pos',
                },
                {},
            ),
        ).rejects.toThrow('Self-registration is disabled at workspace level for "Sokha Labs"');
    });

    it('rejects mismatched dto.appCode when explicitAppContext is already set', async () => {
        await expect(
            service.registerCustomer(
                {
                    email: 'attacker@example.com',
                    password: 'Str0ngPass!2026',
                    fullName: 'Attacker',
                    appCode: 'other-app',
                },
                {},
                { id: 'app-ctx', appCode: 'expected-app' } as AppSetting,
            ),
        ).rejects.toThrow(ForbiddenException);
        expect(users.create).not.toHaveBeenCalled();
    });
});
