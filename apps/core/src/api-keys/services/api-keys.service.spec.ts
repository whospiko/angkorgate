import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import * as crypto from 'crypto';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { ApiKey } from '../entities/api-key.entity';
import { ApiKeysService } from './api-keys.service';

describe('ApiKeysService', () => {
    let service: ApiKeysService;
    let repo: ReturnType<typeof createMockRepository<ApiKey>>;

    beforeEach(async () => {
        repo = createMockRepository<ApiKey>();

        const moduleRef = await Test.createTestingModule({
            providers: [
                ApiKeysService,
                { provide: getRepositoryToken(ApiKey), useValue: repo },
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
});
