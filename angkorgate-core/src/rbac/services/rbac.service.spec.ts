import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { Role } from '../entities/role.entity';
import { Permission } from '../entities/permission.entity';
import { RolePermission } from '../entities/role-permission.entity';
import { UserRole } from '../entities/user-role.entity';
import { UserPermissionOverride } from '../entities/user-permission-override.entity';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { RbacService } from './rbac.service';

describe('RbacService', () => {
    let service: RbacService;
    let roleRepo: ReturnType<typeof createMockRepository>;
    let permRepo: ReturnType<typeof createMockRepository>;
    let rolePermRepo: ReturnType<typeof createMockRepository>;
    let userRoleRepo: ReturnType<typeof createMockRepository>;
    let overrideRepo: ReturnType<typeof createMockRepository>;

    beforeEach(async () => {
        roleRepo = createMockRepository<Role>();
        permRepo = createMockRepository<Permission>();
        rolePermRepo = createMockRepository<RolePermission>();
        userRoleRepo = createMockRepository<UserRole>();
        overrideRepo = createMockRepository<UserPermissionOverride>();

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
});