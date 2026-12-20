import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
    createTestApp,
    seedAdmin,
    truncateAll,
    loginAs,
} from './e2e-utils';

describe('API Keys & Developer Portal (e2e)', () => {
    let app: INestApplication;
    let dataSource: DataSource;
    let close: () => Promise<void>;
    let adminToken: string;

    beforeAll(async () => {
        ({ app, dataSource, close } = await createTestApp());
    });

    beforeEach(async () => {
        await truncateAll(dataSource);
        const admin = await seedAdmin(dataSource);
        ({ accessToken: adminToken } = await loginAs(app, admin.email, admin.password));
    });

    afterAll(async () => {
        await close();
    });

    it('creates an API key with granular method restriction and field projection', async () => {
        // 1. Create API Key as Admin
        const createRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'HR Directory Integration',
                environment: 'live',
                expirationDays: 30,
                allowedResources: ['employees'],
                allowedMethods: {
                    employees: ['GET'],
                },
                permissions: ['employee:read'],
                fieldProjections: {
                    employees: ['employeeCode', 'fullName', 'employmentStatus'],
                },
            })
            .expect(201);

        const apiKeyData = createRes.body;
        expect(apiKeyData.name).toBe('HR Directory Integration');
        expect(apiKeyData.keyPrefix).toMatch(/^ag_live_/);
        expect(apiKeyData.secretKey).toMatch(/^ag_live_[a-f0-9]{64}$/);
        expect(apiKeyData.status).toBe('ACTIVE');

        const secretKey = apiKeyData.secretKey;

        // 2. Create an employee using Admin JWT
        const employeeRes = await request(app.getHttpServer())
            .post('/employees')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                employeeCode: 'EMP-9001',
                fullName: 'Alice Walker',
                gender: 'FEMALE',
                dateOfBirth: '1992-05-15',
                phone: '+85512345678',
                nationalId: 'CAM-987654321',
            })
            .expect(201);

        const employeeId = employeeRes.body.id;

        // 3. Handshake via x-api-key: GET /employees (allowed method & filtered fields)
        const getRes = await request(app.getHttpServer())
            .get('/employees')
            .set('x-api-key', secretKey)
            .expect(200);

        expect(Array.isArray(getRes.body.data)).toBe(true);
        expect(getRes.body.data.length).toBeGreaterThan(0);

        const item = getRes.body.data[0];
        expect(item.fullName).toBe('Alice Walker');
        expect(item.employeeCode).toBe('EMP-9001');

        // Verify dynamic field projection stripped sensitive PII
        expect(item.dateOfBirth).toBeUndefined();
        expect(item.nationalId).toBeUndefined();
        expect(item.phone).toBeUndefined();

        // 4. Handshake via Authorization: Bearer <secretKey>
        const bearerRes = await request(app.getHttpServer())
            .get(`/employees/${employeeId}`)
            .set('Authorization', `Bearer ${secretKey}`)
            .expect(200);

        expect(bearerRes.body.fullName).toBe('Alice Walker');
        expect(bearerRes.body.nationalId).toBeUndefined();
        expect(bearerRes.body.dateOfBirth).toBeUndefined();

        // 5. Verify Granular HTTP Method Restriction: POST /employees with GET-only key
        const postRes = await request(app.getHttpServer())
            .post('/employees')
            .set('x-api-key', secretKey)
            .send({
                employeeCode: 'EMP-9002',
                fullName: 'Malicious Create Attempt',
            })
            .expect(403);

        expect(postRes.body.message).toContain('HTTP method POST is not permitted for this API Key');

        // 6. Revoke API Key
        await request(app.getHttpServer())
            .post(`/admin/api-keys/${apiKeyData.id}/revoke`)
            .set('Authorization', `Bearer ${adminToken}`)
            .expect(200);

        // 7. Verify Revoked Key fails handshake
        await request(app.getHttpServer())
            .get('/employees')
            .set('x-api-key', secretKey)
            .expect(401);
    });

    it('rejects invalid or non-existent API keys', async () => {
        await request(app.getHttpServer())
            .get('/employees')
            .set('x-api-key', 'ag_live_invalidkey1234567890abcdef1234567890abcdef')
            .expect(401);
    });

    it('allows full fields if no field projection was configured', async () => {
        // Create key without field projections
        const keyRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Full Sync Service',
                allowedResources: ['employees'],
                allowedMethods: { employees: ['GET', 'POST'] },
                permissions: ['employee:read', 'employee:write'],
                fieldProjections: {},
            })
            .expect(201);

        const secretKey = keyRes.body.secretKey;

        // Create employee via API Key
        const createEmployeeRes = await request(app.getHttpServer())
            .post('/employees')
            .set('x-api-key', secretKey)
            .send({
                employeeCode: 'EMP-9003',
                fullName: 'Bob Dylan',
                dateOfBirth: '1980-03-20',
                phone: '+85599999999',
            })
            .expect(201);

        expect(createEmployeeRes.body.fullName).toBe('Bob Dylan');
        expect(createEmployeeRes.body.phone).toBe('+85599999999');
        expect(createEmployeeRes.body.dateOfBirth).toBe('1980-03-20');
    });

    it('exposes /users Open API via x-api-key with method policies, permissions, and field projection', async () => {
        const resourcesRes = await request(app.getHttpServer())
            .get('/admin/api-keys/resources')
            .set('Authorization', `Bearer ${adminToken}`)
            .expect(200);

        const resourceNames = (resourcesRes.body || []).map((r: any) => r.resource);
        expect(resourceNames).toContain('employees');
        expect(resourceNames).toContain('users');
        expect(resourceNames).toContain('roles');
        expect(resourceNames).toContain('permissions');

        const keyRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'User Directory Sync',
                environment: 'live',
                allowedResources: ['users'],
                allowedMethods: {
                    users: ['GET', 'POST', 'PATCH'],
                },
                permissions: ['user:read', 'user:write'],
                fieldProjections: {
                    users: ['id', 'email', 'roles', 'isActive'],
                },
            })
            .expect(201);

        const secretKey = keyRes.body.secretKey;

        // 1. Create a user via x-api-key
        const createdRes = await request(app.getHttpServer())
            .post('/users')
            .set('x-api-key', secretKey)
            .send({
                email: 'svc-user@example.com',
                phone: '+85511223344',
                password: 'StrongPassword123!',
            })
            .expect(201);

        expect(createdRes.body.email).toBe('svc-user@example.com');
        expect(createdRes.body.phone).toBeUndefined(); // stripped by field projection

        const createdId = createdRes.body.id;

        // 2. List users with sparse ?fields param intersected with API key policy
        const listRes = await request(app.getHttpServer())
            .get('/users?fields=id,email,phone')
            .set('x-api-key', secretKey)
            .expect(200);

        expect(Array.isArray(listRes.body.data)).toBe(true);
        const found = listRes.body.data.find((u: any) => u.id === createdId);
        expect(found).toBeDefined();
        expect(found.email).toBe('svc-user@example.com');
        expect(found.phone).toBeUndefined(); // blocked even when requested in ?fields
        expect(found.roles).toBeUndefined(); // excluded because ?fields=id,email,phone

        // 3. Method not in allowedMethods (DELETE) is rejected with 403
        await request(app.getHttpServer())
            .delete(`/users/${createdId}`)
            .set('x-api-key', secretKey)
            .expect(403);

        // 4. Cross-resource access to /employees is rejected with 403
        await request(app.getHttpServer())
            .get('/employees')
            .set('x-api-key', secretKey)
            .expect(403);

        // 5. Cross-resource access to HR sub-routes (/departments, /leave-requests) is also rejected with 403
        await request(app.getHttpServer())
            .get('/departments')
            .set('x-api-key', secretKey)
            .expect(403);
        await request(app.getHttpServer())
            .get('/leave-requests')
            .set('x-api-key', secretKey)
            .expect(403);
    });

    it('exposes full /employees Open API (by-code, ?fields= intersection, and HR sub-route policies) via x-api-key', async () => {
        const resourcesRes = await request(app.getHttpServer())
            .get('/admin/api-keys/resources')
            .set('Authorization', `Bearer ${adminToken}`)
            .expect(200);

        const empMeta = (resourcesRes.body || []).find((r: any) => r.resource === 'employees');
        expect(empMeta).toBeDefined();
        expect(empMeta.supportedMethods).toContain('PUT');
        const empFieldNames = (empMeta.fields || []).map((f: any) => f.name);
        expect(empFieldNames).toEqual(
            expect.arrayContaining(['userId', 'appCode', 'employmentType', 'managerId']),
        );

        await request(app.getHttpServer())
            .post('/employees')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                employeeCode: 'EMP-OPEN-01',
                fullName: 'Dara OpenAPI',
                employmentType: 'CONTRACTOR',
                phone: '+85512000111',
                nationalId: 'CAM-SECRET-01',
            })
            .expect(201);

        const keyRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Employees Read-Only Open API',
                environment: 'live',
                allowedResources: ['employees'],
                allowedMethods: { employees: ['GET'] },
                permissions: ['employee:read'],
                fieldProjections: {
                    employees: ['id', 'employeeCode', 'fullName', 'employmentStatus', 'employmentType'],
                },
            })
            .expect(201);

        const empSecretKey = keyRes.body.secretKey;

        // 1. Sparse ?fields= intersected with API key policy
        const listRes = await request(app.getHttpServer())
            .get('/employees?employmentType=CONTRACTOR&fields=id,employeeCode,phone')
            .set('x-api-key', empSecretKey)
            .expect(200);

        expect(Array.isArray(listRes.body.data)).toBe(true);
        const found = listRes.body.data.find((e: any) => e.employeeCode === 'EMP-OPEN-01');
        expect(found).toBeDefined();
        expect(found.phone).toBeUndefined(); // blocked by API key projection
        expect(found.fullName).toBeUndefined(); // excluded by ?fields=

        // 2. Lookup by employeeCode with field projection
        const byCodeRes = await request(app.getHttpServer())
            .get('/employees/by-code/emp-open-01')
            .set('x-api-key', empSecretKey)
            .expect(200);

        expect(byCodeRes.body.employeeCode).toBe('EMP-OPEN-01');
        expect(byCodeRes.body.employmentType).toBe('CONTRACTOR');
        expect(byCodeRes.body.nationalId).toBeUndefined();

        // 3. HR sub-routes honor GET allowlist and block disallowed write methods
        await request(app.getHttpServer())
            .get('/departments')
            .set('x-api-key', empSecretKey)
            .expect(200);

        await request(app.getHttpServer())
            .post('/departments')
            .set('x-api-key', empSecretKey)
            .send({ code: 'BLOCKED_DEPT', name: 'Blocked' })
            .expect(403);
    });

    it('restricts an API key to specific allowedEndpoints (e.g. /employees only, blocking /attendance-policies)', async () => {
        await request(app.getHttpServer())
            .post('/employees')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                employeeCode: 'EMP-SCOPED-01',
                fullName: 'Scoped Staff',
            })
            .expect(201);

        const scopedKeyRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Staff Directory Only Key',
                environment: 'live',
                allowedResources: ['employees'],
                allowedMethods: { employees: ['GET'] },
                allowedEndpoints: {
                    employees: ['GET /employees', 'GET /employees/by-code/:code'],
                },
                permissions: ['employee:read'],
            })
            .expect(201);

        const scopedSecret = scopedKeyRes.body.secretKey;
        expect(scopedKeyRes.body.allowedEndpoints).toEqual({
            employees: ['GET /employees', 'GET /employees/by-code/:code'],
        });

        await request(app.getHttpServer())
            .get('/employees')
            .set('x-api-key', scopedSecret)
            .expect(200);

        await request(app.getHttpServer())
            .get('/employees/by-code/EMP-SCOPED-01')
            .set('x-api-key', scopedSecret)
            .expect(200);

        // Unselected endpoints in the same employees module must be rejected
        await request(app.getHttpServer())
            .get('/attendance-policies')
            .set('x-api-key', scopedSecret)
            .expect(403);

        await request(app.getHttpServer())
            .get('/leave-requests')
            .set('x-api-key', scopedSecret)
            .expect(403);

        await request(app.getHttpServer())
            .get('/departments')
            .set('x-api-key', scopedSecret)
            .expect(403);

        await request(app.getHttpServer())
            .get('/employees/org-chart')
            .set('x-api-key', scopedSecret)
            .expect(403);
    });

    it('exposes /rbac/roles and /rbac/permissions Open API with ?fields= projection and endpoint allowlists', async () => {
        const rbacKeyRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'RBAC Directory Reader Key',
                environment: 'live',
                allowedResources: ['roles', 'permissions'],
                allowedMethods: {
                    roles: ['GET'],
                    permissions: ['GET'],
                },
                allowedEndpoints: {
                    roles: ['GET /rbac/roles', 'GET /rbac/roles/:id'],
                    permissions: ['GET /rbac/permissions', 'GET /rbac/export'],
                },
                permissions: ['role:read', 'permission:read'],
                fieldProjections: {
                    roles: ['id', 'code', 'name', 'isSystem'],
                    permissions: ['id', 'code', 'resource', 'action'],
                },
            })
            .expect(201);

        const rbacSecret = rbacKeyRes.body.secretKey;

        // 1. GET /rbac/roles applies configured projection + ?fields= intersection
        const rolesRes = await request(app.getHttpServer())
            .get('/rbac/roles?fields=id,code,createdAt')
            .set('x-api-key', rbacSecret)
            .expect(200);

        expect(Array.isArray(rolesRes.body)).toBe(true);
        expect(rolesRes.body.length).toBeGreaterThan(0);
        expect(rolesRes.body[0].code).toBeDefined();
        expect(rolesRes.body[0].createdAt).toBeUndefined(); // blocked by key policy
        expect(rolesRes.body[0].name).toBeUndefined(); // excluded by ?fields=

        // 2. GET /rbac/permissions applies configured field projection
        const permsRes = await request(app.getHttpServer())
            .get('/rbac/permissions')
            .set('x-api-key', rbacSecret)
            .expect(200);

        expect(Array.isArray(permsRes.body)).toBe(true);
        expect(permsRes.body.length).toBeGreaterThan(0);
        expect(permsRes.body[0].code).toBeDefined();
        expect(permsRes.body[0].resource).toBeDefined();
        expect(permsRes.body[0].description).toBeUndefined();

        // 3. GET /rbac/export passes untouched by entity field projection
        const exportRes = await request(app.getHttpServer())
            .get('/rbac/export')
            .set('x-api-key', rbacSecret)
            .expect(200);

        expect(Array.isArray(exportRes.body.roles)).toBe(true);
        expect(Array.isArray(exportRes.body.permissions)).toBe(true);

        // 4. Unselected endpoint & unpermitted resources are blocked (403)
        await request(app.getHttpServer())
            .post('/rbac/roles/assign')
            .set('x-api-key', rbacSecret)
            .send({ userId: '00000000-0000-0000-0000-000000000000', roleCode: 'ADMIN' })
            .expect(403);

        await request(app.getHttpServer())
            .get('/users')
            .set('x-api-key', rbacSecret)
            .expect(403);
    });
});
