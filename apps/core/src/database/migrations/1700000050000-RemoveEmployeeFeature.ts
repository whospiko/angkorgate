import { MigrationInterface, QueryRunner } from 'typeorm';

export const REMOVED_HR_TABLES = [
    'attendance_logs',
    'attendance_policies',
    'attribute_schemas',
    'employee_attributes',
    'employee_documents',
    'employee_positions',
    'schedule_overrides',
    'work_schedules',
    'leave_requests',
    'leave_policies',
    'public_holidays',
    'employees',
    'departments',
    'job_titles',
] as const;

export class RemoveEmployeeFeature1700000050000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        await q.query(
            `DELETE FROM app_scopes WHERE scope_id IN (SELECT id FROM scopes WHERE name = 'hr:employee');`,
        );
        await q.query(`DELETE FROM scopes WHERE name = 'hr:employee';`);

        await q.query(
            `DELETE FROM role_permissions WHERE permission_id IN (SELECT id FROM permissions WHERE resource = 'employee');`,
        );
        await q.query(
            `DELETE FROM user_permission_overrides WHERE permission_id IN (SELECT id FROM permissions WHERE resource = 'employee');`,
        );
        await q.query(`DELETE FROM permissions WHERE resource = 'employee';`);

        await q.query(`UPDATE system_configs SET enable_erp_hr_modules = FALSE;`);

        for (const table of REMOVED_HR_TABLES) {
            await q.query(`DROP TABLE IF EXISTS ${table};`);
        }
    }

    public async down(): Promise<void> {
        // HR/Employee module was intentionally extracted to standalone AngkorHR.
    }
}
