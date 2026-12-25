import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';
import { colTimestamptz } from '../../common/utils/db-types.util';
import { User } from '../../users/entities/user.entity';

export const DEVELOPER_REQUEST_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
export type DeveloperRequestStatus = (typeof DEVELOPER_REQUEST_STATUSES)[number];

@Entity('developer_requests')
@Index('idx_developer_requests_user_id', ['userId'])
@Index('idx_developer_requests_status', ['status'])
export class DeveloperRequest {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ type: 'varchar', length: 20, default: 'PENDING' })
    status: DeveloperRequestStatus;

    @Column({ type: 'text' })
    reason: string;

    @Column({ name: 'organization_name', type: 'varchar', length: 120, nullable: true })
    organizationName: string | null;

    @Column({ name: 'intended_app', type: 'varchar', length: 120, nullable: true })
    intendedApp: string | null;

    @Column({ name: 'reviewed_by_user_id', type: 'uuid', nullable: true })
    reviewedByUserId: string | null;

    @Column({ name: 'reviewed_at', type: colTimestamptz(), nullable: true })
    reviewedAt: Date | null;

    @Column({ name: 'review_note', type: 'text', nullable: true })
    reviewNote: string | null;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: colTimestamptz() })
    updatedAt: Date;
}
