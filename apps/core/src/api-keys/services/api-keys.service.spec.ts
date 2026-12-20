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

    it('exposes both employees and users schema metadata with complete employee Open API fields', () => {
        const resources = service.getSchemaResources();
        const employees = resources.find((r) => r.resource === 'employees');
        const users = resources.find((r) => r.resource === 'users');

        expect(employees).toBeDefined();
        expect(users).toBeDefined();
        expect(employees!.supportedMethods).toEqual(['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);
        expect(users!.supportedMethods).toEqual(['GET', 'POST', 'PATCH', 'PUT', 'DELETE']);
        expect(employees!.endpoints.some((e) => e.path === '/employees/by-code/:code')).toBe(true);
        expect(employees!.endpoints.some((e) => e.path === '/departments')).toBe(true);
        expect(users!.endpoints.some((e) => e.path === '/users/:id/apps' && e.method === 'PUT')).toBe(true);

        const fieldNames = employees!.fields.map((f) => f.name);
        expect(fieldNames).toEqual(
            expect.arrayContaining([
                'id',
                'userId',
                'appCode',
                'employeeCode',
                'fullName',
                'gender',
                'employmentStatus',
                'employmentType',
                'managerId',
                'dateOfBirth',
                'hireDate',
                'terminationDate',
                'phone',
                'nationalId',
                'address',
                'avatarUrl',
                'annualLeaveQuota',
                'sickLeaveQuota',
                'usedAnnualDays',
                'usedSickDays',
                'positions',
                'schedules',
                'createdAt',
                'updatedAt',
            ]),
        );
    });

    it('enforces employees resource and method restrictions across all HR sub-routes', async () => {
        const rawKey = 'ag_live_testkey123456';
        const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');

        const updateQb = {
            update: jest.fn().mockReturnThis(),
            set: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
        };
        repo.createQueryBuilder.mockReturnValue(updateQb as never);

        repo.findOne.mockResolvedValue({
            id: 'k1',
            keyHash,
            status: 'ACTIVE',
            expiresAt: null,
            allowedResources: ['employees'],
            allowedMethods: { employees: ['GET'] },
        } as unknown as ApiKey);

        // Allowed GET on HR sub-resources
        await expect(service.validateApiKey(rawKey, 'GET', '/employees')).resolves.toBeDefined();
        await expect(service.validateApiKey(rawKey, 'GET', '/departments')).resolves.toBeDefined();
        await expect(service.validateApiKey(rawKey, 'GET', '/job-titles')).resolves.toBeDefined();
        await expect(service.validateApiKey(rawKey, 'GET', '/leave-requests')).resolves.toBeDefined();
        await expect(service.validateApiKey(rawKey, 'GET', '/leave-policies')).resolves.toBeDefined();
        await expect(service.validateApiKey(rawKey, 'GET', '/attendance-policies')).resolves.toBeDefined();
        await expect(service.validateApiKey(rawKey, 'GET', '/attribute-schemas')).resolves.toBeDefined();

        // Disallowed write method on HR sub-resources
        await expect(service.validateApiKey(rawKey, 'POST', '/departments')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey(rawKey, 'PATCH', '/leave-requests/123/review')).rejects.toThrow(
            ForbiddenException,
        );

        // Disallowed resource (/users)
        await expect(service.validateApiKey(rawKey, 'GET', '/users')).rejects.toThrow(
            ForbiddenException,
        );
    });

    it('blocks users-only API key from accessing HR sub-routes', async () => {
        const rawKey = 'ag_live_users_only_key';
        repo.findOne.mockResolvedValue({
            id: 'k2',
            status: 'ACTIVE',
            expiresAt: null,
            allowedResources: ['users'],
            allowedMethods: { users: ['GET'] },
        } as unknown as ApiKey);

        await expect(service.validateApiKey(rawKey, 'GET', '/departments')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey(rawKey, 'GET', '/leave-requests')).rejects.toThrow(
            ForbiddenException,
        );
    });

    it('rejects missing or revoked API keys', async () => {
        await expect(service.validateApiKey('')).rejects.toThrow(UnauthorizedException);
        repo.findOne.mockResolvedValue({
            id: 'k3',
            status: 'REVOKED',
            expiresAt: null,
            allowedResources: ['employees'],
            allowedMethods: {},
        } as unknown as ApiKey);
        await expect(service.validateApiKey('ag_live_revoked')).rejects.toThrow(
            UnauthorizedException,
        );
    });

    it('enforces granular allowedEndpoints allowlist while allowing /employees/me probe for GET keys', async () => {
        const updateQb = {
            update: jest.fn().mockReturnThis(),
            set: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            execute: jest.fn().mockResolvedValue({ affected: 1 }),
        };
        repo.createQueryBuilder.mockReturnValue(updateQb as never);

        repo.findOne.mockResolvedValue({
            id: 'k4',
            status: 'ACTIVE',
            expiresAt: null,
            allowedResources: ['employees'],
            allowedMethods: { employees: ['GET', 'POST'] },
            allowedEndpoints: {
                employees: [
                    'GET /employees',
                    'GET /employees/:id',
                    'GET /employees/by-code/:code',
                    'POST /employees',
                ],
            },
        } as unknown as ApiKey);

        // Allowed directory endpoints
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/employees')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/employees/emp-123')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/employees/by-code/EMP-0001')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_scoped', 'POST', '/employees')).resolves.toBeDefined();

        // SDK verification probe /employees/me remains allowed when employees GET is permitted
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/employees/me')).resolves.toBeDefined();

        // Excluded HR sub-routes & static routes are rejected with 403
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/attendance-policies')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/leave-requests')).rejects.toThrow(
            ForbiddenException,
        );
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/departments')).rejects.toThrow(
            ForbiddenException,
        );
        // Static /employees/org-chart must NOT match GET /employees/:id
        await expect(service.validateApiKey('ag_live_scoped', 'GET', '/employees/org-chart')).rejects.toThrow(
            ForbiddenException,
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

        // Allowed roles & permissions endpoints
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/roles')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/roles/role-1')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'POST', '/rbac/roles/assign')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/permissions')).resolves.toBeDefined();
        await expect(service.validateApiKey('ag_live_rbac', 'GET', '/rbac/export')).resolves.toBeDefined();

        // Excluded endpoints, disallowed methods, and unpermitted resources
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
