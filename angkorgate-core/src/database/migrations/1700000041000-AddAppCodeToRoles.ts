import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAppCodeToRoles1700000041000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE roles
            ADD COLUMN IF NOT EXISTS app_code VARCHAR(50) NULL;
        `);

        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_roles_app_code
            ON roles(app_code);
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`DROP INDEX IF EXISTS idx_roles_app_code;`);
        await q.query(`
            ALTER TABLE roles
            DROP COLUMN IF EXISTS app_code;
        `);
    }
}
