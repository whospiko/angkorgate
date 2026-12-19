import { colTimestamptz, colInet, colIdIncrement } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('audit_logs')
@Index('idx_audit_entity', ['entity', 'entityId'])
@Index('idx_audit_logs_tenant_id', ['tenantId'])
export class AuditLog {
    @PrimaryGeneratedColumn('increment', colIdIncrement())
    id: string;

    @Column({ name: 'actor_id', type: 'uuid', nullable: true })
    actorId: string | null;

    @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
    tenantId?: string | null;

    @Column({ type: 'varchar', length: 100 })
    action: string; // 'patient.create', 'user.disable', 'role.assign'

    @Column({ type: 'varchar', length: 50 })
    entity: string; // 'patient', 'user', 'role'

    @Column({ name: 'entity_id', type: 'uuid', nullable: true })
    entityId: string | null;

    @Column({ name: 'old_value', type: 'jsonb', nullable: true })
    oldValue: Record<string, unknown> | null;

    @Column({ name: 'new_value', type: 'jsonb', nullable: true })
    newValue: Record<string, unknown> | null;

    @Column({ name: 'ip_address', type: colInet(), nullable: true })
    ipAddress: string | null;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;
}