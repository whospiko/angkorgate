import { BadRequestException, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as crypto from 'crypto';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { RbacService } from '../../rbac/services/rbac.service';
import { TenantScopeService } from '../../tenants/tenant-scope.service';
import { ApiKey } from '../entities/api-key.entity';
import { ApiKeysService } from './api-keys.service';

describe('ApiKeysService', () => {
    let service: ApiKeysService;
    let repo: ReturnType<typeof createMockRepository<ApiKey>>;
    let rbacService: { getUserPermissions: jest.Mock };
    let tenantScope: { resolveScope: jest.Mock; resolveWritableTenantId: jest.Mock; assertAppCodeWritable: jest.Mock };

    beforeEach(async () => {
        repo = createMockRepository<ApiKey>();
        rbacService = { getUserPermissions: jest.fn().mockResolvedValue(['user:read']) };
        tenantScope = {
            resolveScope: jest.fn().mockResolvedValue({
                userId: 'dev-1',
                roles: ['DEVELOPER'],
                isPlatformAdmin: false,
                tenant: { id: 'tenant-a', slug: 'ws-a' },
                memberRole: 'ADMIN',
                canManageTenantAll: true,
                accessibleAppCodes: ['clinic-app'],
                appOwnerFiltered: false,
            }),
            resolveWritableTenantId: jest.fn().mockResolvedValue('tenant-a'),
            assertAppCodeWritable: jest.fn(),
        };

        const moduleRef = await Test.createTestingModule({
            providers: [
                ApiKeysService,
                { provide: getRepositoryToken(ApiKey), useValue: repo },
                { provide: TenantScopeService, useValue: tenantScope },
                { provide: RbacService, useValue: rbacService },
            ],
        }).compile();

        service = moduleRef.get(ApiKeysService);
    });

    it('exposes IAM schema metadata for users, roles, and permissions without HR resources', () => {
        const resources = service.getSchemaResources();
        const employees = resources.find((r) => r.resource === 'employees');
        const users = resources.find((r) => r.resource === 'users');
        const roles = resources.find((r) => r.resource === 'roles');
        const permissions = resources.find((r) => r.resource === 'permissions');

        expect(employees).toBeUndefined();
        expect(users).toBeDefined();
        expect(roles).toBeDefined();
        expect(permissions).toBeDefined();
        expect(users!.supportedMethods).toEqual(['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);
        expect(users!.endpoints.some((e) => e.path === '/users/:id/apps' && e.method === 'PUT')).toBe(true);
    });

    it('enforces users resource and method restrictions', async () => {
        const rawKey = 'ag_live_users_only_key';
        const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

        const updateQb = {
            update: jest.fn().mockReturnThis(),
            set: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
        };
        repo.createQueryBuilder.mockReturnValue(updateQb as never);

        repo.findOne.mockResolvedValue({
            id: 'k2',
            keyHash,
            status: 'ACTIVE',
            expiresAt: null,
            allowedResources: ['users'],
            allowedMethods: { users: ['GET'] },
            user: { id: 'u1', isActive: true, deletedAt: null },
        } as unknown as ApiKey);

        await expect(service.validateApiKey(rawKey, 'GET', '/users')).resolves.toBeDefined();
        await expect(service.validateApiKey(rawKey, 'POST', '/users')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey(rawKey, 'GET', '/rbac/roles')).rejects.toThrow(
            ForbiddenException,
        );
    });

    it('rejects missing or revoked API keys', async () => {
        await expect(service.validateApiKey('')).rejects.toThrow(UnauthorizedException);
        repo.findOne.mockResolvedValue({
            id: 'k3',
            status: 'REVOKED',
            expiresAt: null,
            allowedResources: ['users'],
            allowedMethods: {},
        } as unknown as ApiKey);
        await expect(service.validateApiKey('ag_live_revoked')).rejects.toThrow(
            UnauthorizedException,
        );
    });

    it('enforces resource, method, and granular endpoint allowlists for roles and permissions', async () => {
        const updateQb = {
            update: jest.fn().mockReturnThis(),
            set: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
        };
        repo.createQueryBuilder.mockReturnValue(updateQb as never);

        repo.findOne.mockResolvedValue({
            id: 'k5',
            status: 'ACTIVE',
            expiresAt: null,
            allowedResources: ['roles', 'permissions'],
            allowedMethods: {
                roles: ['GET', 'POST'],
                permissions: ['GET'],
            },
            allowedEndpoints: {
                roles: ['GET /rbac/roles', 'GET /rbac/roles/:id', 'POST /rbac/roles/assign'],
                permissions: ['GET /rbac/permissions', 'GET /rbac/export'],
            },
            user: { id: 'u1', isActive: true, deletedAt: null },
        } as unknown as ApiKey);

        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/roles')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/roles/role-1')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'POST', '/rbac/roles/assign')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/permissions')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/export')).resolves.toBeDefined();

        await expect(service.validateApiKey('ag_live_rbac', 'POST', '/rbac/roles')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey('ag_live_rbac', 'DELETE', '/rbac/roles/role-1')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey('ag_live_rbac', 'POST', '/rbac/import')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/overrides/user-1')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/users')).rejects.toThrow(
            ForbiddenException,
        );
    });

    it('rejects API keys whose owning user is missing, inactive, or soft-deleted', async () => {
        repo.findOne.mockResolvedValueOnce({
            id: 'k-missing',
            status: 'ACTIVE',
            expiresAt: null,
            user: null,
        } as unknown as ApiKey);
        await expect(service.validateApiKey('ag_live_no_user')).rejects.toThrow(
            UnauthorizedException,
        );

        repo.findOne.mockResolvedValueOnce({
            id: 'k-inactive',
            status: 'ACTIVE',
            expiresAt: null,
            user: { id: 'u1', isActive: false, deletedAt: null },
        } as unknown as ApiKey);
        await expect(service.validateApiKey('ag_live_inactive')).rejects.toThrow(
            UnauthorizedException,
        );

        repo.findOne.mockResolvedValueOnce({
            id: 'k-deleted',
            status: 'ACTIVE',
            expiresAt: null,
            user: { id: 'u1', isActive: true, deletedAt: new Date() },
        } as unknown as ApiKey);
        await expect(service.validateApiKey('ag_live_deleted')).rejects.toThrow(
            UnauthorizedException,
        );
    });

    it('enforces permission subset on create/update, blocks reactivating REVOKED keys, and blocks global keys for non-admins', async () => {
        rbacService.getUserPermissions.mockResolvedValue(['user:read']);
        await expect(
            service.create(
                { name: 'Overprivileged', permissions: ['user:read', 'role:write'] } as any,
                'dev-1',
                { userId: 'dev-1', roles: ['DEVELOPER'] },
            ),
        ).rejects.toThrow(ForbiddenException);

        repo.findOne.mockResolvedValueOnce({
            id: 'k-revoked',
            tenantId: 'tenant-a',
            userId: 'dev-1',
            status: 'REVOKED',
        } as unknown as ApiKey);
        await expect(
            service.update('k-revoked', { status: 'ACTIVE' }, { userId: 'dev-1', roles: ['DEVELOPER'] }),
        ).rejects.toThrow(BadRequestException);

        repo.findOne.mockResolvedValueOnce({
            id: 'k-global',
            tenantId: null,
            userId: 'admin-1',
            status: 'ACTIVE',
        } as unknown as ApiKey);
        await expect(
            service.findByIdOrFail('k-global', { userId: 'dev-1', roles: ['DEVELOPER'] }),
        ).rejects.toThrow(ForbiddenException);

        // Fails closed when actor is present with empty userId
        await expect(
            service.create(
                { name: 'NoActorId', permissions: ['user:read'] } as any,
                'dev-1',
                { userId: '', roles: ['DEVELOPER'] },
            ),
        ).rejects.toThrow(ForbiddenException);
    });
});
