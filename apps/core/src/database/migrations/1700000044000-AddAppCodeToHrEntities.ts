import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddAppCodeToHrEntities1700000044000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE employees
            ADD COLUMN IF NOT EXISTS app_code VARCHAR(50) NULL;
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_employees_app_code
            ON employees(app_code);
        `);

        await q.query(`
            ALTER TABLE departments
            ADD COLUMN IF NOT EXISTS app_code VARCHAR(50) NULL;
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_departments_app_code
            ON departments(app_code);
        `);

        await q.query(`
            ALTER TABLE job_titles
            ADD COLUMN IF NOT EXISTS app_code VARCHAR(50) NULL;
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_job_titles_app_code
            ON job_titles(app_code);
        `);

        await q.query(`
            ALTER TABLE public_holidays
            ADD COLUMN IF NOT EXISTS app_code VARCHAR(50) NULL;
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_public_holidays_app_code
            ON public_holidays(app_code);
        `);

        await q.query(`
            ALTER TABLE attendance_policies
            ADD COLUMN IF NOT EXISTS app_code VARCHAR(50) NULL;
        `);
        await q.query(`
            CREATE INDEX IF NOT EXISTS idx_attendance_policies_app_code
            ON attendance_policies(app_code);
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`DROP INDEX IF EXISTS idx_attendance_policies_app_code;`);
        await q.query(`
            ALTER TABLE attendance_policies
            DROP COLUMN IF EXISTS app_code;
        `);

        await q.query(`DROP INDEX IF EXISTS idx_public_holidays_app_code;`);
        await q.query(`
            ALTER TABLE public_holidays
            DROP COLUMN IF EXISTS app_code;
        `);

        await q.query(`DROP INDEX IF EXISTS idx_job_titles_app_code;`);
        await q.query(`
            ALTER TABLE job_titles
            DROP COLUMN IF EXISTS app_code;
        `);

        await q.query(`DROP INDEX IF EXISTS idx_departments_app_code;`);
        await q.query(`
            ALTER TABLE departments
            DROP COLUMN IF EXISTS app_code;
        `);

        await q.query(`DROP INDEX IF EXISTS idx_employees_app_code;`);
        await q.query(`
            ALTER TABLE employees
            DROP COLUMN IF EXISTS app_code;
        `);
    }
}
