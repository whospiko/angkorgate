import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddUserAvatarUrl1700000042000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE users
            ADD COLUMN IF NOT EXISTS avatar_url TEXT;
        `);

        await q.query(`
            UPDATE users
            SET avatar_url = '/auth/avatars/cute/' || id::text || '.svg'
            WHERE avatar_url IS NULL;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE users
            DROP COLUMN IF EXISTS avatar_url;
        `);
    }
}
