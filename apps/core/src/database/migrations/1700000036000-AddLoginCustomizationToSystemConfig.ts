import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLoginCustomizationToSystemConfig1700000036000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS login_customization TEXT;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS login_customization;
        `);
    }
}
