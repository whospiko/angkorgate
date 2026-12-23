import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createMockRepository } from '../../test/mocks/repository.mock';
import { CacheService } from '../cache/cache.service';
import { RbacService } from '../rbac/services/rbac.service';
import { ScopesService } from '../scopes/services/scopes.service';
import { TenantScopeService } from '../tenants/tenant-scope.service';
import { AppsService } from './apps.service';
import { AppSetting } from './entities/app-setting.entity';
import { UserAppAccessService } from './user-app-access.service';

describe('AppsService', () => {
    let service: AppsService;
    let repo: ReturnType<typeof createMockRepository>;
    let scopesService: {
        findByIds: jest.Mock;
        findDefaultScopes: jest.Mock;
        findByName: jest.Mock;
    };
    let cache: { wrap: jest.Mock; del: jest.Mock };
    let appAccess: {
        hasAccess: jest.Mock;
        getAppUsers: jest.Mock;
        setAppUsers: jest.Mock;
        assignUserToApp: jest.Mock;
        removeUserFromApp: jest.Mock;
    };
    let rbac: {
        findAllRoles: jest.Mock;
    };
    let tenantScope: {
        resolveScope: jest.Mock;
        assertAppAccess: jest.Mock;
        assertTargetTenantWritable: jest.Mock;
        resolveWritableTenantId: jest.Mock;
        assertRoleAssignableByActor: jest.Mock;
    };

    beforeEach(async () => {
        repo = createMockRepository<AppSetting>();
        scopesService = {
            findByIds: jest.fn().mockResolvedValue([]),
            findDefaultScopes: jest.fn().mockResolvedValue([]),
            findByName: jest.fn().mockResolvedValue(null),
        };
        cache = {
            wrap: jest.fn((_k: string, fn: () => Promise<unknown>) => fn()),
            del: jest.fn().mockResolvedValue(undefined),
        };
        appAccess = {
            hasAccess: jest.fn().mockResolvedValue(false),
            getAppUsers: jest.fn(),
            setAppUsers: jest.fn(),
            assignUserToApp: jest.fn(),
            removeUserFromApp: jest.fn(),
        };
        rbac = {
            findAllRoles: jest.fn().mockResolvedValue([
                { code: 'CUSTOMER' },
                { code: 'PATIENT' },
                { code: 'STUDENT' },
            ]),
        };
        tenantScope = {
            resolveScope: jest.fn().mockResolvedValue({
                userId: 'admin-1',
                roles: ['SUPER_ADMIN'],
                isPlatformAdmin: true,
                tenant: null,
                memberRole: 'PLATFORM_ADMIN',
                canManageTenantAll: true,
                accessibleAppCodes: null,
                appOwnerFiltered: false,
            }),
            assertAppAccess: jest.fn(),
            assertTargetTenantWritable: jest.fn().mockResolvedValue({
                id: 'tenant-b',
                slug: 'workspace-b',
                isActive: true,
            }),
            resolveWritableTenantId: jest.fn().mockResolvedValue('tenant-a'),
            assertRoleAssignableByActor: jest.fn(),
        };

        const module = await Test.createTestingModule({
            providers: [
                AppsService,
                { provide: getRepositoryToken(AppSetting), useValue: repo },
                { provide: ScopesService, useValue: scopesService },
                { provide: CacheService, useValue: cache },
                { provide: UserAppAccessService, useValue: appAccess },
                { provide: RbacService, useValue: rbac },
                { provide: TenantScopeService, useValue: tenantScope },
            ],
        }).compile();

        service = module.get(AppsService);
    });

    describe('create & update requireAppAssignment', () => {
        it('defaults requireAppAssignment to false on create and invalidates cache', async () => {
            repo.create.mockImplementation((d) => d);
            repo.save.mockImplementation((d) => Promise.resolve({ id: 'app-1', ...d }));
            repo.findOne.mockResolvedValue({
                id: 'app-1',
                appCode: 'clinic-web',
                name: 'Clinic Web',
                requireAppAssignment: false,
            });

            const created = await service.create({
                appCode: 'clinic-web',
                name: 'Clinic Web',
            });

            expect(repo.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    appCode: 'clinic-web',
                    requireAppAssignment: false,
                }),
            );
            expect(cache.del).toHaveBeenCalledWith('apps:clinic-web');
            expect(created.requireAppAssignment).toBe(false);
        });

        it('persists requireAppAssignment=true when provided on create', async () => {
            repo.create.mockImplementation((d) => d);
            repo.save.mockImplementation((d) => Promise.resolve({ id: 'app-2', ...d }));
            repo.findOne.mockResolvedValue({
                id: 'app-2',
                appCode: 'restricted-app',
                name: 'Restricted App',
                requireAppAssignment: true,
            });

            const created = await service.create({
                appCode: 'restricted-app',
                name: 'Restricted App',
                requireAppAssignment: true,
            });

            expect(repo.create).toHaveBeenCalledWith(
                expect.objectContaining({ requireAppAssignment: true }),
            );
            expect(created.requireAppAssignment).toBe(true);
        });

        it('updates requireAppAssignment and invalidates apps:${code} cache', async () => {
            const existing = {
                id: 'app-1',
                appCode: 'clinic-web',
                name: 'Clinic Web',
                requireAppAssignment: false,
            };
            repo.findOne.mockResolvedValue(existing);
            repo.save.mockImplementation((d) => Promise.resolve(d));

            await service.update('clinic-web', { requireAppAssignment: true });

            expect(existing.requireAppAssignment).toBe(true);
            expect(repo.save).toHaveBeenCalledWith(
                expect.objectContaining({ requireAppAssignment: true }),
            );
            expect(cache.del).toHaveBeenCalledWith('apps:clinic-web');
        });
    });

    describe('canUserAccessApp', () => {
        it('returns true when appCode is empty or app does not exist', async () => {
            repo.findOne.mockResolvedValue(null);
            expect(await service.canUserAccessApp('', 'u1')).toBe(true);
            expect(await service.canUserAccessApp('unknown-app', 'u1')).toBe(true);
            expect(appAccess.hasAccess).not.toHaveBeenCalled();
        });

        it('returns true when requireAppAssignment is false (backward compatible)', async () => {
            repo.findOne.mockResolvedValue({
                id: 'app-1',
                appCode: 'open-app',
                requireAppAssignment: false,
            });

            expect(await service.canUserAccessApp('open-app', 'u1')).toBe(true);
            expect(appAccess.hasAccess).not.toHaveBeenCalled();
        });

        it('returns true only when requireAppAssignment is true and user is assigned', async () => {
            repo.findOne.mockResolvedValue({
                id: 'app-1',
                appCode: 'clinic-app',
                requireAppAssignment: true,
            });
            appAccess.hasAccess.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

            expect(await service.canUserAccessApp('clinic-app', 'u-assigned')).toBe(true);
            expect(appAccess.hasAccess).toHaveBeenCalledWith('app-1', 'u-assigned');

            expect(await service.canUserAccessApp('clinic-app', 'u-unassigned')).toBe(false);
            expect(appAccess.hasAccess).toHaveBeenCalledWith('app-1', 'u-unassigned');
        });

        it('returns false when requireAppAssignment is true and userId is empty', async () => {
            repo.findOne.mockResolvedValue({
                id: 'app-1',
                appCode: 'clinic-app',
                requireAppAssignment: true,
            });

            expect(await service.canUserAccessApp('clinic-app', '')).toBe(false);
            expect(appAccess.hasAccess).not.toHaveBeenCalled();
        });
    });

    describe('rbacMode configuration', () => {
        it('defaults rbacMode to APP_LOCAL and attaches permissions scope when CENTRALIZED', async () => {
            const permScope = { id: 'scope-perm', name: 'permissions' };
            scopesService.findByName.mockResolvedValue(permScope);
            repo.create.mockImplementation((d) => d);
            repo.save.mockImplementation((d) => Promise.resolve({ id: 'app-c1', ...d }));
            repo.findOne.mockResolvedValue({
                id: 'app-c1',
                appCode: 'angkorsmile-web',
                rbacMode: 'CENTRALIZED',
                allowedScopes: [permScope],
            });

            const created = await service.create({
                appCode: 'angkorsmile-web',
                name: 'AngkorSmile Clinic',
                rbacMode: 'CENTRALIZED',
            });

            expect(repo.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    rbacMode: 'CENTRALIZED',
                    allowedScopes: [permScope],
                }),
            );
            expect(created.rbacMode).toBe('CENTRALIZED');
            expect(await service.getRbacMode('angkorsmile-web')).toBe('CENTRALIZED');
        });
    });

    describe('self-registration role & enrollment settings', () => {
        it('persists defaultRegisterRoles and autoAssignOnRegister after validating roles', async () => {
            repo.create.mockImplementation((d) => d);
            repo.save.mockImplementation((d) => Promise.resolve({ id: 'app-reg', ...d }));
            repo.findOne.mockResolvedValue({
                id: 'app-reg',
                appCode: 'clinic-portal',
                name: 'Clinic Portal',
                defaultRegisterRoles: ['PATIENT'],
                autoAssignOnRegister: true,
            });

            const created = await service.create({
                appCode: 'clinic-portal',
                name: 'Clinic Portal',
                defaultRegisterRoles: ['PATIENT', 'PATIENT'],
                autoAssignOnRegister: true,
            });

            expect(repo.create).toHaveBeenCalledWith(
                expect.objectContaining({
                    defaultRegisterRoles: ['PATIENT'],
                    autoAssignOnRegister: true,
                }),
            );
            expect(created.defaultRegisterRoles).toEqual(['PATIENT']);
        });

        it('rejects unknown defaultRegisterRoles on create or update', async () => {
            await expect(
                service.create({
                    appCode: 'bad-app',
                    name: 'Bad App',
                    defaultRegisterRoles: ['NON_EXISTENT_ROLE'],
                }),
            ).rejects.toThrow(BadRequestException);
        });
    });

    describe('transferWorkspace', () => {
        it('transfers ONLY the app tenantId to target workspace and invalidates cache', async () => {
            repo.findOne
                .mockResolvedValueOnce({
                    id: 'app-1',
                    appCode: 'clinic-web',
                    name: 'Clinic Web',
                    tenantId: 'tenant-a',
                })
                .mockResolvedValueOnce({
                    id: 'app-1',
                    appCode: 'clinic-web',
                    name: 'Clinic Web',
                    tenantId: 'tenant-b',
                });
            repo.update.mockResolvedValue({ affected: 1 });

            const result = await service.transferWorkspace('clinic-web', 'workspace-b', {
                userId: 'admin-1',
                roles: ['SUPER_ADMIN'],
            });

            expect(tenantScope.assertTargetTenantWritable).toHaveBeenCalled();
            expect(repo.update).toHaveBeenCalledWith('app-1', { tenantId: 'tenant-b' });
            expect(cache.del).toHaveBeenCalledWith('apps:clinic-web');
            expect(result.previousTenantId).toBe('tenant-a');
            expect(result.targetTenantId).toBe('tenant-b');
            expect(result.app.tenantId).toBe('tenant-b');
        });

        it('forbids transferring angkorgate-console', async () => {
            await expect(
                service.transferWorkspace('angkorgate-console', 'workspace-b', {
                    userId: 'admin-1',
                    roles: ['SUPER_ADMIN'],
                }),
            ).rejects.toThrow(ForbiddenException);
        });
    });
});
