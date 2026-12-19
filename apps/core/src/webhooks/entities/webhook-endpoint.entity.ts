import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

export type WebhookEventType =
    | 'employee.onboarded'
    | 'employee.updated'
    | 'employee.terminated'
    | 'leave.requested'
    | 'leave.approved'
    | 'leave.rejected'
    | 'leave.cancelled'
    | 'attendance.clocked_in'
    | 'attendance.clocked_out';

@Entity('webhook_endpoints')
@Index('idx_webhook_endpoints_tenant_id', ['tenantId'])
export class WebhookEndpoint {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 100 })
    name: string;

    @Column({ type: 'text' })
    url: string;

    @Column({ type: 'varchar', length: 128 })
    secret: string;

    @Column({ type: 'simple-json' })
    events: string[];

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
    tenantId?: string | null;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: colTimestamptz() })
    updatedAt: Date;
}
