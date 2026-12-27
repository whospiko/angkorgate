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
        // 1. Create API Key as Admin (Pure IAM users scope)
        const createRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'User Directory Integration',
                environment: 'live',
                expirationDays: 30,
                allowedResources: ['users'],
                allowedMethods: {
                    users: ['GET'],
                },
                permissions: ['user:read'],
                fieldProjections: {
                    users: ['id', 'email', 'isActive', 'roles'],
                },
            })
            .expect(201);

        const apiKeyData = createRes.body;
        expect(apiKeyData.name).toBe('User Directory Integration');
        expect(apiKeyData.keyPrefix).toMatch(/^ag_live_/);
        expect(apiKeyData.secretKey).toMatch(/^ag_live_[a-f0-9]{64}$/);
        expect(apiKeyData.status).toBe('ACTIVE');

        const secretKey = apiKeyData.secretKey;

        // 2. Create a user using Admin JWT
        const userRes = await request(app.getHttpServer())
            .post('/users')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                email: 'alice.walker@example.com',
                phone: '+85512345678',
                password: 'StrongPassword123!',
                isActive: true,
            })
            .expect(201);

        const userId = userRes.body.id;

        // 3. Handshake via x-api-key: GET /users (allowed method & filtered fields)
        const getRes = await request(app.getHttpServer())
            .get('/users')
            .set('x-api-key', secretKey)
            .expect(200);

        expect(Array.isArray(getRes.body.data)).toBe(true);
        const item = getRes.body.data.find((u: any) => u.id === userId);
        expect(item).toBeDefined();
        expect(item.email).toBe('alice.walker@example.com');
        expect(item.phone).toBeUndefined();
        expect(item.passwordHash).toBeUndefined();

        // 4. Handshake via Authorization: Bearer <secretKey>
        const bearerRes = await request(app.getHttpServer())
            .get(`/users/${userId}`)
            .set('Authorization', `Bearer ${secretKey}`)
            .expect(200);

        expect(bearerRes.body.email).toBe('alice.walker@example.com');
        expect(bearerRes.body.phone).toBeUndefined();
        expect(bearerRes.body.passwordHash).toBeUndefined();

        // 5. Verify Granular HTTP Method Restriction: POST /users with GET-only key
        const postRes = await request(app.getHttpServer())
            .post('/users')
            .set('x-api-key', secretKey)
            .send({
                email: 'malicious@example.com',
                password: 'StrongPassword123!',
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
            .get('/users')
            .set('x-api-key', secretKey)
            .expect(401);
    });

    it('rejects invalid or non-existent API keys', async () => {
        await request(app.getHttpServer())
            .get('/users')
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
                allowedResources: ['users'],
                allowedMethods: { users: ['GET', 'POST'] },
                permissions: ['user:read', 'user:write'],
                fieldProjections: {},
            })
            .expect(201);

        const secretKey = keyRes.body.secretKey;

        // Create user via API Key
        const createUserRes = await request(app.getHttpServer())
            .post('/users')
            .set('x-api-key', secretKey)
            .send({
                email: 'bob.dylan@example.com',
                phone: '+85599999999',
                password: 'StrongPassword123!',
            })
            .expect(201);

        expect(createUserRes.body.email).toBe('bob.dylan@example.com');
        expect(createUserRes.body.phone).toBe('+85599999999');
    });

    it('exposes /users Open API via x-api-key with method policies, permissions, and field projection', async () => {
        const resourcesRes = await request(app.getHttpServer())
            .get('/admin/api-keys/resources')
            .set('Authorization', `Bearer ${adminToken}`)
            .expect(200);

        const resourceNames = (resourcesRes.body || []).map((r: any) => r.resource);
        expect(resourceNames).not.toContain('employees');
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

        // 4. Cross-resource access to /rbac/roles is rejected with 403
        await request(app.getHttpServer())
            .get('/rbac/roles')
            .set('x-api-key', secretKey)
            .expect(403);
    });

    it('restricts an API key to specific allowedEndpoints (e.g. GET /users only, blocking GET /users/:id)', async () => {
        const userRes = await request(app.getHttpServer())
            .post('/users')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                email: 'scoped.user@example.com',
                password: 'StrongPassword123!',
            })
            .expect(201);

        const scopedKeyRes = await request(app.getHttpServer())
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Users List Only Key',
                environment: 'live',
                allowedResources: ['users'],
                allowedMethods: { users: ['GET'] },
                allowedEndpoints: {
                    users: ['GET /users'],
                },
                permissions: ['user:read'],
            })
            .expect(201);

        const scopedSecret = scopedKeyRes.body.secretKey;
        expect(scopedKeyRes.body.allowedEndpoints).toEqual({
            users: ['GET /users'],
        });

        await request(app.getHttpServer())
            .get('/users')
            .set('x-api-key', scopedSecret)
            .expect(200);

        // Unselected endpoint in the same users module must be rejected
        await request(app.getHttpServer())
            .get(`/users/${userRes.body.id}`)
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
