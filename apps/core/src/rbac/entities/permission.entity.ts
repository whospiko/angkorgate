import { Column, Entity, Index, OneToMany, PrimaryGeneratedColumn } from "typeorm";
import { RolePermission } from "./role-permission.entity";
import { UserPermissionOverride } from "./user-permission-override.entity";

@Entity('permissions')
@Index('idx_permissions_app_code', ['appCode'])
@Index('idx_permissions_tenant_id', ['tenantId'])
export class Permission {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 100, unique: true })
    code: string; // 'patient:read' or 'clinic:patients:read'

    @Column({ name: 'app_code', type: 'varchar', length: 50, nullable: true })
    appCode: string | null;

    @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
    tenantId?: string | null;

    @Column({ type: 'varchar', length: 50 })
    resource: string; // 'patient'

    @Column({ type: 'varchar', length: 50 })
    action: string; // 'read' | 'write' | 'delete'

    @Column({ type: 'text', nullable: true })
    description: string | null;

    @OneToMany(() => RolePermission, (rp) => rp.permission)
    rolePermissions: RolePermission[];

    @OneToMany(() => UserPermissionOverride, (o) => o.permission)
    overrides: UserPermissionOverride[];
}