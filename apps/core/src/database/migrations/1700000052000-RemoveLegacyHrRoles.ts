import { MigrationInterface, QueryRunner } from 'typeorm';

export const REMOVED_LEGACY_ROLES = [
    'MANAGER',
    'HR',
    'ACCOUNTING',
    'RECEPTIONIST',
] as const;

const REMOVED_LEGACY_ROLES_SQL = REMOVED_LEGACY_ROLES.map((r) => `'${r}'`).join(', ');
const REMOVED_LEGACY_ROLE_SET = new Set<string>(REMOVED_LEGACY_ROLES);

export class RemoveLegacyHrRoles1700000052000 implements MigrationInterface {
    name = 'RemoveLegacyHrRoles1700000052000';

    public async up(q: QueryRunner): Promise<void> {
        await q.query(
            `DELETE FROM role_permissions
             WHERE role_id IN (
                 SELECT id FROM roles
                 WHERE code IN (${REMOVED_LEGACY_ROLES_SQL})
                   AND app_code IS NULL
                   AND is_system = TRUE
             );`,
        );

        await q.query(
            `DELETE FROM user_roles
             WHERE role_id IN (
                 SELECT id FROM roles
                 WHERE code IN (${REMOVED_LEGACY_ROLES_SQL})
                   AND app_code IS NULL
                   AND is_system = TRUE
             );`,
        );

        await q.query(
            `DELETE FROM roles
             WHERE code IN (${REMOVED_LEGACY_ROLES_SQL})
               AND app_code IS NULL
               AND is_system = TRUE;`,
        );

        // Clean legacy roles from system_configs.allowed_dashboard_roles and sidebar_group_roles
        const rows = (await q.query(
            `SELECT id, allowed_dashboard_roles, sidebar_group_roles FROM system_configs;`,
        )) as Array<{
            id: string;
            allowed_dashboard_roles?: string | null;
            sidebar_group_roles?: string | Record<string, string[]> | null;
        }>;

        for (const row of rows) {
            if (typeof row.allowed_dashboard_roles === 'string') {
                const filtered = row.allowed_dashboard_roles
                    .split(',')
                    .map((r) => r.trim())
                    .filter((r) => r && !REMOVED_LEGACY_ROLE_SET.has(r.toUpperCase()));
                const nextDashboardRoles = filtered.join(',');
                if (nextDashboardRoles !== row.allowed_dashboard_roles) {
                    await q.query(
                        `UPDATE system_configs SET allowed_dashboard_roles = $1 WHERE id = $2;`,
                        [nextDashboardRoles, row.id],
                    );
                }
            }

            if (row.sidebar_group_roles) {
                try {
                    const parsed =
                        typeof row.sidebar_group_roles === 'string'
                            ? (JSON.parse(row.sidebar_group_roles) as Record<string, string[]>)
                            : row.sidebar_group_roles;
                    if (parsed && typeof parsed === 'object') {
                        const nextGroups: Record<string, string[]> = {};
                        let changed = false;
                        for (const [groupKey, roles] of Object.entries(parsed)) {
                            if (groupKey === 'hr') {
                                changed = true;
                                continue;
                            }
                            if (Array.isArray(roles)) {
                                const cleaned = roles.filter(
                                    (r) =>
                                        typeof r === 'string' &&
                                        !REMOVED_LEGACY_ROLE_SET.has(r.trim().toUpperCase()),
                                );
                                if (cleaned.length !== roles.length) changed = true;
                                if (cleaned.length > 0) nextGroups[groupKey] = cleaned;
                            }
                        }
                        if (changed) {
                            await q.query(
                                `UPDATE system_configs SET sidebar_group_roles = $1 WHERE id = $2;`,
                                [JSON.stringify(nextGroups), row.id],
                            );
                        }
                    }
                } catch {
                    // Ignore malformed legacy JSON
                }
            }
        }
    }

    public async down(): Promise<void> {
        // Legacy HR/ERP system roles were intentionally removed for pure IAM scope.
    }
}
