import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddApiKeyAllowedEndpoints1700000046000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE api_keys
            ADD COLUMN IF NOT EXISTS allowed_endpoints JSONB NOT NULL DEFAULT '{}'::jsonb;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE api_keys
            DROP COLUMN IF EXISTS allowed_endpoints;
        `);
    }
}
