import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddDeveloperRequestsAndNotifications1700000048000
    implements MigrationInterface
{
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            CREATE TABLE IF NOT EXISTS developer_requests (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                status VARCHAR(20) NOT NULL DEFAULT 'PENDING',
                reason TEXT NOT NULL,
                organization_name VARCHAR(120) NULL,
                intended_app VARCHAR(120) NULL,
                reviewed_by_user_id UUID NULL,
                reviewed_at TIMESTAMPTZ NULL,
                review_note TEXT NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_developer_requests_user_id
            ON developer_requests(user_id);
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_developer_requests_status
            ON developer_requests(status);
        `);

        await q.query(`
            CREATE TABLE IF NOT EXISTS app_notifications (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                recipient_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                type VARCHAR(60) NOT NULL,
                title VARCHAR(160) NOT NULL,
                message TEXT NOT NULL,
                href VARCHAR(255) NULL,
                metadata TEXT NULL,
                is_read BOOLEAN NOT NULL DEFAULT FALSE,
                read_at TIMESTAMPTZ NULL,
                created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
            );
        `);

        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_app_notifications_recipient_created
            ON app_notifications(recipient_user_id, created_at);
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_app_notifications_recipient_read
            ON app_notifications(recipient_user_id, is_read);
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`DROP INDEX IF EXISTS idx_app_notifications_recipient_read;`);
        await q.query(`DROP INDEX IF EXISTS idx_app_notifications_recipient_created;`);
        await q.query(`DROP TABLE IF EXISTS app_notifications;`);
        await q.query(`DROP INDEX IF EXISTS idx_developer_requests_status;`);
        await q.query(`DROP INDEX IF EXISTS idx_developer_requests_user_id;`);
        await q.query(`DROP TABLE IF EXISTS developer_requests;`);
    }
}
