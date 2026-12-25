import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { UserRole } from '../../rbac/entities/user-role.entity';
import { User } from '../../users/entities/user.entity';
import {
    AppNotification,
    type NotificationType,
} from '../entities/app-notification.entity';

export interface CreateNotificationInput {
    type: NotificationType | string;
    title: string;
    message: string;
    href?: string | null;
    metadata?: Record<string, unknown> | null;
}

export interface NotificationListResult {
    items: AppNotification[];
    unreadCount: number;
}

@Injectable()
export class InAppNotificationsService {
    constructor(
        @InjectRepository(AppNotification)
        private readonly notificationRepo: Repository<AppNotification>,
        @InjectRepository(UserRole)
        private readonly userRoleRepo: Repository<UserRole>,
        @InjectRepository(User)
        private readonly userRepo: Repository<User>,
    ) {}

    async notifyUser(
        recipientUserId: string,
        input: CreateNotificationInput,
    ): Promise<AppNotification> {
        const record = this.notificationRepo.create({
            recipientUserId,
            type: input.type,
            title: input.title,
            message: input.message,
            href: input.href ?? null,
            metadata: input.metadata ?? null,
            isRead: false,
            readAt: null,
        });
        return this.notificationRepo.save(record);
    }

    async notifyAdmins(input: CreateNotificationInput): Promise<AppNotification[]> {
        const adminRoleRows = await this.userRoleRepo
            .createQueryBuilder('ur')
            .innerJoin('ur.role', 'r')
            .where('r.code IN (:...codes)', { codes: ['SUPER_ADMIN', 'ADMIN'] })
            .select('ur.user_id', 'userId')
            .getRawMany<{ userId: string }>();

        const candidateIds = Array.from(
            new Set(adminRoleRows.map((row) => row.userId).filter(Boolean)),
        );
        if (candidateIds.length === 0) {
            return [];
        }

        const activeAdmins = await this.userRepo.find({
            where: { id: In(candidateIds), isActive: true },
            select: { id: true },
        });
        if (activeAdmins.length === 0) {
            return [];
        }

        const records = activeAdmins.map((admin) =>
            this.notificationRepo.create({
                recipientUserId: admin.id,
                type: input.type,
                title: input.title,
                message: input.message,
                href: input.href ?? null,
                metadata: input.metadata ?? null,
                isRead: false,
                readAt: null,
            }),
        );
        return this.notificationRepo.save(records);
    }

    async listForUser(
        userId: string,
        options?: { limit?: number; unreadOnly?: boolean },
    ): Promise<NotificationListResult> {
        const limit = Math.min(Math.max(Number(options?.limit) || 20, 1), 100);
        const where = options?.unreadOnly
            ? { recipientUserId: userId, isRead: false }
            : { recipientUserId: userId };

        const [items, unreadCount] = await Promise.all([
            this.notificationRepo.find({
                where,
                order: { createdAt: 'DESC' },
                take: limit,
            }),
            this.notificationRepo.count({
                where: { recipientUserId: userId, isRead: false },
            }),
        ]);

        return { items, unreadCount };
    }

    async markRead(userId: string, notificationId: string): Promise<AppNotification> {
        const notification = await this.notificationRepo.findOne({
            where: { id: notificationId, recipientUserId: userId },
        });
        if (!notification) {
            throw new NotFoundException('Notification not found');
        }
        if (!notification.isRead) {
            notification.isRead = true;
            notification.readAt = new Date();
            return this.notificationRepo.save(notification);
        }
        return notification;
    }

    async markAllRead(userId: string): Promise<{ updated: number }> {
        const result = await this.notificationRepo.update(
            { recipientUserId: userId, isRead: false },
            { isRead: true, readAt: new Date() },
        );
        return { updated: result.affected ?? 0 };
    }
}
