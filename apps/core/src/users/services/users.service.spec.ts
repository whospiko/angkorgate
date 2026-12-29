import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ConflictException, NotFoundException, BadRequestException } from '@nestjs/common';
import { DataSource, IsNull } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from '../entities/user.entity';
import { RefreshToken } from '../../auth/entities/refresh-token.entity';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { UsersService } from './users.service';
import { AuditService } from '../../audit/services/audit.service';
import { UserAppAccessService } from '../../apps/user-app-access.service';
import { TenantScopeService } from '../../tenants/tenant-scope.service';
import { TenantsService } from '../../tenants/tenants.service';
import { CacheService } from '../../cache/cache.service';

describe('UsersService', () => {
    let service: UsersService;
    let repo: ReturnType<typeof createMockRepository>;
    let refreshRepo: ReturnType<typeof createMockRepository>;
    let cacheService: { del: jest.Mock; delByPattern: jest.Mock };
    let mockDataSource: any;
    let appAccessService: { validateAppCodes: jest.Mock; setUserApps: jest.Mock };
    let tenantScopeService: {
        resolveScope: jest.Mock;
        assertUserManageAccess: jest.Mock;
        assertTargetTenantWritable: jest.Mock;
        resolveUserProvisioningTenantId: jest.Mock;
        assertAppCodeWritable: jest.Mock;
        getVisibleUserIds: jest.Mock;
    };
    let tenantsService: {
        findByRefOrFail: jest.Mock;
        findByRef: jest.Mock;
        ensureMembership: jest.Mock;
        removeMembership: jest.Mock;
        assertTenantAdmin: jest.Mock;
    };

    beforeEach(async () => {
        repo = createMockRepository<User>();
        refreshRepo = createMockRepository<RefreshToken>();
        cacheService = {
            del: jest.fn().mockResolvedValue(undefined),
            delByPattern: jest.fn().mockResolvedValue(undefined),
        };
        mockDataSource = {
            getRepository: jest.fn((entity) => (entity === RefreshToken ? refreshRepo : repo)),
            transaction: jest.fn().mockImplementation(async (cb) => {
                const manager = {
                    query: jest.fn().mockResolvedValue([]),
                    createQueryBuilder: jest.fn().mockReturnValue({
                        update: jest.fn().mockReturnThis(),
                        set: jest.fn().mockReturnThis(),
                        where: jest.fn().mockReturnThis(),
                        execute: jest.fn().mockResolvedValue({ affected: 1 }),
                    }),
                    getRepository: jest.fn().mockReturnValue(repo),
                };
                return cb(manager);
            }),
        };

        appAccessService = {
            validateAppCodes: jest.fn().mockResolvedValue([]),
            setUserApps: jest.fn().mockResolvedValue([]),
        };
        tenantScopeService = {
            resolveScope: jest.fn().mockResolvedValue({
                userId: 'admin-1',
                roles: ['SUPER_ADMIN'],
                isPlatformAdmin: true,
                tenant: { id: 'tenant-a', slug: 'workspace-a' },
                memberRole: 'PLATFORM_ADMIN',
                canManageTenantAll: true,
                accessibleAppCodes: null,
                appOwnerFiltered: false,
            }),
            assertUserManageAccess: jest.fn().mockResolvedValue(undefined),
            assertTargetTenantWritable: jest.fn().mockResolvedValue({
                id: 'tenant-b',
                slug: 'workspace-b',
                isActive: true,
            }),
            resolveUserProvisioningTenantId: jest.fn().mockReturnValue(null),
            assertAppCodeWritable: jest.fn(),
            getVisibleUserIds: jest.fn().mockResolvedValue(null),
        };
        tenantsService = {
            findByRefOrFail: jest.fn().mockResolvedValue({ id: 'tenant-a', slug: 'workspace-a', ownerUserId: 'other-owner' }),
            findByRef: jest.fn().mockResolvedValue({ id: 'tenant-a', slug: 'workspace-a', ownerUserId: 'other-owner' }),
            ensureMembership: jest.fn().mockResolvedValue(undefined),
            removeMembership: jest.fn().mockResolvedValue(undefined),
            assertTenantAdmin: jest.fn().mockResolvedValue('OWNER'),
        };

        const module = await Test.createTestingModule({
            providers: [
                UsersService,
                { provide: getRepositoryToken(User), useValue: repo },
                { provide: AuditService, useValue: { log: jest.fn() } },
                { provide: DataSource, useValue: mockDataSource },
                { provide: UserAppAccessService, useValue: appAccessService },
                { provide: TenantScopeService, useValue: tenantScopeService },
                { provide: TenantsService, useValue: tenantsService },
                { provide: CacheService, useValue: cacheService },
            ],
        }).compile();

        service = module.get(UsersService);
    });

    describe('create', () => {
        it('always bcrypt-hashes password even when it contains "hash" or starts with "$2"', async () => {
            const dto = { email: 'a@b.com', password: 'hashed-value' };
            repo.findOne.mockResolvedValue(null);
            repo.create.mockImplementation((d) => d);
            repo.save.mockImplementation((d) => Promise.resolve({ id: 'u1', ...d }));

            const result = await service.create(dto);

            const savedArg = repo.save.mock.calls[0][0];
            expect(savedArg.email).toBe('a@b.com');
            expect(savedArg.isActive).toBe(true);
            expect(savedArg.passwordHash).not.toBe('hashed-value');
            expect(savedArg.passwordHash).toMatch(/^\$2[aby]\$12\$/);
            expect(await bcrypt.compare('hashed-value', savedArg.passwordHash)).toBe(true);
            expect(result.id).toBe('u1');
            expect(result).not.toHaveProperty('passwordHash');
            expect(result.avatarUrl).toMatch(/\/auth\/avatars\/cute\/.+\.svg$/);

            repo.save.mockClear();
            await service.create({ email: 'b@b.com', password: '$2b$12$spoofedplaintext' });
            const secondSaved = repo.save.mock.calls[0][0];
            expect(secondSaved.passwordHash).not.toBe('$2b$12$spoofedplaintext');
            expect(await bcrypt.compare('$2b$12$spoofedplaintext', secondSaved.passwordHash)).toBe(true);
        });

        it('assigns distinct cute default avatars across newly created users', async () => {
            repo.findOne.mockResolvedValue(null);
            repo.create.mockImplementation((d) => d);
            let idx = 0;
            repo.save.mockImplementation((d) => Promise.resolve({ id: `u-${++idx}`, ...d }));

            const first = await service.create({ email: 'first@b.com', password: 'hashed-value' });
            const second = await service.create({ email: 'second@b.com', password: 'hashed-value' });

            expect(first.avatarUrl).toMatch(/\/auth\/avatars\/cute\/cute-[0-9a-f]+\.svg$/);
            expect(second.avatarUrl).toMatch(/\/auth\/avatars\/cute\/cute-[0-9a-f]+\.svg$/);
            expect(first.avatarUrl).not.toBe(second.avatarUrl);
        });

        it('rejects unsafe avatarUrl on create', async () => {
            repo.findOne.mockResolvedValue(null);

            await expect(
                service.create({
                    email: 'bad@b.com',
                    password: 'hashed-value',
                    avatarUrl: 'javascript:alert(1)',
                }),
            ).rejects.toThrow(BadRequestException);
        });

        it('validates and assigns appCodes when creating a user', async () => {
            repo.findOne.mockResolvedValue(null);
            repo.create.mockImplementation((d) => d);
            repo.save.mockImplementation((d) => Promise.resolve({ id: 'u1', ...d }));

            await service.create(
                { email: 'a@b.com', password: 'hashed-value', appCodes: ['clinic'] },
                'admin-1',
            );

            expect(appAccessService.validateAppCodes).toHaveBeenCalledWith(['clinic']);
            expect(appAccessService.setUserApps).toHaveBeenCalledWith('u1', ['clinic'], 'admin-1');
        });

        it('throws ConflictException if email exists', async () => {
            repo.createQueryBuilder.mockReturnValue({
                where: jest.fn().mockReturnThis(),
                andWhere: jest.fn().mockReturnThis(),
                getExists: jest.fn().mockResolvedValue(true),
            });

            await expect(
                service.create({ email: 'dup@b.com', password: 'x' }),
            ).rejects.toThrow(ConflictException);
        });

        it('throws ConflictException if phone exists', async () => {
            repo.createQueryBuilder
                .mockReturnValueOnce({
                    where: jest.fn().mockReturnThis(),
                    andWhere: jest.fn().mockReturnThis(),
                    getExists: jest.fn().mockResolvedValue(false), // email clean
                })
                .mockReturnValueOnce({
                    where: jest.fn().mockReturnThis(),
                    andWhere: jest.fn().mockReturnThis(),
                    getExists: jest.fn().mockResolvedValue(true), // phone dup
                });

            await expect(
                service.create({ email: 'clean@b.com', phone: '+855123', password: 'x' }),
            ).rejects.toThrow(ConflictException);
        });
    });

    describe('findByIdOrFail', () => {
        it('returns the user when found', async () => {
            repo.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com' });
            const user = await service.findByIdOrFail('u1');
            expect(user.id).toBe('u1');
        });

        it('throws NotFoundException when missing', async () => {
            repo.findOne.mockResolvedValue(null);
            await expect(service.findByIdOrFail('nope')).rejects.toThrow(
                NotFoundException,
            );
        });
    });

    describe('exists', () => {
        it('returns true when count > 0', async () => {
            repo.count.mockResolvedValue(1);
            expect(await service.exists('u1')).toBe(true);
        });

        it('returns false when count === 0', async () => {
            repo.count.mockResolvedValue(0);
            expect(await service.exists('u1')).toBe(false);
        });
    });

    describe('narrow API methods', () => {
        it('getEmail returns just the email', async () => {
            repo.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com' });
            expect(await service.getEmail('u1')).toBe('a@b.com');
        });

        it('getEmail returns null when no user', async () => {
            repo.findOne.mockResolvedValue(null);
            expect(await service.getEmail('u1')).toBeNull();
        });
    });

    describe('remove (soft delete)', () => {
        it('unlinks employees, cleans memberships/app-access, and soft-deletes the user', async () => {
            repo.findOne.mockResolvedValue({ id: 'u1', email: 'test@example.com' });
            repo.softDelete.mockResolvedValue({ affected: 1 });

            await service.remove('u1');

            expect(mockDataSource.transaction).toHaveBeenCalled();
            expect(repo.delete).toHaveBeenCalledWith({ userId: 'u1' });
            expect(repo.softDelete).toHaveBeenCalledWith('u1');
        });

        it('throws NotFoundException when user does not exist', async () => {
            repo.findOne.mockResolvedValue(null);
            await expect(service.remove('missing')).rejects.toThrow(NotFoundException);
        });
    });

    describe('findAll with appCode filter', () => {
        const makeListQb = () => {
            const subQb = {
                select: jest.fn().mockReturnThis(),
                from: jest.fn().mockReturnThis(),
                innerJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                andWhere: jest.fn().mockReturnThis(),
                getQuery: jest.fn().mockReturnValue('(SELECT 1)'),
            };
            const qb = {
                subQuery: jest.fn().mockReturnValue(subQb),
                andWhere: jest.fn().mockReturnThis(),
                orderBy: jest.fn().mockReturnThis(),
                skip: jest.fn().mockReturnThis(),
                take: jest.fn().mockReturnThis(),
                getManyAndCount: jest.fn().mockResolvedValue([[], 0]),
            };
            return { qb, subQb };
        };

        it('applies NOT EXISTS subquery when appCode is _global', async () => {
            const { qb } = makeListQb();
            repo.createQueryBuilder.mockReturnValue(qb);

            await service.findAll({ appCode: '_global' });

            expect(qb.andWhere).toHaveBeenCalledWith(
                expect.stringContaining('NOT EXISTS'),
            );
        });

        it('applies EXISTS subquery with appCode when filtering a specific app', async () => {
            const { qb, subQb } = makeListQb();
            repo.createQueryBuilder.mockReturnValue(qb);

            await service.findAll({ appCode: 'clinic-app' });

            expect(subQb.andWhere).toHaveBeenCalledWith('app.appCode = :filterAppCode');
            expect(qb.andWhere).toHaveBeenCalledWith(
                expect.stringContaining('EXISTS'),
                { filterAppCode: 'clinic-app' },
            );
        });
    });

    describe('transferWorkspace', () => {
        it('moves primaryTenantId and workspace membership from source to target workspace', async () => {
            repo.findOne
                .mockResolvedValueOnce({
                    id: 'u-target',
                    email: 'user@example.com',
                    primaryTenantId: 'tenant-a',
                })
                .mockResolvedValueOnce({
                    id: 'u-target',
                    email: 'user@example.com',
                    primaryTenantId: 'tenant-b',
                });
            repo.update.mockResolvedValue({ affected: 1 });

            const result = await service.transferWorkspace(
                'u-target',
                'workspace-b',
                undefined,
                'admin-1',
                { userId: 'admin-1', roles: ['SUPER_ADMIN'], tenantRef: 'tenant-a' },
            );

            expect(repo.update).toHaveBeenCalledWith('u-target', { primaryTenantId: 'tenant-b' });
            expect(tenantsService.ensureMembership).toHaveBeenCalledWith(
                'tenant-b',
                'u-target',
                'MEMBER',
                'admin-1',
            );
            expect(tenantsService.removeMembership).toHaveBeenCalledWith('tenant-a', 'u-target');
            expect(result.previousTenantId).toBe('tenant-a');
            expect(result.targetTenantId).toBe('tenant-b');
            expect(result.user.primaryTenantId).toBe('tenant-b');
        });

        it('rejects transferring the primary owner out of source workspace', async () => {
            repo.findOne.mockResolvedValueOnce({
                id: 'owner-1',
                email: 'owner@example.com',
                primaryTenantId: 'tenant-a',
            });
            tenantsService.findByRef.mockResolvedValueOnce({
                id: 'tenant-a',
                slug: 'workspace-a',
                ownerUserId: 'owner-1',
            });

            await expect(
                service.transferWorkspace(
                    'owner-1',
                    'workspace-b',
                    undefined,
                    'admin-1',
                    { userId: 'admin-1', roles: ['SUPER_ADMIN'], tenantRef: 'tenant-a' },
                ),
            ).rejects.toThrow(BadRequestException);
        });
    });

    describe('lifecycle session revocation hardening', () => {
        it('revokes refresh tokens and invalidates RBAC cache on adminResetPassword', async () => {
            repo.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com', isActive: true });
            repo.update.mockResolvedValue({ affected: 1 });
            refreshRepo.update.mockResolvedValue({ affected: 2 });

            await service.adminResetPassword('u1', 'NewStrongPass!2026', true);

            expect(refreshRepo.update).toHaveBeenCalledWith(
                { userId: 'u1', revokedAt: IsNull() },
                expect.objectContaining({ revokedReason: 'password_reset' }),
            );
            expect(cacheService.delByPattern).toHaveBeenCalledWith('rbac:*:u1*');
        });

        it('revokes refresh tokens and invalidates RBAC cache on setActive(false)', async () => {
            repo.findOne.mockResolvedValue({ id: 'u1', email: 'a@b.com', isActive: true });
            repo.update.mockResolvedValue({ affected: 1 });
            refreshRepo.update.mockResolvedValue({ affected: 1 });

            await service.setActive('u1', false);

            expect(refreshRepo.update).toHaveBeenCalledWith(
                { userId: 'u1', revokedAt: IsNull() },
                expect.objectContaining({ revokedReason: 'user_deactivated' }),
            );
            expect(cacheService.delByPattern).toHaveBeenCalledWith('rbac:*:u1*');
        });

        it('resets isEmailVerified and revokes refresh tokens when email changes in update()', async () => {
            repo.findOne.mockResolvedValue({
                id: 'u1',
                email: 'old@b.com',
                isEmailVerified: true,
                isActive: true,
            });
            repo.createQueryBuilder.mockReturnValue({
                where: jest.fn().mockReturnThis(),
                andWhere: jest.fn().mockReturnThis(),
                getExists: jest.fn().mockResolvedValue(false),
            });
            repo.save.mockImplementation(async (u) => u);
            refreshRepo.update.mockResolvedValue({ affected: 1 });

            const updated = await service.update('u1', {
                email: 'new@b.com',
                isEmailVerified: true,
            });

            expect(updated.email).toBe('new@b.com');
            expect(updated.isEmailVerified).toBe(false);
            expect(refreshRepo.update).toHaveBeenCalledWith(
                { userId: 'u1', revokedAt: IsNull() },
                expect.objectContaining({ revokedReason: 'email_changed' }),
            );
        });
    });
});