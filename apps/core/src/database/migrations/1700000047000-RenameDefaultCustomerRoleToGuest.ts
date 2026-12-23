import { MigrationInterface, QueryRunner } from 'typeorm';

export class RenameDefaultCustomerRoleToGuest1700000047000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            UPDATE roles
            SET code = 'GUEST',
                name = 'Guest',
                description = 'Self-service account portal access only'
            WHERE code = 'CUSTOMER'
              AND app_code IS NULL
              AND NOT EXISTS (
                  SELECT 1 FROM roles r2 WHERE r2.code = 'GUEST' AND r2.app_code IS NULL
              );
        `);

        await q.query(`
            ALTER TABLE system_configs
            ALTER COLUMN default_register_roles SET DEFAULT 'GUEST';
        `);

        await q.query(`
            UPDATE system_configs
            SET default_register_roles = array_to_string(
                array_replace(string_to_array(default_register_roles, ','), 'CUSTOMER', 'GUEST'),
                ','
            )
            WHERE default_register_roles IS NOT NULL
              AND 'CUSTOMER' = ANY(string_to_array(default_register_roles, ','));
        `);

        await q.query(`
            UPDATE app_settings
            SET default_register_roles = array_replace(default_register_roles, 'CUSTOMER', 'GUEST')
            WHERE 'CUSTOMER' = ANY(default_register_roles);
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            UPDATE app_settings
            SET default_register_roles = array_replace(default_register_roles, 'GUEST', 'CUSTOMER')
            WHERE 'GUEST' = ANY(default_register_roles);
        `);

        await q.query(`
            UPDATE system_configs
            SET default_register_roles = 'CUSTOMER'
            WHERE default_register_roles = 'GUEST';
        `);

        await q.query(`
            ALTER TABLE system_configs
            ALTER COLUMN default_register_roles SET DEFAULT 'CUSTOMER';
        `);

        await q.query(`
            UPDATE roles
            SET code = 'CUSTOMER',
                name = 'Customer',
                description = 'Self-service account portal access only'
            WHERE code = 'GUEST'
              AND app_code IS NULL
              AND NOT EXISTS (
                  SELECT 1 FROM roles r2 WHERE r2.code = 'CUSTOMER' AND r2.app_code IS NULL
              );
        `);
    }
}
