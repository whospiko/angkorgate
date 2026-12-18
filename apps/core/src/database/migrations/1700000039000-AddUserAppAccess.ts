import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserAppAccess1700000039000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE app_settings
            ADD COLUMN IF NOT EXISTS require_app_assignment BOOLEAN NOT NULL DEFAULT FALSE;
        `);

        await q.query(`
            CREATE TABLE IF NOT EXISTS user_app_access (
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                app_id UUID NOT NULL REFERENCES app_settings(id) ON DELETE CASCADE,
                assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                assigned_by UUID,
                PRIMARY KEY (user_id, app_id)
            );
        `);

        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_user_app_access_app_id
            ON user_app_access(app_id);
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`DROP INDEX IF EXISTS idx_user_app_access_app_id;`);
        await q.query(`DROP TABLE IF EXISTS user_app_access;`);
        await q.query(`
            ALTER TABLE app_settings
            DROP COLUMN IF EXISTS require_app_assignment;
        `);
    }
}
