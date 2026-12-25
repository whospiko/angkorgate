import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { NotFoundException } from '@nestjs/common';
import { createMockRepository } from '../../../test/mocks/repository.mock';
import { UserRole } from '../../rbac/entities/user-role.entity';
import { User } from '../../users/entities/user.entity';
import { AppNotification } from '../entities/app-notification.entity';
import { InAppNotificationsService } from './in-app-notifications.service';

describe('InAppNotificationsService', () => {
    let service: InAppNotificationsService;
    let notificationRepo: ReturnType<typeof createMockRepository>;
    let userRoleRepo: ReturnType<typeof createMockRepository>;
    let userRepo: ReturnType<typeof createMockRepository>;

    beforeEach(async () => {
        notificationRepo = createMockRepository<AppNotification>();
        userRoleRepo = createMockRepository<UserRole>();
        userRepo = createMockRepository<User>();

        const module = await Test.createTestingModule({
            providers: [
                InAppNotificationsService,
                { provide: getRepositoryToken(AppNotification), useValue: notificationRepo },
                { provide: getRepositoryToken(UserRole), useValue: userRoleRepo },
                { provide: getRepositoryToken(User), useValue: userRepo },
            ],
        }).compile();

        service = module.get(InAppNotificationsService);
    });

    it('notifyAdmins resolves unique active SUPER_ADMIN/ADMIN users and creates notifications', async () => {
        userRoleRepo.createQueryBuilder.mockReturnValue({
            innerJoin: jest.fn().mockReturnThis(),
            where: jest.fn().mockReturnThis(),
            select: jest.fn().mockReturnThis(),
            getRawMany: jest.fn().mockResolvedValue([
                { userId: 'admin-1' },
                { userId: 'admin-1' },
                { userId: 'admin-2' },
            ]),
        });
        userRepo.find.mockResolvedValue([{ id: 'admin-1' }, { id: 'admin-2' }]);
        notificationRepo.save.mockImplementation(async (rows) => rows);
        notificationRepo.create.mockImplementation((row) => row);

        const created = await service.notifyAdmins({
            type: 'DEVELOPER_REQUEST_SUBMITTED',
            title: 'New Developer Account Request',
            message: 'demo2@angkorgate.local requested Developer access.',
            href: '/developer-requests',
        });

        expect(created).toHaveLength(2);
        expect(created[0].recipientUserId).toBe('admin-1');
        expect(created[1].recipientUserId).toBe('admin-2');
        expect(created[0].isRead).toBe(false);
    });

    it('listForUser returns items and unreadCount', async () => {
        notificationRepo.find.mockResolvedValue([{ id: 'n-1', isRead: false }]);
        notificationRepo.count.mockResolvedValue(1);

        const res = await service.listForUser('admin-1', { limit: 10 });
        expect(res.items).toHaveLength(1);
        expect(res.unreadCount).toBe(1);
    });

    it('markRead throws NotFoundException when notification does not belong to user', async () => {
        notificationRepo.findOne.mockResolvedValue(null);
        await expect(service.markRead('user-2', 'n-1')).rejects.toThrow(NotFoundException);
    });

    it('markAllRead updates unread items for user and returns affected count', async () => {
        notificationRepo.update.mockResolvedValue({ affected: 3 });
        const res = await service.markAllRead('admin-1');
        expect(res).toEqual({ updated: 3 });
    });
});
