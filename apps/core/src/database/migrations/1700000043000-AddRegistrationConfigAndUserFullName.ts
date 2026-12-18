import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddRegistrationConfigAndUserFullName1700000043000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS full_name VARCHAR(150) NULL;
        `);

        await q.query(`
            ALTER TABLE app_settings
            ADD COLUMN IF NOT EXISTS default_register_roles TEXT[] NOT NULL DEFAULT '{}';
        `);

        await q.query(`
            ALTER TABLE app_settings
            ADD COLUMN IF NOT EXISTS auto_assign_on_register BOOLEAN NOT NULL DEFAULT TRUE;
        `);

        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS allow_self_registration BOOLEAN NOT NULL DEFAULT TRUE;
        `);

        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS require_email_verification_on_register BOOLEAN NOT NULL DEFAULT TRUE;
        `);

        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS default_register_roles TEXT DEFAULT 'CUSTOMER';
        `);

        await q.query(`
            UPDATE system_configs
            SET default_register_roles = 'CUSTOMER'
            WHERE default_register_roles IS NULL;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS default_register_roles;
        `);
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS require_email_verification_on_register;
        `);
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS allow_self_registration;
        `);
        await q.query(`
            ALTER TABLE app_settings
            DROP COLUMN IF EXISTS auto_assign_on_register;
        `);
        await q.query(`
            ALTER TABLE app_settings
            DROP COLUMN IF EXISTS default_register_roles;
        `);
        await q.query(`
            ALTER TABLE users
            DROP COLUMN IF EXISTS full_name;
        `);
    }
}
