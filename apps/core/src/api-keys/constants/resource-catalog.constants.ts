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
        resource: 'employees',
        title: 'Employees & Organization',
        description:
            'Staff directory, departments, job titles, positions, schedules, attendance, leaves, and documents',
        basePath: '/employees',
        supportedMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
        fields: [
            { name: 'id', label: 'UUID', type: 'uuid', isPii: false, isDefault: true },
            { name: 'userId', label: 'Linked User UUID', type: 'uuid', isPii: false, isDefault: true },
            { name: 'appCode', label: 'App Client Code', type: 'string', isPii: false, isDefault: true },
            { name: 'employeeCode', label: 'Employee Code', type: 'string', isPii: false, isDefault: true },
            { name: 'fullName', label: 'Full Name', type: 'string', isPii: false, isDefault: true },
            { name: 'gender', label: 'Gender', type: 'string', isPii: false, isDefault: true },
            { name: 'employmentStatus', label: 'Employment Status', type: 'string', isPii: false, isDefault: true },
            { name: 'employmentType', label: 'Employment Type', type: 'string', isPii: false, isDefault: true },
            { name: 'managerId', label: 'Manager Employee UUID', type: 'uuid', isPii: false, isDefault: false },
            { name: 'dateOfBirth', label: 'Date of Birth', type: 'date', isPii: true, isDefault: false },
            { name: 'hireDate', label: 'Hire Date', type: 'date', isPii: false, isDefault: false },
            { name: 'terminationDate', label: 'Termination Date', type: 'date', isPii: false, isDefault: false },
            { name: 'phone', label: 'Phone Number', type: 'string', isPii: true, isDefault: false },
            { name: 'nationalId', label: 'National ID / Tax ID', type: 'string', isPii: true, isDefault: false },
            { name: 'address', label: 'Residential Address', type: 'string', isPii: true, isDefault: false },
            { name: 'avatarUrl', label: 'Avatar URL', type: 'url', isPii: false, isDefault: false },
            { name: 'annualLeaveQuota', label: 'Annual Leave Quota', type: 'number', isPii: false, isDefault: false },
            { name: 'sickLeaveQuota', label: 'Sick Leave Quota', type: 'number', isPii: false, isDefault: false },
            { name: 'usedAnnualDays', label: 'Used Annual Days', type: 'number', isPii: false, isDefault: false },
            { name: 'usedSickDays', label: 'Used Sick Days', type: 'number', isPii: false, isDefault: false },
            { name: 'positions', label: 'Assigned Positions', type: 'array', isPii: false, isDefault: false },
            { name: 'schedules', label: 'Work Schedules', type: 'array', isPii: false, isDefault: false },
            { name: 'createdAt', label: 'Created At', type: 'timestamp', isPii: false, isDefault: false },
            { name: 'updatedAt', label: 'Updated At', type: 'timestamp', isPii: false, isDefault: false },
        ],
        endpoints: [
            // Directory
            { method: 'GET', path: '/employees', summary: 'List employees with filters, pagination & ?fields= projection', group: 'Staff Directory' },
            { method: 'GET', path: '/employees/:id', summary: 'Get employee profile by UUID (?fields=)', group: 'Staff Directory' },
            { method: 'GET', path: '/employees/by-code/:code', summary: 'Get employee profile by employee code (?fields=)', group: 'Staff Directory' },
            { method: 'GET', path: '/employees/by-user/:userId', summary: 'Get employee linked to user UUID (?fields=)', group: 'Staff Directory' },
            { method: 'GET', path: '/employees/:id/direct-reports', summary: 'List direct reports for a manager (?fields=)', group: 'Staff Directory' },
            { method: 'GET', path: '/employees/org-chart', summary: 'Get hierarchical reporting org chart', group: 'Staff Directory' },
            { method: 'GET', path: '/employees/export', summary: 'Export filtered employees as CSV', group: 'Staff Directory' },
            { method: 'POST', path: '/employees', summary: 'Create a new employee profile', group: 'Staff Directory' },
            { method: 'POST', path: '/employees/import', summary: 'Bulk import employee profiles', group: 'Staff Directory' },
            { method: 'PATCH', path: '/employees/:id', summary: 'Update employee profile', group: 'Staff Directory' },
            { method: 'PATCH', path: '/employees/:id/user', summary: 'Link or unlink a user account', group: 'Staff Directory' },
            { method: 'PATCH', path: '/employees/:id/status/:status', summary: 'Update status (ACTIVE, ON_LEAVE, RESIGNED, TERMINATED)', group: 'Staff Directory' },
            { method: 'DELETE', path: '/employees/:id', summary: 'Soft delete employee profile', group: 'Staff Directory' },

            // Organization (Departments & Job Titles)
            { method: 'GET', path: '/departments', summary: 'List departments (filterable by ?appCode=)', group: 'Departments & Titles' },
            { method: 'GET', path: '/departments/tree', summary: 'Get hierarchical department tree', group: 'Departments & Titles' },
            { method: 'GET', path: '/departments/:code', summary: 'Get department by code', group: 'Departments & Titles' },
            { method: 'POST', path: '/departments', summary: 'Create department', group: 'Departments & Titles' },
            { method: 'POST', path: '/departments/seed/:template', summary: 'Seed department template (clinic, hotel, pos)', group: 'Departments & Titles' },
            { method: 'PATCH', path: '/departments/:code', summary: 'Update department', group: 'Departments & Titles' },
            { method: 'DELETE', path: '/departments/:code', summary: 'Delete department', group: 'Departments & Titles' },
            { method: 'GET', path: '/job-titles', summary: 'List job titles (filterable by ?category= & ?appCode=)', group: 'Departments & Titles' },
            { method: 'GET', path: '/job-titles/:code', summary: 'Get job title by code', group: 'Departments & Titles' },
            { method: 'POST', path: '/job-titles', summary: 'Create job title', group: 'Departments & Titles' },
            { method: 'PATCH', path: '/job-titles/:code', summary: 'Update job title', group: 'Departments & Titles' },
            { method: 'DELETE', path: '/job-titles/:code', summary: 'Delete job title', group: 'Departments & Titles' },

            // Positions & Attributes
            { method: 'GET', path: '/employees/:employeeId/positions', summary: 'List assigned positions', group: 'Positions & Attributes' },
            { method: 'GET', path: '/employees/:employeeId/positions/:positionId', summary: 'Get single assigned position', group: 'Positions & Attributes' },
            { method: 'POST', path: '/employees/:employeeId/positions', summary: 'Assign position/job title to employee', group: 'Positions & Attributes' },
            { method: 'PATCH', path: '/employees/:employeeId/positions/:positionId', summary: 'Update assigned position', group: 'Positions & Attributes' },
            { method: 'DELETE', path: '/employees/:employeeId/positions/:positionId', summary: 'Remove position assignment', group: 'Positions & Attributes' },
            { method: 'GET', path: '/employees/:employeeId/positions/:positionId/attributes', summary: 'Get dynamic JSON attributes on position', group: 'Positions & Attributes' },
            { method: 'PUT', path: '/employees/:employeeId/positions/:positionId/attributes/:key', summary: 'Set or update dynamic attribute on position', group: 'Positions & Attributes' },
            { method: 'DELETE', path: '/employees/:employeeId/positions/:positionId/attributes/:key', summary: 'Delete dynamic attribute from position', group: 'Positions & Attributes' },
            { method: 'GET', path: '/attribute-schemas', summary: 'List registered attribute schemas', group: 'Positions & Attributes' },
            { method: 'POST', path: '/attribute-schemas', summary: 'Create or update attribute schema rule', group: 'Positions & Attributes' },
            { method: 'POST', path: '/attribute-schemas/seed', summary: 'Seed default HR position attribute schemas', group: 'Positions & Attributes' },
            { method: 'DELETE', path: '/attribute-schemas/:id', summary: 'Delete attribute schema rule', group: 'Positions & Attributes' },

            // Schedules, Roster & Attendance
            { method: 'GET', path: '/employees/:employeeId/schedules', summary: 'List employee shift work schedules', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/employees/:employeeId/schedules/availability', summary: 'Check availability on specific date & time', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/employees/:employeeId/schedules/overrides', summary: 'List date-specific schedule overrides', group: 'Schedules & Attendance' },
            { method: 'POST', path: '/employees/:employeeId/schedules', summary: 'Create shift schedule', group: 'Schedules & Attendance' },
            { method: 'POST', path: '/employees/:employeeId/schedules/overrides', summary: 'Set schedule override', group: 'Schedules & Attendance' },
            { method: 'PATCH', path: '/employees/:employeeId/schedules/:id', summary: 'Update shift schedule', group: 'Schedules & Attendance' },
            { method: 'DELETE', path: '/employees/:employeeId/schedules/:id', summary: 'Delete shift schedule', group: 'Schedules & Attendance' },
            { method: 'DELETE', path: '/employees/:employeeId/schedules/overrides/:overrideId', summary: 'Remove schedule override', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/employees/roster', summary: 'Get weekly/monthly team shift roster', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/employees/attendance', summary: 'List attendance clock-in/out logs', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/employees/attendance/summary', summary: 'Get attendance summary for date range', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/employees/attendance/timesheet', summary: 'Get monthly timesheet & overtime summary', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/employees/attendance/export', summary: 'Export attendance logs as CSV', group: 'Schedules & Attendance' },
            { method: 'POST', path: '/employees/:employeeId/attendance/clock-in', summary: 'Clock in an employee shift', group: 'Schedules & Attendance' },
            { method: 'POST', path: '/employees/:employeeId/attendance/clock-out', summary: 'Clock out an employee shift', group: 'Schedules & Attendance' },
            { method: 'PATCH', path: '/employees/attendance/:logId', summary: 'Correct an attendance log entry', group: 'Schedules & Attendance' },
            { method: 'DELETE', path: '/employees/attendance/:logId', summary: 'Soft delete an attendance log', group: 'Schedules & Attendance' },
            { method: 'POST', path: '/employees/attendance/:logId/restore', summary: 'Restore a soft-deleted attendance log', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/attendance-policies', summary: 'List attendance check-in/out policies', group: 'Schedules & Attendance' },
            { method: 'GET', path: '/attendance-policies/client-ip', summary: 'Detect caller IP for Wi-Fi allowlist setup', group: 'Schedules & Attendance' },
            { method: 'POST', path: '/attendance-policies', summary: 'Create attendance policy', group: 'Schedules & Attendance' },
            { method: 'PATCH', path: '/attendance-policies/:id', summary: 'Update attendance policy', group: 'Schedules & Attendance' },
            { method: 'DELETE', path: '/attendance-policies/:id', summary: 'Delete attendance policy', group: 'Schedules & Attendance' },

            // Leaves, Holidays & Documents
            { method: 'GET', path: '/leave-requests', summary: 'List all leave requests (HR queue)', group: 'Leaves, Holidays & Docs' },
            { method: 'GET', path: '/employees/:employeeId/leave-requests', summary: 'List leave requests for an employee', group: 'Leaves, Holidays & Docs' },
            { method: 'GET', path: '/employees/:employeeId/leave-balance', summary: 'Get annual/sick leave balance summary', group: 'Leaves, Holidays & Docs' },
            { method: 'POST', path: '/employees/:employeeId/leave-requests', summary: 'Submit leave request for employee', group: 'Leaves, Holidays & Docs' },
            { method: 'PATCH', path: '/leave-requests/:id/review', summary: 'Approve or reject pending leave request', group: 'Leaves, Holidays & Docs' },
            { method: 'PATCH', path: '/leave-requests/:id/cancel', summary: 'Cancel leave request', group: 'Leaves, Holidays & Docs' },
            { method: 'GET', path: '/leave-policies', summary: 'List leave quota policies', group: 'Leaves, Holidays & Docs' },
            { method: 'PATCH', path: '/leave-policies/:leaveType', summary: 'Update leave quota policy', group: 'Leaves, Holidays & Docs' },
            { method: 'GET', path: '/employees/holidays', summary: 'List public holidays', group: 'Leaves, Holidays & Docs' },
            { method: 'POST', path: '/employees/holidays', summary: 'Create public holiday', group: 'Leaves, Holidays & Docs' },
            { method: 'DELETE', path: '/employees/holidays/:id', summary: 'Delete public holiday', group: 'Leaves, Holidays & Docs' },
            { method: 'GET', path: '/employees/documents/expiring', summary: 'List employee documents expiring within N days', group: 'Leaves, Holidays & Docs' },
            { method: 'GET', path: '/employees/:id/documents', summary: 'List documents for an employee', group: 'Leaves, Holidays & Docs' },
            { method: 'POST', path: '/employees/:id/documents', summary: 'Upload employee document (multipart/form-data)', group: 'Leaves, Holidays & Docs' },
            { method: 'GET', path: '/employees/:id/documents/:docId/file', summary: 'Download employee document binary', group: 'Leaves, Holidays & Docs' },
            { method: 'DELETE', path: '/employees/:id/documents/:docId', summary: 'Delete employee document', group: 'Leaves, Holidays & Docs' },
        ],
    },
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
