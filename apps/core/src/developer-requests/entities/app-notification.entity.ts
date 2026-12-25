import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { colTimestamptz } from '../../common/utils/db-types.util';
import { User } from '../../users/entities/user.entity';

export const NOTIFICATION_TYPES = [
    'DEVELOPER_REQUEST_SUBMITTED',
    'DEVELOPER_REQUEST_APPROVED',
    'DEVELOPER_REQUEST_REJECTED',
    'SYSTEM_ALERT',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

@Entity('app_notifications')
@Index('idx_app_notifications_recipient_created', ['recipientUserId', 'createdAt'])
@Index('idx_app_notifications_recipient_read', ['recipientUserId', 'isRead'])
export class AppNotification {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'recipient_user_id', type: 'uuid' })
    recipientUserId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'recipient_user_id' })
    recipient: User;

    @Column({ type: 'varchar', length: 60 })
    type: NotificationType | string;

    @Column({ type: 'varchar', length: 160 })
    title: string;

    @Column({ type: 'text' })
    message: string;

    @Column({ type: 'varchar', length: 255, nullable: true })
    href: string | null;

    @Column({ type: 'simple-json', nullable: true })
    metadata: Record<string, unknown> | null;

    @Column({ name: 'is_read', type: 'boolean', default: false })
    isRead: boolean;

    @Column({ name: 'read_at', type: colTimestamptz(), nullable: true })
    readAt: Date | null;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;
}
