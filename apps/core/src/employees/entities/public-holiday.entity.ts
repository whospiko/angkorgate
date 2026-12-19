import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
    UpdateDateColumn,
} from 'typeorm';

@Entity('public_holidays')
@Index('idx_public_holidays_date', ['date'])
@Index('idx_public_holidays_app_code', ['appCode'])
@Index('idx_public_holidays_tenant_id', ['tenantId'])
export class PublicHoliday {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'date' })
    date: string;

    @Column({ type: 'varchar', length: 150 })
    name: string;

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @Column({ name: 'app_code', type: 'varchar', length: 50, nullable: true })
    appCode: string | null;

    @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
    tenantId?: string | null;

    @Column({ name: 'is_recurring', type: 'boolean', default: false })
    isRecurring: boolean;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: colTimestamptz() })
    updatedAt: Date;
}
