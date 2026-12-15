import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddLogoSizeToSystemConfig1700000037000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS logo_size INTEGER;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS logo_size;
        `);
    }
}
