import { colArrayText, colTimestamptz, isSqlite } from '../../common/utils/db-types.util';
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
import { User } from '../../users/entities/user.entity';
import { AppSetting } from '../../apps/entities/app-setting.entity';

export type ApiKeyStatus = 'ACTIVE' | 'REVOKED' | 'EXPIRED';

@Entity('api_keys')
@Index('idx_api_keys_hash', ['keyHash'], { unique: true })
@Index('idx_api_keys_user', ['userId'])
@Index('idx_api_keys_status', ['status'])
@Index('idx_api_keys_tenant_id', ['tenantId'])
export class ApiKey {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 100 })
    name: string;

    @Column({ name: 'key_prefix', type: 'varchar', length: 20 })
    keyPrefix: string;

    @Column({ name: 'key_hash', type: 'varchar', length: 64, unique: true })
    keyHash: string;

    @Column({ name: 'last_four', type: 'varchar', length: 4 })
    lastFour: string;

    @Column({ name: 'user_id', type: 'uuid' })
    userId: string;

    @ManyToOne(() => User, { onDelete: 'CASCADE' })
    @JoinColumn({ name: 'user_id' })
    user: User;

    @Column({ name: 'app_code', type: 'varchar', length: 50, nullable: true })
    appCode: string | null;

    @Column({ name: 'tenant_id', type: 'uuid', nullable: true })
    tenantId?: string | null;

    @ManyToOne(() => AppSetting, { onDelete: 'SET NULL', nullable: true })
    @JoinColumn({ name: 'app_code', referencedColumnName: 'appCode' })
    app: AppSetting | null;

    @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
    status: ApiKeyStatus;

    @Column(colArrayText('allowed_resources'))
    allowedResources: string[];

    /**
     * Map of resource to allowed HTTP methods, e.g.:
     * { "employees": ["GET", "POST"] }
     */
    @Column(
        isSqlite()
            ? { name: 'allowed_methods', type: 'simple-json', nullable: true }
            : {
                  name: 'allowed_methods',
                  type: 'jsonb',
                  default: () => '\'{"employees":["GET"]}\'',
              },
    )
    allowedMethods: Record<string, string[]>;

    /**
     * Optional map of resource to allowed endpoint signatures, e.g.:
     * { "employees": ["GET /employees", "GET /employees/:id", "POST /employees"] }
     * Empty array or omitted key means all endpoints of that resource are allowed.
     */
    @Column(
        isSqlite()
            ? { name: 'allowed_endpoints', type: 'simple-json', nullable: true }
            : {
                  name: 'allowed_endpoints',
                  type: 'jsonb',
                  default: () => '\'{}\'',
              },
    )
    allowedEndpoints: Record<string, string[]>;

    @Column(colArrayText('permissions'))
    permissions: string[];

    /**
     * Map of resource to allowed response fields, e.g.:
     * { "employees": ["id", "employeeCode", "fullName"] }
     * Empty array or omitted means all fields allowed.
     */
    @Column(
        isSqlite()
            ? { name: 'field_projections', type: 'simple-json', nullable: true }
            : {
                  name: 'field_projections',
                  type: 'jsonb',
                  default: () => '\'{}\'',
              },
    )
    fieldProjections: Record<string, string[]>;

    @Column({ name: 'rate_limit', type: 'int', default: 120 })
    rateLimit: number;

    @Column({ name: 'expires_at', type: colTimestamptz(), nullable: true })
    expiresAt: Date | null;

    @Column({ name: 'last_used_at', type: colTimestamptz(), nullable: true })
    lastUsedAt: Date | null;

    @Column({ name: 'total_requests', type: 'bigint', default: 0 })
    totalRequests: number;

    @CreateDateColumn({ name: 'created_at', type: colTimestamptz() })
    createdAt: Date;

    @UpdateDateColumn({ name: 'updated_at', type: colTimestamptz() })
    updatedAt: Date;
}
