import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '../entities/role.entity';
import { Permission } from '../entities/permission.entity';
import { RolePermission } from '../entities/role-permission.entity';
import { UserRole } from '../entities/user-role.entity';
import { UserPermissionOverride } from '../entities/user-permission-override.entity';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { TenantScopeService } from '../../tenants/tenant-scope.service';
import { RbacService } from './rbac.service';

describe('RbacService', () => {
    let service: RbacService;
    let roleRepo: ReturnType<typeof createMockRepository>;
    let permRepo: ReturnType<typeof createMockRepository>;
    let rolePermRepo: ReturnType<typeof createMockRepository>;
    let userRoleRepo: ReturnType<typeof createMockRepository>;
    let overrideRepo: ReturnType<typeof createMockRepository>;
    let tenantScope: {
        resolveScope: jest.Mock;
        assertTargetTenantWritable: jest.Mock;
        assertAppBelongsToTenant: jest.Mock;
        assertAppCodeWritable: jest.Mock;
        resolveWritableTenantId: jest.Mock;
        assertRoleAssignableByActor: jest.Mock;
        assertUserManageAccess: jest.Mock;
    };

    beforeEach(async () => {
        roleRepo = createMockRepository<Role>();
        permRepo = createMockRepository<Permission>();
        rolePermRepo = createMockRepository<RolePermission>();
        userRoleRepo = createMockRepository<UserRole>();
        overrideRepo = createMockRepository<UserPermissionOverride>();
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
            assertTargetTenantWritable: jest.fn().mockResolvedValue({
                id: 'tenant-b',
                slug: 'workspace-b',
                isActive: true,
            }),
            assertAppBelongsToTenant: jest.fn().mockResolvedValue(undefined),
            assertAppCodeWritable: jest.fn(),
            resolveWritableTenantId: jest.fn().mockResolvedValue('tenant-a'),
            assertRoleAssignableByActor: jest.fn(),
            assertUserManageAccess: jest.fn().mockResolvedValue(undefined),
        };

        const module = await Test.createTestingModule({
            providers: [
                RbacService,
                { provide: getRepositoryToken(Role), useValue: roleRepo },
                { provide: getRepositoryToken(Permission), useValue: permRepo },
                { provide: getRepositoryToken(RolePermission), useValue: rolePermRepo },
                { provide: getRepositoryToken(UserRole), useValue: userRoleRepo },
                {
                    provide: getRepositoryToken(UserPermissionOverride),
                    useValue: overrideRepo,
                },
                { provide: TenantScopeService, useValue: tenantScope },
            ],
        }).compile();

        service = module.get(RbacService);
    });

    // ─────────── getUserPermissions: the crown jewel ───────────

    describe('getUserPermissions', () => {
        function mockRolePermsQb(rows: { code: string }[]) {
            rolePermRepo.createQueryBuilder.mockReturnValue({
                innerJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                select: jest.fn().mockReturnThis(),
                getRawMany: jest.fn().mockResolvedValue(rows),
            });
        }
        function mockOverridesQb(
            rows: { code: string; effect: 'GRANT' | 'REVOKE' }[],
        ) {
            overrideRepo.createQueryBuilder.mockReturnValue({
                innerJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                select: jest.fn().mockReturnThis(),
                getRawMany: jest.fn().mockResolvedValue(rows),
            });
        }

        it('returns union of role permissions when no overrides', async () => {
            mockRolePermsQb([{ code: 'patient:read' }, { code: 'patient:write' }]);
            mockOverridesQb([]);

            const result = await service.getUserPermissions('user-1');
            expect(result.sort()).toEqual(['patient:read', 'patient:write']);
        });

        it('adds GRANT overrides', async () => {
            mockRolePermsQb([{ code: 'patient:read' }]);
            mockOverridesQb([{ code: 'report:read', effect: 'GRANT' }]);

            const result = await service.getUserPermissions('user-1');
            expect(result.sort()).toEqual(['patient:read', 'report:read']);
        });

        it('removes REVOKE overrides', async () => {
            mockRolePermsQb([
                { code: 'patient:read' },
                { code: 'patient:write' },
                { code: 'patient:delete' },
            ]);
            mockOverridesQb([{ code: 'patient:delete', effect: 'REVOKE' }]);

            const result = await service.getUserPermissions('user-1');
            expect(result.sort()).toEqual(['patient:read', 'patient:write']);
        });

        it('handles GRANT + REVOKE on same permission (REVOKE wins)', async () => {
            mockRolePermsQb([{ code: 'patient:read' }]);
            mockOverridesQb([
                { code: 'patient:read', effect: 'REVOKE' },
                { code: 'patient:read', effect: 'GRANT' },
            ]);

            const result = await service.getUserPermissions('user-1');
            // Iteration order: GRANT adds, REVOKE removes (order in code determines winner).
            // In the service, GRANT is processed first, so final = removed.
            expect(result).toEqual([]);
        });

        it('returns empty array for user with no roles', async () => {
            mockRolePermsQb([]);
            mockOverridesQb([]);
            expect(await service.getUserPermissions('user-1')).toEqual([]);
        });
    });

    describe('assignRoleToUser', () => {
        it('is idempotent — does nothing if already assigned', async () => {
            roleRepo.findOne.mockResolvedValue({ id: 'r1', code: 'DOCTOR' });
            userRoleRepo.findOne.mockResolvedValue({
                userId: 'u1',
                roleId: 'r1',
            });

            await service.assignRoleToUser('u1', 'DOCTOR');
            expect(userRoleRepo.save).not.toHaveBeenCalled();
        });

        it('creates the assignment when new', async () => {
            roleRepo.findOne.mockResolvedValue({ id: 'r1', code: 'DOCTOR' });
            userRoleRepo.findOne.mockResolvedValue(null);
            userRoleRepo.create.mockImplementation((d) => d);
            userRoleRepo.save.mockResolvedValue({});

            await service.assignRoleToUser('u1', 'DOCTOR', 'admin-1');

            expect(userRoleRepo.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    userId: 'u1',
                    roleId: 'r1',
                    assignedBy: 'admin-1',
                }),
            );
        });

        it('throws NotFoundException for unknown role', async () => {
            roleRepo.findOne.mockResolvedValue(null);
            await expect(
                service.assignRoleToUser('u1', 'GHOST'),
            ).rejects.toThrow(NotFoundException);
        });
    });

    describe('createRole', () => {
        it('creates a role without permissions', async () => {
            roleRepo.findOne.mockResolvedValue(null);
            roleRepo.create.mockImplementation((d) => d);
            roleRepo.save.mockImplementation(async (d) => ({ id: 'r1', ...d }));
            roleRepo.findOne
                .mockResolvedValueOnce(null) // uniqueness check
                .mockResolvedValueOnce({ id: 'r1', code: 'MANAGER' }); // findRoleByIdOrFail

            const role = await service.createRole({
                code: 'MANAGER',
                name: 'Manager',
            });

            expect(role.code).toBe('MANAGER');
            expect(roleRepo.save).toHaveBeenCalledTimes(1);
        });

        it('rejects duplicate role code', async () => {
            roleRepo.findOne.mockResolvedValue({ id: 'r1', code: 'DOCTOR' });
            await expect(
                service.createRole({ code: 'DOCTOR', name: 'Doctor' }),
            ).rejects.toThrow('already exists');
        });
    });

    describe('app-scoped permissions', () => {
        it('creates app-scoped permission and filters by appCode', async () => {
            permRepo.findOne.mockResolvedValue(null);
            permRepo.create.mockImplementation((d) => d);
            permRepo.save.mockImplementation(async (d) => ({ id: 'p-1', ...d }));

            const created = await service.createPermission({
                code: 'clinic:patients:read',
                appCode: 'angkorsmile-web',
                resource: 'patients',
                action: 'read',
                description: 'Read clinic patients',
            });

            expect(created).toMatchObject({
                code: 'clinic:patients:read',
                appCode: 'angkorsmile-web',
                resource: 'patients',
                action: 'read',
            });

            permRepo.find.mockResolvedValue([created]);
            const filtered = await service.findAllPermissions('angkorsmile-web');
            expect(permRepo.find).toHaveBeenCalledWith({
                where: { appCode: 'angkorsmile-web' },
                order: { code: 'ASC' },
            });
            expect(filtered).toHaveLength(1);
        });

        it('bulk creates missing permissions idempotently', async () => {
            const existingPerm = {
                id: 'p-1',
                code: 'clinic:patients:read',
                appCode: 'angkorsmile-web',
                resource: 'patients',
                action: 'read',
            };
            permRepo.find.mockResolvedValue([existingPerm]);
            permRepo.create.mockImplementation((d) => ({ id: 'p-2', ...d }));
            permRepo.save.mockImplementation(async (items) => items);

            const res = await service.createPermissionsBulk([
                {
                    code: 'clinic:patients:read',
                    appCode: 'angkorsmile-web',
                    resource: 'patients',
                    action: 'read',
                },
                {
                    code: 'clinic:patients:write',
                    appCode: 'angkorsmile-web',
                    resource: 'patients',
                    action: 'write',
                },
            ]);

            expect(res.created).toBe(1);
            expect(res.skipped).toBe(1);
            expect(res.permissions.map((p) => p.code)).toEqual([
                'clinic:patients:read',
                'clinic:patients:write',
            ]);
        });
    });

    describe('app-scoped roles', () => {
        it('creates app-scoped role and filters roles by appCode', async () => {
            roleRepo.create.mockImplementation((d) => d);
            roleRepo.save.mockImplementation(async (d) => ({ id: 'r-app-1', ...d }));
            roleRepo.findOne
                .mockResolvedValueOnce(null)
                .mockResolvedValueOnce({
                    id: 'r-app-1',
                    code: 'CLINIC_DOCTOR',
                    name: 'Clinic Doctor',
                    appCode: 'clinic-app',
                });

            const role = await service.createRole({
                code: 'CLINIC_DOCTOR',
                name: 'Clinic Doctor',
                appCode: 'clinic-app',
            });

            expect(role.appCode).toBe('clinic-app');
            roleRepo.find.mockResolvedValue([role]);
            const scoped = await service.findAllRoles('clinic-app');
            expect(roleRepo.find).toHaveBeenCalledWith({
                where: { appCode: 'clinic-app' },
                relations: { rolePermissions: { permission: true } },
                order: { code: 'ASC' },
            });
            expect(scoped).toHaveLength(1);
        });
    });

    describe('JSON export & import bundle', () => {
        it('exports normalized permissions and roles for an appCode', async () => {
            permRepo.find.mockResolvedValue([
                {
                    id: 'p1',
                    code: 'clinic:patients:read',
                    appCode: 'clinic-app',
                    resource: 'patients',
                    action: 'read',
                    description: 'Read patients',
                },
            ]);
            roleRepo.find.mockResolvedValue([
                {
                    id: 'r1',
                    code: 'CLINIC_MANAGER',
                    name: 'Clinic Manager',
                    appCode: 'clinic-app',
                    description: 'Manages clinic',
                    isSystem: false,
                    rolePermissions: [
                        { permission: { code: 'clinic:patients:read' } },
                    ],
                },
            ]);

            const bundle = await service.exportBundle('clinic-app');
            expect(bundle.version).toBe('1');
            expect(bundle.appCode).toBe('clinic-app');
            expect(bundle.permissions).toEqual([
                {
                    code: 'clinic:patients:read',
                    appCode: 'clinic-app',
                    resource: 'patients',
                    action: 'read',
                    description: 'Read patients',
                },
            ]);
            expect(bundle.roles).toEqual([
                {
                    code: 'CLINIC_MANAGER',
                    name: 'Clinic Manager',
                    appCode: 'clinic-app',
                    description: 'Manages clinic',
                    isSystem: false,
                    permissions: ['clinic:patients:read'],
                },
            ]);
        });

        it('imports permissions and custom roles idempotently while skipping system roles', async () => {
            permRepo.find
                .mockResolvedValueOnce([]) // createPermissionsBulk existing check
                .mockResolvedValueOnce([
                    { id: 'p-new', code: 'clinic:patients:read' },
                ]); // setRolePermissions check
            permRepo.create.mockImplementation((d) => ({ id: 'p-new', ...d }));
            permRepo.save.mockImplementation(async (items) => items);

            roleRepo.findOne
                .mockResolvedValueOnce({ id: 'r-sys', code: 'ADMIN', isSystem: true })
                .mockResolvedValueOnce(null);
            roleRepo.create.mockImplementation((d) => d);
            roleRepo.save.mockImplementation(async (d) => ({ id: 'r-doc', ...d }));
            rolePermRepo.delete.mockResolvedValue({});
            rolePermRepo.create.mockImplementation((d) => d);
            rolePermRepo.save.mockResolvedValue([]);

            const result = await service.importBundle({
                permissions: [
                    {
                        code: 'clinic:patients:read',
                        appCode: 'clinic-app',
                        resource: 'patients',
                        action: 'read',
                    },
                ],
                roles: [
                    { code: 'ADMIN', name: 'Admin', permissions: [] },
                    {
                        code: 'CLINIC_DOCTOR',
                        name: 'Clinic Doctor',
                        appCode: 'clinic-app',
                        permissions: ['clinic:patients:read'],
                    },
                ],
            });

            expect(result).toEqual({
                permissionsCreated: 1,
                permissionsSkipped: 0,
                rolesCreated: 1,
                rolesUpdated: 0,
                rolesSynced: 1,
                skippedSystemRoles: ['ADMIN'],
            });
        });
    });

    describe('transferRoleWorkspace & transferPermissionWorkspace', () => {
        it('transfers a custom role to target workspace while optionally detaching appCode', async () => {
            roleRepo.findOne
                .mockResolvedValueOnce({
                    id: 'r-custom',
                    code: 'NURSE',
                    name: 'Nurse',
                    appCode: 'clinic-app',
                    tenantId: 'tenant-a',
                    isSystem: false,
                })
                .mockResolvedValueOnce({
                    id: 'r-custom',
                    code: 'NURSE',
                    name: 'Nurse',
                    appCode: null,
                    tenantId: 'tenant-b',
                    isSystem: false,
                });
            roleRepo.save.mockImplementation(async (r) => r);

            const res = await service.transferRoleWorkspace(
                'r-custom',
                { targetTenantId: 'workspace-b', appCode: '_global' },
                { userId: 'admin-1', roles: ['SUPER_ADMIN'] },
            );

            expect(roleRepo.save).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: 'r-custom',
                    tenantId: 'tenant-b',
                    appCode: null,
                }),
            );
            expect(res.previousTenantId).toBe('tenant-a');
            expect(res.targetTenantId).toBe('tenant-b');
        });

        it('rejects transferring system or reserved roles', async () => {
            roleRepo.findOne.mockResolvedValueOnce({
                id: 'r-sys',
                code: 'ADMIN',
                isSystem: true,
            });

            await expect(
                service.transferRoleWorkspace(
                    'r-sys',
                    { targetTenantId: 'workspace-b' },
                    { userId: 'admin-1', roles: ['SUPER_ADMIN'] },
                ),
            ).rejects.toThrow(ForbiddenException);
        });

        it('transfers a permission to target workspace', async () => {
            permRepo.findOne.mockResolvedValueOnce({
                id: 'p-1',
                code: 'clinic:patients:read',
                appCode: 'clinic-app',
                tenantId: 'tenant-a',
                resource: 'patients',
                action: 'read',
            });
            permRepo.save.mockImplementation(async (p) => p);

            const res = await service.transferPermissionWorkspace(
                'clinic:patients:read',
                { targetTenantId: 'workspace-b' },
                { userId: 'admin-1', roles: ['SUPER_ADMIN'] },
            );

            expect(res.previousTenantId).toBe('tenant-a');
            expect(res.targetTenantId).toBe('tenant-b');
            expect(res.permission.tenantId).toBe('tenant-b');
            expect(res.permission.appCode).toBe('clinic-app');
        });

        it('rejects transferring platform system:* or tenant:* permissions', async () => {
            permRepo.findOne.mockResolvedValueOnce({
                id: 'p-sys',
                code: 'system:config',
                tenantId: null,
            });

            await expect(
                service.transferPermissionWorkspace(
                    'system:config',
                    { targetTenantId: 'workspace-b' },
                    { userId: 'admin-1', roles: ['SUPER_ADMIN'] },
                ),
            ).rejects.toThrow(ForbiddenException);
        });
    });

    // ─────────── Per-app role & permission scoping ───────────

    describe('per-app RBAC scoping for multi-app accounts', () => {
        it('scopes getUserRoleCodes to global + requested appCode and keeps console unscoped', async () => {
            const andWhere = jest.fn().mockReturnThis();
            const getRawMany = jest.fn().mockResolvedValue([
                { code: 'DEVELOPER' },
                { code: 'CLINIC_ADMIN' },
            ]);
            userRoleRepo.createQueryBuilder.mockReturnValue({
                innerJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                andWhere,
                select: jest.fn().mockReturnThis(),
                getRawMany,
            });

            const clinicRoles = await service.getUserRoleCodes('u-1', 'clinic-app');
            expect(clinicRoles).toEqual(['DEVELOPER', 'CLINIC_ADMIN']);
            expect(andWhere).toHaveBeenCalledWith(
                '(r.app_code IS NULL OR r.app_code = :appCode)',
                { appCode: 'clinic-app' },
            );

            andWhere.mockClear();
            await service.getUserRoleCodes('u-1', 'angkorgate-console');
            expect(andWhere).not.toHaveBeenCalled();
        });

        it('getUserAppRoleCodes returns strictly app-scoped roles and [] for console', async () => {
            const andWhere = jest.fn().mockReturnThis();
            const getRawMany = jest.fn().mockResolvedValue([{ code: 'CLINIC_ADMIN' }]);
            userRoleRepo.createQueryBuilder.mockReturnValue({
                innerJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                andWhere,
                select: jest.fn().mockReturnThis(),
                getRawMany,
            });

            const appOnly = await service.getUserAppRoleCodes('u-1', 'clinic-app');
            expect(appOnly).toEqual(['CLINIC_ADMIN']);
            expect(andWhere).toHaveBeenCalledWith('r.app_code = :appCode', {
                appCode: 'clinic-app',
            });

            expect(await service.getUserAppRoleCodes('u-1', 'angkorgate-console')).toEqual([]);
        });

        it('scopes getUserPermissions role perms and overrides to global + appCode', async () => {
            const roleAndWhere = jest.fn().mockReturnThis();
            const overrideAndWhere = jest.fn().mockReturnThis();
            rolePermRepo.createQueryBuilder.mockReturnValue({
                innerJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                andWhere: roleAndWhere,
                select: jest.fn().mockReturnThis(),
                getRawMany: jest.fn().mockResolvedValue([
                    { code: 'clinic:patients:read' },
                    { code: 'clinic:patients:delete' },
                ]),
            });
            overrideRepo.createQueryBuilder.mockReturnValue({
                innerJoin: jest.fn().mockReturnThis(),
                where: jest.fn().mockReturnThis(),
                andWhere: overrideAndWhere,
                select: jest.fn().mockReturnThis(),
                getRawMany: jest.fn().mockResolvedValue([
                    { code: 'clinic:reports:export', effect: 'GRANT' },
                    { code: 'clinic:patients:delete', effect: 'REVOKE' },
                ]),
            });

            const perms = await service.getUserPermissions('u-1', 'clinic-app');
            expect(perms.sort()).toEqual(['clinic:patients:read', 'clinic:reports:export']);
            expect(roleAndWhere).toHaveBeenCalledWith(
                '(r.app_code IS NULL OR r.app_code = :appCode)',
                { appCode: 'clinic-app' },
            );
            expect(overrideAndWhere).toHaveBeenCalledWith(
                '(p.app_code IS NULL OR p.app_code = :appCode)',
                { appCode: 'clinic-app' },
            );
        });
    });

    describe('grant-subset authorization for non-platform-admin actors', () => {
        const devScope = {
            userId: 'dev-1',
            roles: ['DEVELOPER'],
            isPlatformAdmin: false,
            tenant: { id: 'tenant-a', slug: 'ws-a' },
            memberRole: 'ADMIN',
            canManageTenantAll: true,
            accessibleAppCodes: ['clinic-app'],
            appOwnerFiltered: false,
        };

        it('rejects assigning platform-only permissions like role:write or system:config to a role', async () => {
            tenantScope.resolveScope.mockResolvedValue(devScope);
            roleRepo.findOne.mockResolvedValue({
                id: 'r-custom',
                code: 'CUSTOM_ROLE',
                tenantId: 'tenant-a',
                appCode: 'clinic-app',
                isSystem: false,
            });
            permRepo.find.mockResolvedValue([
                { id: 'p-1', code: 'role:write', appCode: null, tenantId: null },
            ]);
            jest.spyOn(service, 'getUserPermissions').mockResolvedValue(['role:write', 'clinic:read']);

            await expect(
                service.setRolePermissions('r-custom', ['role:write'], {
                    userId: 'dev-1',
                    roles: ['DEVELOPER'],
                }),
            ).rejects.toThrow(ForbiddenException);
        });

        it('rejects granting permissions the actor does not hold in setRolePermissions', async () => {
            tenantScope.resolveScope.mockResolvedValue(devScope);
            roleRepo.findOne.mockResolvedValue({
                id: 'r-custom',
                code: 'CUSTOM_ROLE',
                tenantId: 'tenant-a',
                appCode: 'clinic-app',
                isSystem: false,
            });
            permRepo.find.mockResolvedValue([
                { id: 'p-1', code: 'clinic:patients:delete', appCode: 'clinic-app', tenantId: 'tenant-a' },
            ]);
            jest.spyOn(service, 'getUserPermissions').mockResolvedValue(['clinic:patients:read']);

            await expect(
                service.setRolePermissions('r-custom', ['clinic:patients:delete'], {
                    userId: 'dev-1',
                    roles: ['DEVELOPER'],
                }),
            ).rejects.toThrow(ForbiddenException);
        });

        it('allows granting subset permissions the actor holds in setUserPermissionOverride', async () => {
            tenantScope.resolveScope.mockResolvedValue(devScope);
            permRepo.findOne.mockResolvedValue({
                id: 'p-1',
                code: 'clinic:patients:read',
                appCode: 'clinic-app',
                tenantId: 'tenant-a',
            });
            jest.spyOn(service, 'getUserPermissions').mockResolvedValue(['clinic:patients:read']);
            overrideRepo.upsert = jest.fn().mockResolvedValue({});

            await service.setUserPermissionOverride('u-2', 'clinic:patients:read', 'GRANT', {
                userId: 'dev-1',
                roles: ['DEVELOPER'],
            });

            expect(overrideRepo.upsert).toHaveBeenCalledWith(
                { userId: 'u-2', permissionId: 'p-1', effect: 'GRANT' },
                ['userId', 'permissionId'],
            );
        });

        it('rejects GRANT override for permissions the actor does not hold', async () => {
            tenantScope.resolveScope.mockResolvedValue(devScope);
            permRepo.findOne.mockResolvedValue({
                id: 'p-1',
                code: 'clinic:patients:delete',
                appCode: 'clinic-app',
                tenantId: 'tenant-a',
            });
            jest.spyOn(service, 'getUserPermissions').mockResolvedValue(['clinic:patients:read']);
            overrideRepo.upsert = jest.fn().mockResolvedValue({});

            await expect(
                service.setUserPermissionOverride('u-2', 'clinic:patients:delete', 'GRANT', {
                    userId: 'dev-1',
                    roles: ['DEVELOPER'],
                }),
            ).rejects.toThrow(ForbiddenException);
            expect(overrideRepo.upsert).not.toHaveBeenCalled();
        });

        it('deduplicates permissionCodes in setRolePermissions', async () => {
            tenantScope.resolveScope.mockResolvedValue(devScope);
            roleRepo.findOne.mockResolvedValue({
                id: 'r-custom',
                code: 'CUSTOM_ROLE',
                tenantId: 'tenant-a',
                appCode: 'clinic-app',
                isSystem: false,
            });
            permRepo.find.mockResolvedValue([
                { id: 'p-1', code: 'clinic:patients:read', appCode: 'clinic-app', tenantId: 'tenant-a' },
            ]);
            jest.spyOn(service, 'getUserPermissions').mockResolvedValue(['clinic:patients:read']);
            rolePermRepo.delete.mockResolvedValue({});
            rolePermRepo.create.mockImplementation((d) => d);
            rolePermRepo.save.mockResolvedValue([]);

            await service.setRolePermissions(
                'r-custom',
                ['clinic:patients:read', 'clinic:patients:read'],
                { userId: 'dev-1', roles: ['DEVELOPER'] },
            );
            expect(rolePermRepo.save).toHaveBeenCalledWith([
                { roleId: 'r-custom', permissionId: 'p-1' },
            ]);
        });

        it('blocks API key from setting a REVOKE override for a permission it does not hold', async () => {
            tenantScope.resolveScope.mockResolvedValue(devScope);
            permRepo.findOne.mockResolvedValue({
                id: 'p-1',
                code: 'clinic:patients:delete',
                appCode: 'clinic-app',
                tenantId: 'tenant-a',
            });
            overrideRepo.upsert = jest.fn().mockResolvedValue({});

            await expect(
                service.setUserPermissionOverride('u-2', 'clinic:patients:delete', 'REVOKE', {
                    userId: 'dev-1',
                    roles: ['DEVELOPER'],
                    tenantRef: 'tenant-a',
                    apiKey: { id: 'k-1', userId: 'dev-1', permissions: ['clinic:patients:read'] },
                }),
            ).rejects.toThrow(ForbiddenException);
            expect(overrideRepo.upsert).not.toHaveBeenCalled();
        });
    });
});