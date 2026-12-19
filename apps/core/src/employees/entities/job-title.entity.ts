import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    OneToMany,
    PrimaryGeneratedColumn,
} from 'typeorm';
import { EmployeePosition } from './employee-position.entity';

@Entity('job_titles')
@Index('idx_job_titles_app_code', ['appCode'])
@Index('idx_job_titles_tenant_id', ['tenantId'])
export class JobTitle {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 50, unique: true })
    code: string; // 'DOCTOR', 'CASHIER', 'CONCIERGE'

    @Column({ type: 'varchar', length: 100 })
    name: string; // 'Doctor', 'Cashier', 'Concierge'

    @Column({ type: 'text', nullable: true })
    description: string | null;

    /** Which app/industry this title belongs to — helps filter seeds */
    @Column({ type: 'varchar', length: 50, nullable: true })
    category: string | null; // 'CLINIC', 'HOTEL', 'POS', 'GENERAL'

    @Column({ name: 'app_code', type: 'varchar', length: 50, nullable: true })
    appCode: string | null;

    @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
    tenantId?: string | null;

    @Column({ name: 'is_active', type: 'boolean', default: true })
    isActive: boolean;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @OneToMany(() => EmployeePosition, (p) => p.jobTitle)
    positions: EmployeePosition[];
}