import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAppRbacModeAndAppPermissions1700000040000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE app_settings
            ADD COLUMN IF NOT EXISTS rbac_mode VARCHAR(20) NOT NULL DEFAULT 'APP_LOCAL';
        `);

        await q.query(`
            ALTER TABLE permissions
            ADD COLUMN IF NOT EXISTS app_code VARCHAR(50) NULL;
        `);

        await q.query(`
            ALTER TABLE permissions
            DROP CONSTRAINT IF EXISTS permissions_resource_action_key;
        `);

        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_permissions_app_code
            ON permissions(app_code);
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`DROP INDEX IF EXISTS idx_permissions_app_code;`);
        await q.query(`
            ALTER TABLE permissions
            DROP COLUMN IF EXISTS app_code;
        `);
        await q.query(`
            ALTER TABLE app_settings
            DROP COLUMN IF EXISTS rbac_mode;
        `);
    }
}
