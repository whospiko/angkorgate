import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddMultiTenantAndAppOwnership1700000045000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            CREATE TABLE IF NOT EXISTS tenants (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                slug VARCHAR(60) NOT NULL UNIQUE,
                name VARCHAR(120) NOT NULL,
                description TEXT NULL,
                owner_user_id UUID NULL,
                is_default BOOLEAN NOT NULL DEFAULT FALSE,
                is_active BOOLEAN NOT NULL DEFAULT TRUE,
                allow_self_registration BOOLEAN NULL,
                require_email_verification BOOLEAN NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);
        await q.query(`
            CREATE UNIQUE INDEX IF NOT EXISTS idx_tenants_slug
            ON tenants(slug);
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_tenants_owner
            ON tenants(owner_user_id);
        `);

        await q.query(`
            CREATE TABLE IF NOT EXISTS tenant_members (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                role VARCHAR(30) NOT NULL DEFAULT 'MEMBER',
                invited_by_user_id UUID NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                CONSTRAINT uq_tenant_member UNIQUE (tenant_id, user_id)
            );
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_tenant_members_tenant
            ON tenant_members(tenant_id);
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_tenant_members_user
            ON tenant_members(user_id);
        `);

        await q.query(`
            ALTER TABLE app_settings
            ADD COLUMN IF NOT EXISTS tenant_id UUID NULL,
            ADD COLUMN IF NOT EXISTS owner_user_id UUID NULL;
        `);
        await q.query(`CREATE INDEX IF NOT EXISTS idx_app_settings_tenant ON app_settings(tenant_id);`);
        await q.query(`CREATE INDEX IF NOT EXISTS idx_app_settings_owner ON app_settings(owner_user_id);`);

        await q.query(`
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS primary_tenant_id UUID NULL,
            ADD COLUMN IF NOT EXISTS created_by_user_id UUID NULL;
        `);
        await q.query(`CREATE INDEX IF NOT EXISTS idx_users_primary_tenant ON users(primary_tenant_id);`);

        for (const tbl of [
            'roles',
            'permissions',
            'api_keys',
            'webhook_endpoints',
            'audit_logs',
            'employees',
            'departments',
            'job_titles',
            'public_holidays',
            'attendance_policies',
        ]) {
            await q.query(`
                ALTER TABLE ${tbl}
                ADD COLUMN IF NOT EXISTS tenant_id UUID NULL;
            `);
            await q.query(`
                CREATE INDEX IF NOT EXISTS idx_${tbl}_tenant_id
                ON ${tbl}(tenant_id);
            `);
        }

        // Seed default workspace and associate existing app registrations cleanly
        await q.query(`
            INSERT INTO tenants (slug, name, description, is_default, is_active)
            VALUES (
                'default',
                'Default Workspace',
                'Primary platform workspace for system applications and administrators.',
                TRUE,
                TRUE
            )
            ON CONFLICT (slug) DO NOTHING;
        `);

        await q.query(`
            UPDATE app_settings
            SET tenant_id = (SELECT id FROM tenants WHERE slug = 'default' LIMIT 1)
            WHERE tenant_id IS NULL;
        `);

        // Ensure DEVELOPER role carries scoped tenant/app management permissions
        await q.query(`
            INSERT INTO role_permissions (role_id, permission_id)
            SELECT r.id, p.id
            FROM roles r
            JOIN permissions p ON p.code IN (
                'user:write',
                'role:read',
                'role:write',
                'permission:read',
                'permission:write',
                'employee:write'
            )
            WHERE r.code = 'DEVELOPER'
            ON CONFLICT DO NOTHING;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        for (const tbl of [
            'attendance_policies',
            'public_holidays',
            'job_titles',
            'departments',
            'employees',
            'audit_logs',
            'webhook_endpoints',
            'api_keys',
            'permissions',
            'roles',
        ]) {
            await q.query(`DROP INDEX IF EXISTS idx_${tbl}_tenant_id;`);
            await q.query(`ALTER TABLE ${tbl} DROP COLUMN IF EXISTS tenant_id;`);
        }

        await q.query(`DROP INDEX IF EXISTS idx_users_primary_tenant;`);
        await q.query(`
            ALTER TABLE users
            DROP COLUMN IF EXISTS created_by_user_id,
            DROP COLUMN IF EXISTS primary_tenant_id;
        `);

        await q.query(`DROP INDEX IF EXISTS idx_app_settings_owner;`);
        await q.query(`DROP INDEX IF EXISTS idx_app_settings_tenant;`);
        await q.query(`
            ALTER TABLE app_settings
            DROP COLUMN IF EXISTS owner_user_id,
            DROP COLUMN IF EXISTS tenant_id;
        `);

        await q.query(`DROP TABLE IF EXISTS tenant_members;`);
        await q.query(`DROP TABLE IF EXISTS tenants;`);
    }
}
