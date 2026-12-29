import { MigrationInterface, QueryRunner } from 'typeorm';

const ENTERPRISE_INDEXES: ReadonlyArray<{ name: string; sql: string }> = [
    {
        name: 'idx_users_created_at_desc',
        sql: `CREATE INDEX IF NOT EXISTS idx_users_created_at_desc ON users (created_at DESC)`,
    },
    {
        name: 'idx_users_created_by_user_id',
        sql: `CREATE INDEX IF NOT EXISTS idx_users_created_by_user_id ON users (created_by_user_id)`,
    },
    {
        name: 'idx_audit_logs_created_at_desc',
        sql: `CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at_desc ON audit_logs (created_at DESC)`,
    },
    {
        name: 'idx_audit_logs_tenant_created_at',
        sql: `CREATE INDEX IF NOT EXISTS idx_audit_logs_tenant_created_at ON audit_logs (tenant_id, created_at DESC)`,
    },
    {
        name: 'idx_audit_logs_action',
        sql: `CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs (action)`,
    },
    {
        name: 'idx_refresh_tokens_expires_at',
        sql: `CREATE INDEX IF NOT EXISTS idx_refresh_tokens_expires_at ON refresh_tokens (expires_at)`,
    },
    {
        name: 'idx_login_attempts_created_at',
        sql: `CREATE INDEX IF NOT EXISTS idx_login_attempts_created_at ON login_attempts (created_at DESC)`,
    },
    {
        name: 'idx_login_attempts_ip_address',
        sql: `CREATE INDEX IF NOT EXISTS idx_login_attempts_ip_address ON login_attempts (ip_address)`,
    },
    {
        name: 'idx_user_roles_role_id',
        sql: `CREATE INDEX IF NOT EXISTS idx_user_roles_role_id ON user_roles (role_id)`,
    },
    {
        name: 'idx_role_permissions_permission_id',
        sql: `CREATE INDEX IF NOT EXISTS idx_role_permissions_permission_id ON role_permissions (permission_id)`,
    },
    {
        name: 'idx_api_keys_app_code',
        sql: `CREATE INDEX IF NOT EXISTS idx_api_keys_app_code ON api_keys (app_code)`,
    },
    {
        name: 'idx_api_keys_expires_at',
        sql: `CREATE INDEX IF NOT EXISTS idx_api_keys_expires_at ON api_keys (expires_at)`,
    },
];

export class AddEnterpriseScaleIndexes1700000051000 implements MigrationInterface {
    name = 'AddEnterpriseScaleIndexes1700000051000';

    public async up(q: QueryRunner): Promise<void> {
        for (const index of ENTERPRISE_INDEXES) {
            await q.query(index.sql);
        }
    }

    public async down(q: QueryRunner): Promise<void> {
        for (const index of ENTERPRISE_INDEXES) {
            await q.query(`DROP INDEX IF EXISTS ${index.name}`);
        }
    }
}
