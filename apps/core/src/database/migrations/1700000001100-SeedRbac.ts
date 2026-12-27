import { MigrationInterface, QueryRunner } from 'typeorm';

export const SEED_ROLES: Array<{ code: string; name: string; description: string; isSystem: boolean }> = [
    {
        code: 'SUPER_ADMIN',
        name: 'Super Administrator',
        description: 'Unrestricted platform, security, RBAC, and system configuration access',
        isSystem: true,
    },
    {
        code: 'ADMIN',
        name: 'Administrator',
        description: 'Full operational access across users, apps, OAuth, RBAC, and audit',
        isSystem: true,
    },
    {
        code: 'DEVELOPER',
        name: 'Developer',
        description: 'Client applications, OAuth/OIDC, API key management, and IAM integration access',
        isSystem: true,
    },
    {
        code: 'MANAGER',
        name: 'Manager',
        description: 'Team oversight, user read, and audit visibility',
        isSystem: true,
    },
    {
        code: 'HR',
        name: 'Human Resources',
        description: 'User directory access and AngkorHR SSO identity role (HR module moved to AngkorHR)',
        isSystem: true,
    },
    {
        code: 'ACCOUNTING',
        name: 'Accounting',
        description: 'Audit log read access and AngkorHR SSO identity role',
        isSystem: true,
    },
    {
        code: 'RECEPTIONIST',
        name: 'Receptionist',
        description: 'Basic account and AngkorHR SSO identity role',
        isSystem: true,
    },
    {
        code: 'GUEST',
        name: 'Guest',
        description: 'Self-service account portal access only',
        isSystem: true,
    },
];

export const SEED_PERMISSIONS: Array<{ code: string; resource: string; action: string }> = [
    { code: 'user:read', resource: 'user', action: 'read' },
    { code: 'user:write', resource: 'user', action: 'write' },
    { code: 'user:delete', resource: 'user', action: 'delete' },
    { code: 'role:read', resource: 'role', action: 'read' },
    { code: 'role:write', resource: 'role', action: 'write' },
    { code: 'permission:read', resource: 'permission', action: 'read' },
    { code: 'permission:write', resource: 'permission', action: 'write' },
    { code: 'audit:read', resource: 'audit', action: 'read' },
    { code: 'app:read', resource: 'app', action: 'read' },
    { code: 'app:write', resource: 'app', action: 'write' },
    { code: 'oauth:read', resource: 'oauth', action: 'read' },
    { code: 'oauth:write', resource: 'oauth', action: 'write' },
    { code: 'apikey:read', resource: 'apikey', action: 'read' },
    { code: 'apikey:write', resource: 'apikey', action: 'write' },
    { code: 'apikey:delete', resource: 'apikey', action: 'delete' },
];

// Default permissions assigned per system role
export const SEED_ROLE_PERMISSIONS: Record<string, string[]> = {
    SUPER_ADMIN: SEED_PERMISSIONS.map((p) => p.code),
    ADMIN: SEED_PERMISSIONS.map((p) => p.code),
    DEVELOPER: [
        'app:read',
        'app:write',
        'oauth:read',
        'oauth:write',
        'apikey:read',
        'apikey:write',
        'apikey:delete',
        'user:read',
        'user:write',
        'role:read',
        'role:write',
        'permission:read',
        'permission:write',
        'audit:read',
    ],
    MANAGER: [
        'user:read',
        'role:read',
        'permission:read',
        'audit:read',
    ],
    HR: [
        'user:read',
        'user:write',
    ],
    ACCOUNTING: [
        'audit:read',
    ],
    RECEPTIONIST: [],
    GUEST: [], // self-service /account portal only
};

export class SeedRbac1700000001100 implements MigrationInterface {
    public async up(q: QueryRunner): Promise<void> {
        // Roles
        for (const r of SEED_ROLES) {
            await q.query(
                `INSERT INTO roles (code, name, description, is_system)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (code) DO UPDATE
           SET name = EXCLUDED.name,
               description = EXCLUDED.description`,
                [r.code, r.name, r.description],
            );
        }

        // Permissions
        for (const p of SEED_PERMISSIONS) {
            await q.query(
                `INSERT INTO permissions (code, resource, action, description)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (code) DO NOTHING`,
                [p.code, p.resource, p.action, `${p.action} ${p.resource}`],
            );
        }

        // Role → Permission mappings
        for (const [roleCode, permCodes] of Object.entries(SEED_ROLE_PERMISSIONS)) {
            for (const permCode of permCodes) {
                await q.query(
                    `INSERT INTO role_permissions (role_id, permission_id)
           SELECT r.id, p.id
           FROM roles r, permissions p
           WHERE r.code = $1 AND p.code = $2
           ON CONFLICT DO NOTHING`,
                    [roleCode, permCode],
                );
            }
        }
    }

    public async down(q: QueryRunner): Promise<void> {
        // Deleting roles cascades role_permissions
        await q.query(
            `DELETE FROM roles WHERE code = ANY($1)`,
            [SEED_ROLES.map((r) => r.code)],
        );
        await q.query(
            `DELETE FROM permissions WHERE code = ANY($1)`,
            [SEED_PERMISSIONS.map((p) => p.code)],
        );
    }
}
