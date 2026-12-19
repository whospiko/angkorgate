import { colTimestamptz } from '../../common/utils/db-types.util';
import {
    Column,
    CreateDateColumn,
    Entity,
    Index,
    JoinColumn,
    ManyToOne,
    PrimaryGeneratedColumn,
    Unique,
    UpdateDateColumn,
} from 'typeorm';
import { Tenant } from './tenant.entity';
import { User } from '../../users/entities/user.entity';

export const TENANT_MEMBER_ROLES = ['OWNER', 'ADMIN', 'DEVELOPER', 'MEMBER'] as const;
export type TenantMemberRole = (typeof TENANT_MEMBER_ROLES)[number];

@Entity('tenant_members')
@Unique('uq_tenant_member', ['tenantId', 'userId'])
@Index('idx_tenant_members_tenant', ['tenantId'])
@Index('idx_tenant_members_user', ['userId'])
export class TenantMember {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ name: 'tenant_id', type: 'uuid' })
    tenantId: string;

    @ManyToOne(() => Tenant, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'tenant_id' })
    tenant: Tenant;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ type: 'varchar', length: 30, default: 'MEMBER' })
    role: TenantMemberRole;

    @Column({ name: 'invited_by_user_id', type: 'uuid', nullable: true })
    invitedByUserId: string | null;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: colTimestamptz() })
    updatedAt: Date;
}
