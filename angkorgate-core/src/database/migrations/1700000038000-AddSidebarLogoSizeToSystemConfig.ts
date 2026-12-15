import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddSidebarLogoSizeToSystemConfig1700000038000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS sidebar_logo_size INTEGER;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS sidebar_logo_size;
        `);
    }
}
