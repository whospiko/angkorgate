import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { AuditService } from '../../audit/services/audit.service';
import { RbacService } from '../../rbac/services/rbac.service';
import { TenantsService } from '../../tenants/tenants.service';
import { User } from '../../users/entities/user.entity';
import { DeveloperRequest } from '../entities/developer-request.entity';
import {
    DeveloperRequestsService,
    buildWorkspaceSlugFromName,
} from './developer-requests.service';
import { InAppNotificationsService } from './in-app-notifications.service';

describe('DeveloperRequestsService', () => {
    let service: DeveloperRequestsService;
    let requestRepo: ReturnType<typeof createMockRepository>;
    let userRepo: ReturnType<typeof createMockRepository>;
    let rbacService: { getUserRoleCodes: jest.Mock; assignRoleToUser: jest.Mock };
    let notifications: { notifyAdmins: jest.Mock; notifyUser: jest.Mock };
    let audit: { log: jest.Mock };
    let tenantsService: { create: jest.Mock };

    beforeEach(async () => {
        requestRepo = createMockRepository<DeveloperRequest>();
        userRepo = createMockRepository<User>();
        rbacService = {
            getUserRoleCodes: jest.fn(),
            assignRoleToUser: jest.fn().mockResolvedValue(undefined),
        };
        notifications = {
            notifyAdmins: jest.fn().mockResolvedValue([]),
            notifyUser: jest.fn().mockResolvedValue({}),
        };
        audit = {
            log: jest.fn().mockResolvedValue(undefined),
        };
        tenantsService = {
            create: jest.fn().mockResolvedValue({
                id: 'ws-1',
                slug: 'krongdevs-workspace',
                name: 'KrongDevs Workspace',
            }),
        };

        const module = await Test.createTestingModule({
            providers: [
                DeveloperRequestsService,
                { provide: getRepositoryToken(DeveloperRequest), useValue: requestRepo },
                { provide: getRepositoryToken(User), useValue: userRepo },
                { provide: RbacService, useValue: rbacService },
                { provide: InAppNotificationsService, useValue: notifications },
                { provide: AuditService, useValue: audit },
                { provide: TenantsService, useValue: tenantsService },
            ],
        }).compile();

        service = module.get(DeveloperRequestsService);
    });

    it('submits a pending developer request and notifies admins', async () => {
        userRepo.findOne.mockResolvedValue({
            id: 'u-guest',
            email: 'demo2@angkorgate.local',
            fullName: 'demo2',
        });
        rbacService.getUserRoleCodes.mockResolvedValue(['GUEST']);
        requestRepo.findOne.mockResolvedValue(null);
        requestRepo.create.mockImplementation((entity) => entity);
        requestRepo.save.mockImplementation(async (entity) => ({
            id: 'req-1',
            ...entity,
        }));

        const saved = await service.submitRequest('u-guest', {
            reason: 'Need API keys to integrate clinic-app OIDC flow',
            organizationName: 'KrongDevs',
            intendedApp: 'clinic-app',
        });

        expect(saved.status).toBe('PENDING');
        expect(notifications.notifyAdmins).toHaveBeenCalledWith(
            expect.objectContaining({
                type: 'DEVELOPER_REQUEST_SUBMITTED',
                href: '/developer-requests',
            }),
        );
        expect(audit.log).toHaveBeenCalledWith(
            expect.objectContaining({ action: 'developer_request.submit' }),
        );
    });

    it('blocks submission if user already has DEVELOPER role or a pending request', async () => {
        userRepo.findOne.mockResolvedValue({ id: 'u-dev', email: 'dev@test.local' });
        rbacService.getUserRoleCodes.mockResolvedValue(['DEVELOPER']);

        await expect(
            service.submitRequest('u-dev', { reason: 'Testing duplicate role rejection' }),
        ).rejects.toThrow(ConflictException);

        rbacService.getUserRoleCodes.mockResolvedValue(['GUEST']);
        requestRepo.findOne.mockResolvedValue({ id: 'req-open', status: 'PENDING' });

        await expect(
            service.submitRequest('u-dev', { reason: 'Testing duplicate pending request' }),
        ).rejects.toThrow(ConflictException);
    });

    it('approves a pending request, grants DEVELOPER role, and notifies requester', async () => {
        requestRepo.findOne.mockResolvedValue({
            id: 'req-1',
            userId: 'u-guest',
            status: 'PENDING',
            organizationName: 'KrongDevs Workspace',
            intendedApp: 'clinic-app',
        });
        requestRepo.save.mockImplementation(async (entity) => entity);

        const approved = await service.approveRequest('req-1', 'admin-1', {
            reviewNote: 'Welcome aboard!',
        });

        expect(approved.status).toBe('APPROVED');
        expect(rbacService.assignRoleToUser).toHaveBeenCalledWith(
            'u-guest',
            'DEVELOPER',
            'admin-1',
        );
        expect(tenantsService.create).toHaveBeenCalledWith(
            expect.objectContaining({
                name: 'KrongDevs Workspace',
                slug: 'krongdevs-workspace',
            }),
            'u-guest',
            ['DEVELOPER'],
        );
        expect(notifications.notifyUser).toHaveBeenCalledWith(
            'u-guest',
            expect.objectContaining({
                type: 'DEVELOPER_REQUEST_APPROVED',
                href: '/tenants',
            }),
        );
        expect(buildWorkspaceSlugFromName('KrongDevs Workspace')).toBe('krongdevs-workspace');
        expect(buildWorkspaceSlugFromName('default')).toMatch(/^dev-/);
    });

    it('rejects a pending request with note and prevents double review', async () => {
        requestRepo.findOne.mockResolvedValue({
            id: 'req-1',
            userId: 'u-guest',
            status: 'PENDING',
        });
        requestRepo.save.mockImplementation(async (entity) => entity);

        const rejected = await service.rejectRequest('req-1', 'admin-1', {
            reviewNote: 'Please specify which app you need.',
        });
        expect(rejected.status).toBe('REJECTED');
        expect(notifications.notifyUser).toHaveBeenCalledWith(
            'u-guest',
            expect.objectContaining({
                type: 'DEVELOPER_REQUEST_REJECTED',
                href: '/account?tab=developer',
            }),
        );

        requestRepo.findOne.mockResolvedValue({
            id: 'req-1',
            userId: 'u-guest',
            status: 'REJECTED',
        });
        await expect(service.approveRequest('req-1', 'admin-1')).rejects.toThrow(
            BadRequestException,
        );
    });
});
