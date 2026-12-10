import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLoginTemplateToSystemConfig1700000035000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS login_template VARCHAR(64) NOT NULL DEFAULT 'minimal';
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS login_template;
        `);
    }
}
