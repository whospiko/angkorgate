import { MigrationInterface, QueryRunner } from 'typeorm';

export class SyncMissingPostgresSchema1700000034000 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        // 1. user_invitation_tokens
        await q.query(`
            CREATE TABLE IF NOT EXISTS user_invitation_tokens (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                email CITEXT NOT NULL,
                token_hash TEXT NOT NULL UNIQUE,
                expires_at TIMESTAMPTZ NOT NULL,
                used_at TIMESTAMPTZ,
                invited_by_id UUID,
                ip_address INET,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
        `);
        await q.query(
            `CREATE INDEX IF NOT EXISTS idx_uit_user_active ON user_invitation_tokens(user_id, used_at);`,
        );

        // 2. employee_documents
        await q.query(`
            CREATE TABLE IF NOT EXISTS employee_documents (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                employee_id UUID NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
                title VARCHAR(150) NOT NULL,
                doc_type VARCHAR(30) NOT NULL DEFAULT 'other',
                file_name VARCHAR(255) NOT NULL,
                mime_type VARCHAR(100) NOT NULL,
                file_size INT NOT NULL,
                storage_path TEXT NOT NULL,
                expiry_date DATE,
                notes TEXT,
                uploaded_by UUID,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
        `);
        await q.query(
            `CREATE INDEX IF NOT EXISTS idx_employee_documents_employee ON employee_documents(employee_id);`,
        );
        await q.query(
            `CREATE INDEX IF NOT EXISTS idx_employee_documents_expiry ON employee_documents(expiry_date);`,
        );

        // 3. public_holidays
        await q.query(`
            CREATE TABLE IF NOT EXISTS public_holidays (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                date DATE NOT NULL,
                name VARCHAR(150) NOT NULL,
                description TEXT,
                is_recurring BOOLEAN NOT NULL DEFAULT FALSE,
                created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
                updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
            );
        `);
        await q.query(
            `CREATE INDEX IF NOT EXISTS idx_public_holidays_date ON public_holidays(date);`,
        );

        // 4. Missing columns on employees
        await q.query(`
            ALTER TABLE employees
            ADD COLUMN IF NOT EXISTS termination_date DATE,
            ADD COLUMN IF NOT EXISTS annual_leave_quota INT NOT NULL DEFAULT 18,
            ADD COLUMN IF NOT EXISTS sick_leave_quota INT NOT NULL DEFAULT 10,
            ADD COLUMN IF NOT EXISTS used_annual_days INT NOT NULL DEFAULT 0,
            ADD COLUMN IF NOT EXISTS used_sick_days INT NOT NULL DEFAULT 0;
        `);

        // 5. Missing columns on system_configs
        await q.query(`
            ALTER TABLE system_configs
            ADD COLUMN IF NOT EXISTS enable_erp_hr_modules BOOLEAN NOT NULL DEFAULT TRUE,
            ADD COLUMN IF NOT EXISTS sidebar_group_roles TEXT;
        `);

        // 6. Align attendance_policies column types with entity metadata (UUID & TIMESTAMPTZ)
        await q.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_policies'
                      AND column_name = 'id'
                      AND data_type <> 'uuid'
                ) THEN
                    ALTER TABLE attendance_policies
                    ALTER COLUMN id TYPE UUID USING id::uuid,
                    ALTER COLUMN id SET DEFAULT gen_random_uuid();
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_policies'
                      AND column_name = 'department_id'
                      AND data_type <> 'uuid'
                ) THEN
                    ALTER TABLE attendance_policies
                    ALTER COLUMN department_id TYPE UUID USING NULLIF(department_id, '')::uuid;
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_policies'
                      AND column_name = 'created_at'
                      AND data_type <> 'timestamp with time zone'
                ) THEN
                    ALTER TABLE attendance_policies
                    ALTER COLUMN created_at TYPE TIMESTAMPTZ USING created_at AT TIME ZONE 'UTC';
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_policies'
                      AND column_name = 'updated_at'
                      AND data_type <> 'timestamp with time zone'
                ) THEN
                    ALTER TABLE attendance_policies
                    ALTER COLUMN updated_at TYPE TIMESTAMPTZ USING updated_at AT TIME ZONE 'UTC';
                END IF;
            END $$;
        `);

        // 7. Align attendance_logs column types with entity metadata (UUID & TIMESTAMPTZ)
        await q.query(`
            DO $$
            BEGIN
                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_logs'
                      AND column_name = 'policy_id'
                      AND data_type <> 'uuid'
                ) THEN
                    ALTER TABLE attendance_logs
                    ALTER COLUMN policy_id TYPE UUID USING NULLIF(policy_id, '')::uuid;
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_logs'
                      AND column_name = 'deleted_at'
                      AND data_type <> 'timestamp with time zone'
                ) THEN
                    ALTER TABLE attendance_logs
                    ALTER COLUMN deleted_at TYPE TIMESTAMPTZ USING deleted_at AT TIME ZONE 'UTC';
                END IF;

                IF EXISTS (
                    SELECT 1 FROM information_schema.columns
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_logs'
                      AND column_name = 'deleted_by_id'
                      AND data_type <> 'uuid'
                ) THEN
                    ALTER TABLE attendance_logs
                    ALTER COLUMN deleted_by_id TYPE UUID USING NULLIF(deleted_by_id, '')::uuid;
                END IF;

                IF NOT EXISTS (
                    SELECT 1 FROM information_schema.table_constraints
                    WHERE table_schema = current_schema()
                      AND table_name = 'attendance_logs'
                      AND constraint_name = 'attendance_logs_deleted_by_id_fkey'
                ) THEN
                    ALTER TABLE attendance_logs
                    ADD CONSTRAINT attendance_logs_deleted_by_id_fkey
                    FOREIGN KEY (deleted_by_id) REFERENCES users(id) ON DELETE SET NULL;
                END IF;
            END $$;
        `);
    }

    public async down(q: QueryRunner): Promise<void> {
        await q.query(`
            ALTER TABLE attendance_logs
            DROP CONSTRAINT IF EXISTS attendance_logs_deleted_by_id_fkey;
        `);
        await q.query(`
            ALTER TABLE system_configs
            DROP COLUMN IF EXISTS sidebar_group_roles,
            DROP COLUMN IF EXISTS enable_erp_hr_modules;
        `);
        await q.query(`
            ALTER TABLE employees
            DROP COLUMN IF EXISTS used_sick_days,
            DROP COLUMN IF EXISTS used_annual_days,
            DROP COLUMN IF EXISTS sick_leave_quota,
            DROP COLUMN IF EXISTS annual_leave_quota,
            DROP COLUMN IF EXISTS termination_date;
        `);
        await q.query(`DROP TABLE IF EXISTS public_holidays;`);
        await q.query(`DROP TABLE IF EXISTS employee_documents;`);
        await q.query(`DROP TABLE IF EXISTS user_invitation_tokens;`);
    }
}
