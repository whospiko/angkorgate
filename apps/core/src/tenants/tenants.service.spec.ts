import { BadRequestException, ConflictException, ForbiddenException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { createMockRepository } from '../../test/mocks/repository.mock';
import { AppSetting } from '../apps/entities/app-setting.entity';
import { UserAppAccess } from '../apps/entities/user-app-access.entity';
import { AuditService } from '../audit/services/audit.service';
import { UserRole } from '../rbac/entities/user-role.entity';
import { User } from '../users/entities/user.entity';
import { TenantMember } from './entities/tenant-member.entity';
import { Tenant } from './entities/tenant.entity';
import { TenantScopeService } from './tenant-scope.service';
import { TenantsService } from './tenants.service';

describe('TenantsService & TenantScopeService', () => {
    let tenantsService: TenantsService;
    let scopeService: TenantScopeService;
    let tenantRepo: ReturnType<typeof createMockRepository>;
    let memberRepo: ReturnType<typeof createMockRepository>;
    let userRepo: ReturnType<typeof createMockRepository>;
    let appRepo: ReturnType<typeof createMockRepository>;
    let userAppRepo: ReturnType<typeof createMockRepository>;
    let userRoleRepo: ReturnType<typeof createMockRepository>;

    beforeEach(async () => {
        tenantRepo = createMockRepository<Tenant>();
        memberRepo = createMockRepository<TenantMember>();
        userRepo = createMockRepository<User>();
        appRepo = createMockRepository<AppSetting>();
        userAppRepo = createMockRepository<UserAppAccess>();
        userRoleRepo = createMockRepository<UserRole>();

        const moduleRef = await Test.createTestingModule({
            providers: [
                TenantsService,
                TenantScopeService,
                { provide: getRepositoryToken(Tenant), useValue: tenantRepo },
                { provide: getRepositoryToken(TenantMember), useValue: memberRepo },
                { provide: getRepositoryToken(User), useValue: userRepo },
                { provide: getRepositoryToken(AppSetting), useValue: appRepo },
                { provide: getRepositoryToken(UserAppAccess), useValue: userAppRepo },
                { provide: getRepositoryToken(UserRole), useValue: userRoleRepo },
                { provide: AuditService, useValue: { log: jest.fn().mockResolvedValue(undefined) } },
            ],
        }).compile();

        tenantsService = moduleRef.get(TenantsService);
        scopeService = moduleRef.get(TenantScopeService);
    });

    it('creates a new workspace and assigns creator as OWNER', async () => {
        userRepo.findOne.mockResolvedValue({ id: 'friend-1', email: 'friend@example.com' });
        tenantRepo.findOne.mockResolvedValue(null);
        tenantRepo.create.mockImplementation((e: Partial<Tenant>) => e);
        tenantRepo.save.mockImplementation(async (e: Partial<Tenant>) => ({
            id: 'tenant-1',
            slug: e?.slug ?? 'sokha-labs',
            name: e?.name ?? 'Sokha Labs',
            description: e?.description ?? null,
            ownerUserId: e?.ownerUserId ?? 'friend-1',
            isDefault: false,
            isActive: true,
            allowSelfRegistration: true,
            requireEmailVerification: null,
        }));
        memberRepo.create.mockImplementation((m: Partial<TenantMember>) => m);
        memberRepo.save.mockImplementation(async (m: Partial<TenantMember>) => m);

        const created = await tenantsService.create(
            { slug: 'sokha-labs', name: 'Sokha Labs' },
            'friend-1',
            ['DEVELOPER'],
        );

        expect(created.id).toBe('tenant-1');
        expect(created.memberRole).toBe('OWNER');
        expect(memberRepo.save).toHaveBeenCalledWith(
            expect.objectContaining({
                tenantId: 'tenant-1',
                userId: 'friend-1',
                role: 'OWNER',
            }),
        );
    });

    it('throws ConflictException when creating duplicate workspace slug', async () => {
        tenantRepo.findOne.mockResolvedValue({ id: 't1', slug: 'sokha-labs' });

        await expect(
            tenantsService.create({ slug: 'sokha-labs', name: 'Dup' }, 'friend-1', ['DEVELOPER']),
        ).rejects.toThrow(ConflictException);
    });

    it('isolates DEVELOPER scope to owned apps inside active workspace and blocks cross-owner apps', async () => {
        const ws = {
            id: 'ws-1',
            slug: 'ws-1',
            name: 'Shared Dev Lab',
            isDefault: false,
            isActive: true,
            ownerUserId: 'lead-dev',
            memberRole: 'DEVELOPER',
        };
        const qb = {
            where: jest.fn().mockReturnThis(),
            orWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            addOrderBy: jest.fn().mockReturnThis(),
            getMany: jest.fn().mockResolvedValue([ws]),
        };
        tenantRepo.createQueryBuilder.mockReturnValue(qb);
        memberRepo.find.mockResolvedValue([{ tenantId: 'ws-1', userId: 'friend-a', role: 'DEVELOPER' }]);
        appRepo.find.mockResolvedValue([{ appCode: 'friend-a-pos' }]);
        userAppRepo.find.mockResolvedValue([]);

        const scope = await scopeService.resolveScope({
            userId: 'friend-a',
            roles: ['DEVELOPER'],
            tenantRef: 'ws-1',
        });

        expect(scope.isPlatformAdmin).toBe(false);
        expect(scope.canManageTenantAll).toBe(false);
        expect(scope.accessibleAppCodes).toEqual(['friend-a-pos']);

        // Allowed on owned app
        expect(() =>
            scopeService.assertAppAccess(scope, {
                appCode: 'friend-a-pos',
                tenantId: 'ws-1',
                ownerUserId: 'friend-a',
            }),
        ).not.toThrow();

        // Blocked on Friend B's app inside same workspace
        expect(() =>
            scopeService.assertAppAccess(scope, {
                appCode: 'friend-b-clinic',
                tenantId: 'ws-1',
                ownerUserId: 'friend-b',
            }),
        ).toThrow(ForbiddenException);

        // Blocked on Platform Admin console client
        expect(() =>
            scopeService.assertAppAccess(scope, {
                appCode: 'angkorgate-console',
                tenantId: 'ws-1',
                ownerUserId: 'friend-a',
            }),
        ).toThrow(ForbiddenException);
    });

    it('prevents non-platform-admins from assigning SUPER_ADMIN or ADMIN roles', () => {
        const devScope = {
            userId: 'friend-a',
            roles: ['DEVELOPER'],
            isPlatformAdmin: false,
            tenant: null,
            memberRole: 'OWNER' as const,
            canManageTenantAll: true,
            accessibleAppCodes: ['friend-a-pos'],
            appOwnerFiltered: false,
        };

        expect(() =>
            scopeService.assertRoleAssignableByActor(devScope, ['SUPER_ADMIN']),
        ).toThrow(ForbiddenException);
        expect(() =>
            scopeService.assertRoleAssignableByActor(devScope, ['ADMIN']),
        ).toThrow(ForbiddenException);
        expect(() =>
            scopeService.assertRoleAssignableByActor(devScope, ['GUEST', 'CASHIER']),
        ).not.toThrow();
    });

    it('prevents deleting the default workspace', async () => {
        tenantRepo.findOne.mockResolvedValue({
            id: 'default-id',
            slug: 'default',
            isDefault: true,
            ownerUserId: 'admin-1',
        });

        await expect(
            tenantsService.remove('default-id', 'admin-1', ['SUPER_ADMIN']),
        ).rejects.toThrow(BadRequestException);
    });

    it('isolates visible user IDs so a MEMBER/DEVELOPER does not see sibling developers in shared workspace', async () => {
        const defaultWs = {
            id: 'ws-default',
            slug: 'default',
            name: 'Default Workspace',
            isDefault: true,
            isActive: true,
            ownerUserId: 'admin-1',
            memberRole: 'MEMBER',
        };
        const qb = {
            where: jest.fn().mockReturnThis(),
            orWhere: jest.fn().mockReturnThis(),
            orderBy: jest.fn().mockReturnThis(),
            addOrderBy: jest.fn().mockReturnThis(),
            getMany: jest.fn().mockResolvedValue([defaultWs]),
        };
        tenantRepo.createQueryBuilder.mockReturnValue(qb);
        memberRepo.find.mockResolvedValue([
            { tenantId: 'ws-default', userId: 'sokha-id', role: 'MEMBER' },
        ]);
        appRepo.find.mockResolvedValue([]);
        userRepo.find.mockResolvedValue([]);
        const roleQb = {
            innerJoin: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            select: jest.fn().mockReturnThis(),
            getMany: jest.fn().mockResolvedValue([]),
        };
        userRoleRepo.createQueryBuilder.mockReturnValue(roleQb);

        const scope = await scopeService.resolveScope({
            userId: 'sokha-id',
            roles: ['DEVELOPER'],
            tenantRef: 'ws-default',
        });

        memberRepo.find.mockClear();
        const visible = await scopeService.getVisibleUserIds(scope);
        expect(visible).not.toBeNull();
        expect(visible!.has('sokha-id')).toBe(true);
        expect(visible!.has('dara-id')).toBe(false);
        expect(visible!.has('admin-1')).toBe(false);
        // memberRepo.find must NOT be called inside getVisibleUserIds for non-OWNER/non-ADMIN members
        expect(memberRepo.find).not.toHaveBeenCalled();
    });

    it('scopes API key requests strictly to apiKey.appCode and apiKey.tenantId even when key.userId is set', async () => {
        tenantRepo.findOne.mockResolvedValue({
            id: 'ws-clinic',
            slug: 'clinic',
            name: 'Clinic Workspace',
            isDefault: false,
            isActive: true,
        });

        const scope = await scopeService.resolveScope({
            userId: 'admin-1',
            roles: ['DEVELOPER', 'API_KEY'],
            tenantRef: null,
            apiKey: {
                id: 'key-1',
                userId: 'admin-1',
                tenantId: 'ws-clinic',
                appCode: 'clinic-portal',
            },
        });

        expect(scope.isPlatformAdmin).toBe(false);
        expect(scope.canManageTenantAll).toBe(false);
        expect(scope.tenant?.id).toBe('ws-clinic');
        expect(scope.accessibleAppCodes).toEqual(['clinic-portal']);
        expect(scope.appOwnerFiltered).toBe(true);

        // Rejects mismatched X-Tenant-Id header when API key is bound to ws-clinic
        await expect(
            scopeService.resolveScope({
                userId: 'admin-1',
                roles: ['DEVELOPER', 'API_KEY'],
                tenantRef: 'other-ws',
                apiKey: {
                    id: 'key-1',
                    userId: 'admin-1',
                    tenantId: 'ws-clinic',
                    appCode: 'clinic-portal',
                },
            }),
        ).rejects.toThrow(ForbiddenException);
    });

    it('blocks workspace ADMIN from escalating/modifying/removing OWNER or ADMIN members and protects ownerUserId in addMember', async () => {
        tenantRepo.findOne.mockResolvedValue({
            id: 'ws-1',
            slug: 'ws-1',
            ownerUserId: 'owner-1',
        });
        memberRepo.findOne.mockResolvedValueOnce({
            tenantId: 'ws-1',
            userId: 'admin-member',
            role: 'ADMIN',
        });
        userRepo.findOne.mockResolvedValueOnce({ id: 'u-new', email: 'new@example.com' });

        await expect(
            tenantsService.addMember(
                'ws-1',
                { userId: 'u-new', role: 'ADMIN' },
                'admin-member',
                ['DEVELOPER'],
            ),
        ).rejects.toThrow(ForbiddenException);

        memberRepo.findOne.mockResolvedValueOnce({
            tenantId: 'ws-1',
            userId: 'admin-member',
            role: 'ADMIN',
        });
        userRepo.findOne.mockResolvedValueOnce({ id: 'owner-1', email: 'owner@example.com' });
        await expect(
            tenantsService.addMember(
                'ws-1',
                { userId: 'owner-1', role: 'MEMBER' },
                'admin-member',
                ['DEVELOPER'],
            ),
        ).rejects.toThrow(BadRequestException);

        memberRepo.findOne
            .mockResolvedValueOnce({ tenantId: 'ws-1', userId: 'admin-member', role: 'ADMIN' })
            .mockResolvedValueOnce({ tenantId: 'ws-1', userId: 'other-admin', role: 'ADMIN' });
        await expect(
            tenantsService.removeMember('ws-1', 'other-admin', 'admin-member', ['DEVELOPER']),
        ).rejects.toThrow(ForbiddenException);
    });

    it('blocks cross-tenant user takeover in assertUserManageAccess when target primaryTenantId is another tenant', async () => {
        userRepo.findOne.mockResolvedValueOnce({
            id: 'victim-1',
            primaryTenantId: 'tenant-victim',
            createdByUserId: 'other-admin',
        });
        userRoleRepo.createQueryBuilder.mockReturnValue({
            innerJoin: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            getExists: jest.fn().mockResolvedValue(false),
        });

        await expect(
            scopeService.assertUserManageAccess(
                {
                    userId: 'attacker-1',
                    roles: ['DEVELOPER'],
                    isPlatformAdmin: false,
                    tenant: { id: 'tenant-evil', slug: 'evil' } as Tenant,
                    memberRole: 'OWNER',
                    canManageTenantAll: true,
                    accessibleAppCodes: [],
                    appOwnerFiltered: false,
                },
                'victim-1',
            ),
        ).rejects.toThrow(ForbiddenException);

        // Also blocks managing global/self-registered users (primaryTenantId === null && createdByUserId === null)
        userRepo.findOne.mockResolvedValueOnce({
            id: 'global-user',
            primaryTenantId: null,
            createdByUserId: null,
        });
        userRoleRepo.createQueryBuilder.mockReturnValue({
            innerJoin: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            andWhere: jest.fn().mockReturnThis(),
            getExists: jest.fn().mockResolvedValue(false),
        });
        await expect(
            scopeService.assertUserManageAccess(
                {
                    userId: 'attacker-1',
                    roles: ['DEVELOPER'],
                    isPlatformAdmin: false,
                    tenant: { id: 'tenant-evil', slug: 'evil' } as Tenant,
                    memberRole: 'OWNER',
                    canManageTenantAll: true,
                    accessibleAppCodes: [],
                    appOwnerFiltered: false,
                },
                'global-user',
            ),
        ).rejects.toThrow(ForbiddenException);
    });
});
