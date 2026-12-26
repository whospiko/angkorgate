import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAppearanceSettingsToSystemConfig1700000049000
    implements MigrationInterface
{
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS ui_theme VARCHAR(64) NOT NULL DEFAULT 'entra-slate',
            ADD COLUMN IF NOT EXISTS ui_font VARCHAR(64) NOT NULL DEFAULT 'google-sans',
            ADD COLUMN IF NOT EXISTS ui_mono_font VARCHAR(64) NOT NULL DEFAULT 'jetbrains-mono',
            ADD COLUMN IF NOT EXISTS color_mode VARCHAR(16) NOT NULL DEFAULT 'dark';
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS color_mode,
            DROP COLUMN IF EXISTS ui_mono_font,
            DROP COLUMN IF EXISTS ui_font,
            DROP COLUMN IF EXISTS ui_theme;
        `);
    }
}
