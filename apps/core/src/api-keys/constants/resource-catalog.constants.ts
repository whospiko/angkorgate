export interface ResourceFieldMeta {
    name: string;
    label: string;
    type: string;
    isPii: boolean;
    isDefault: boolean;
}

export type ResourceHttpMethod = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

export interface ResourceEndpointMeta {
    method: ResourceHttpMethod;
    path: string;
    summary: string;
    group: string;
}

export interface ResourceSchemaMeta {
    resource: string;
    title: string;
    description: string;
    basePath: string;
    supportedMethods: ResourceHttpMethod[];
    fields: ResourceFieldMeta[];
    endpoints: ResourceEndpointMeta[];
}

export const EXPOSED_RESOURCE_SCHEMAS: ResourceSchemaMeta[] = [
    {
        resource: 'users',
        title: 'Users & Accounts',
        description: 'User directory, verification flags, roles, app access, and session management',
        basePath: '/users',
        supportedMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
        fields: [
            { name: 'id', label: 'UUID', type: 'uuid', isPii: false, isDefault: true },
            { name: 'email', label: 'Email Address', type: 'string', isPii: true, isDefault: true },
            { name: 'phone', label: 'Phone Number', type: 'string', isPii: true, isDefault: false },
            { name: 'fullName', label: 'Full Name', type: 'string', isPii: false, isDefault: true },
            { name: 'avatarUrl', label: 'Avatar URL', type: 'url', isPii: false, isDefault: false },
            { name: 'roles', label: 'Assigned Roles', type: 'array', isPii: false, isDefault: true },
            { name: 'isActive', label: 'Active Status', type: 'boolean', isPii: false, isDefault: true },
            { name: 'isEmailVerified', label: 'Email Verified', type: 'boolean', isPii: false, isDefault: false },
            { name: 'isPhoneVerified', label: 'Phone Verified', type: 'boolean', isPii: false, isDefault: false },
            { name: 'lastLoginAt', label: 'Last Login At', type: 'timestamp', isPii: false, isDefault: false },
            { name: 'mustChangePassword', label: 'Must Change Password', type: 'boolean', isPii: false, isDefault: false },
            { name: 'failedAttempts', label: 'Failed Attempts', type: 'number', isPii: false, isDefault: false },
            { name: 'lockedUntil', label: 'Locked Until', type: 'timestamp', isPii: false, isDefault: false },
            { name: 'oauthProviders', label: 'OAuth Providers', type: 'array', isPii: false, isDefault: false },
            { name: 'createdAt', label: 'Created At', type: 'timestamp', isPii: false, isDefault: false },
            { name: 'updatedAt', label: 'Updated At', type: 'timestamp', isPii: false, isDefault: false },
        ],
        endpoints: [
            // Directory & Lifecycle
            { method: 'GET', path: '/users', summary: 'List users with filters, pagination & ?fields= projection', group: 'User Directory' },
            { method: 'GET', path: '/users/:id', summary: 'Get user details by UUID (?fields=)', group: 'User Directory' },
            { method: 'POST', path: '/users', summary: 'Create a new user account', group: 'User Directory' },
            { method: 'POST', path: '/users/invite', summary: 'Invite user by email with onboarding link', group: 'User Directory' },
            { method: 'PATCH', path: '/users/:id', summary: 'Update user profile & flags', group: 'User Directory' },
            { method: 'PATCH', path: '/users/:id/unlock', summary: 'Unlock locked user account', group: 'User Directory' },
            { method: 'POST', path: '/users/:id/reset-password', summary: 'Administratively reset user password', group: 'User Directory' },
            { method: 'PATCH', path: '/users/:id/activate', summary: 'Activate user account', group: 'User Directory' },
            { method: 'PATCH', path: '/users/:id/deactivate', summary: 'Deactivate user account', group: 'User Directory' },
            { method: 'DELETE', path: '/users/:id', summary: 'Delete user account', group: 'User Directory' },

            // Roles, App Access & Sessions
            { method: 'GET', path: '/users/:id/roles', summary: 'Get assigned role codes for user', group: 'Roles, Apps & Sessions' },
            { method: 'GET', path: '/users/:id/apps', summary: 'List applications assigned to user', group: 'Roles, Apps & Sessions' },
            { method: 'PUT', path: '/users/:id/apps', summary: 'Replace applications assigned to user', group: 'Roles, Apps & Sessions' },
            { method: 'GET', path: '/users/:id/sessions', summary: 'List active sessions for user', group: 'Roles, Apps & Sessions' },
            { method: 'POST', path: '/users/:id/sessions/revoke-others', summary: 'Revoke all other active sessions', group: 'Roles, Apps & Sessions' },
            { method: 'POST', path: '/users/:id/sessions/revoke-all', summary: 'Revoke all active sessions for user', group: 'Roles, Apps & Sessions' },
            { method: 'DELETE', path: '/users/:id/sessions/:sessionId', summary: 'Revoke a specific user session', group: 'Roles, Apps & Sessions' },
        ],
    },
    {
        resource: 'roles',
        title: 'Roles & Role Assignments',
        description:
            'Role definitions, role-permission mappings, and user role assignments across platform and app scopes',
        basePath: '/rbac/roles',
        supportedMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
        fields: [
            { name: 'id', label: 'UUID', type: 'uuid', isPii: false, isDefault: true },
            { name: 'code', label: 'Role Code', type: 'string', isPii: false, isDefault: true },
            { name: 'name', label: 'Display Name', type: 'string', isPii: false, isDefault: true },
            { name: 'appCode', label: 'App Client Code', type: 'string', isPii: false, isDefault: true },
            { name: 'tenantId', label: 'Workspace Tenant UUID', type: 'uuid', isPii: false, isDefault: false },
            { name: 'description', label: 'Description', type: 'string', isPii: false, isDefault: true },
            { name: 'isSystem', label: 'System Role Flag', type: 'boolean', isPii: false, isDefault: true },
            { name: 'rolePermissions', label: 'Granted Permissions', type: 'array', isPii: false, isDefault: false },
            { name: 'createdAt', label: 'Created At', type: 'timestamp', isPii: false, isDefault: false },
        ],
        endpoints: [
            { method: 'GET', path: '/rbac/roles', summary: 'List roles (optionally filtered by appCode & ?fields=)', group: 'Role Directory' },
            { method: 'GET', path: '/rbac/roles/:id', summary: 'Get role details by UUID (?fields=)', group: 'Role Directory' },
            { method: 'POST', path: '/rbac/roles', summary: 'Create a new role', group: 'Role Directory' },
            { method: 'PATCH', path: '/rbac/roles/:id', summary: 'Update role metadata', group: 'Role Directory' },
            { method: 'DELETE', path: '/rbac/roles/:id', summary: 'Delete custom role', group: 'Role Directory' },

            { method: 'GET', path: '/rbac/roles/:id/permissions', summary: 'List permission codes granted to role', group: 'Role Permissions & Assignments' },
            { method: 'PUT', path: '/rbac/roles/:id/permissions', summary: 'Replace permissions assigned to role', group: 'Role Permissions & Assignments' },
            { method: 'POST', path: '/rbac/roles/assign', summary: 'Assign a role to a user', group: 'Role Permissions & Assignments' },
            { method: 'POST', path: '/rbac/roles/unassign', summary: 'Revoke a role from a user', group: 'Role Permissions & Assignments' },
            { method: 'PUT', path: '/rbac/roles/assign-bulk', summary: 'Replace all roles assigned to a user', group: 'Role Permissions & Assignments' },
        ],
    },
    {
        resource: 'permissions',
        title: 'Permissions & User Overrides',
        description:
            'Granular permission registry, RBAC bundle export/import, and per-user permission overrides',
        basePath: '/rbac/permissions',
        supportedMethods: ['GET', 'POST', 'DELETE'],
        fields: [
            { name: 'id', label: 'UUID', type: 'uuid', isPii: false, isDefault: true },
            { name: 'code', label: 'Permission Code', type: 'string', isPii: false, isDefault: true },
            { name: 'appCode', label: 'App Client Code', type: 'string', isPii: false, isDefault: true },
            { name: 'tenantId', label: 'Workspace Tenant UUID', type: 'uuid', isPii: false, isDefault: false },
            { name: 'resource', label: 'Resource Name', type: 'string', isPii: false, isDefault: true },
            { name: 'action', label: 'Action Verb', type: 'string', isPii: false, isDefault: true },
            { name: 'description', label: 'Description', type: 'string', isPii: false, isDefault: true },
        ],
        endpoints: [
            { method: 'GET', path: '/rbac/permissions', summary: 'List permissions (optionally filtered by appCode & ?fields=)', group: 'Permission Registry' },
            { method: 'GET', path: '/rbac/permissions/:code', summary: 'Get single permission by code (?fields=)', group: 'Permission Registry' },
            { method: 'POST', path: '/rbac/permissions', summary: 'Create a new permission', group: 'Permission Registry' },
            { method: 'POST', path: '/rbac/permissions/bulk', summary: 'Bulk create permissions idempotently', group: 'Permission Registry' },
            { method: 'DELETE', path: '/rbac/permissions/:code', summary: 'Delete a permission by code', group: 'Permission Registry' },

            { method: 'GET', path: '/rbac/export', summary: 'Export RBAC roles & permissions bundle as JSON', group: 'Bundles & User Overrides' },
            { method: 'POST', path: '/rbac/import', summary: 'Import RBAC permissions and roles from JSON bundle', group: 'Bundles & User Overrides' },
            { method: 'GET', path: '/rbac/overrides/:userId', summary: 'List user-specific permission overrides', group: 'Bundles & User Overrides' },
            { method: 'POST', path: '/rbac/overrides', summary: 'Set user permission override (GRANT or REVOKE)', group: 'Bundles & User Overrides' },
            { method: 'DELETE', path: '/rbac/overrides', summary: 'Clear a user permission override', group: 'Bundles & User Overrides' },
        ],
    },
];

function splitPathSegments(path: string): string[] {
    const clean = path.split('?')[0].replace(/\/+$/, '').toLowerCase();
    return clean.split('/').filter(Boolean);
}

/**
 * Resolves the most specific exposed catalog endpoint signature (`METHOD /route/pattern`)
 * matching an incoming `(resource, method, path)`, ranking static segments above `:param` segments.
 */
export function matchExposedResourceEndpoint(
    resource: string,
    method: string,
    path: string,
): string | null {
    const schema = EXPOSED_RESOURCE_SCHEMAS.find((r) => r.resource === resource);
    if (!schema) return null;

    const normalizedMethod = method.toUpperCase();
    const requestSegments = splitPathSegments(path);
    let bestSignature: string | null = null;
    let bestScore = -1;

    for (const ep of schema.endpoints) {
        if (ep.method !== normalizedMethod) continue;
        const patternSegments = splitPathSegments(ep.path);
        if (patternSegments.length !== requestSegments.length) continue;

        let matched = true;
        let literalCount = 0;
        for (let i = 0; i < patternSegments.length; i++) {
            const pSeg = patternSegments[i];
            const rSeg = requestSegments[i];
            if (pSeg.startsWith(':')) {
                if (!rSeg) {
                    matched = false;
                    break;
                }
            } else if (pSeg === rSeg) {
                literalCount++;
            } else {
                matched = false;
                break;
            }
        }

        if (!matched) continue;
        const score = literalCount * 100 + patternSegments.length;
        if (score > bestScore) {
            bestScore = score;
            bestSignature = `${ep.method} ${ep.path}`;
        }
    }

    return bestSignature;
}
