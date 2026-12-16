import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import {
    createTestApp,
    seedAdmin,
    truncateAll,
    loginAs,
} from './e2e-utils';

describe('OIDC Protocol & Provider (e2e)', () => {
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

    describe('OIDC Discovery & JWKS', () => {
        it('GET /oidc/.well-known/openid-configuration returns valid OIDC metadata', async () => {
            const res = await request(app.getHttpServer())
                .get('/oidc/.well-known/openid-configuration')
                .expect(200);

            expect(res.body.issuer).toMatch(/\/oidc$/);
            expect(res.body.authorization_endpoint).toMatch(/\/oidc\/auth$/);
            expect(res.body.token_endpoint).toMatch(/\/oidc\/token$/);
            expect(res.body.jwks_uri).toMatch(/\/oidc\/jwks$/);
            expect(res.body.userinfo_endpoint).toMatch(/\/oidc\/me$/);
            expect(res.body.scopes_supported).toEqual(
                expect.arrayContaining(['openid', 'email', 'profile', 'roles', 'permissions']),
            );
        });

        it('GET /.well-known/openid-configuration redirects to /oidc/.well-known/openid-configuration', async () => {
            const res = await request(app.getHttpServer())
                .get('/.well-known/openid-configuration')
                .expect(302);

            expect(res.header.location).toBe('/oidc/.well-known/openid-configuration');
        });

        it('GET /oidc/jwks returns signing keys', async () => {
            const res = await request(app.getHttpServer())
                .get('/oidc/jwks')
                .expect(200);

            expect(res.body.keys).toBeDefined();
            expect(Array.isArray(res.body.keys)).toBe(true);
            expect(res.body.keys.length).toBeGreaterThan(0);
            expect(res.body.keys[0]).toEqual(
                expect.objectContaining({
                    kty: 'RSA',
                    use: 'sig',
                    alg: 'RS256',
                }),
            );
        });
    });

    describe('Dynamic Client Resolution & Token Endpoint', () => {
        it('resolves registered apps and issues token via client_credentials', async () => {
            // Register client application in apps table
            await request(app.getHttpServer())
                .post('/admin/apps')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    appCode: 'clinic-api',
                    name: 'Clinic Backend API',
                    clientSecret: 'super-secret-api-key',
                    serviceAccountsEnabled: true,
                    allowedRedirectUrls: ['http://localhost:5173/callback'],
                })
                .expect(201);

            // Request token using client_credentials grant
            const credentials = Buffer.from('clinic-api:super-secret-api-key').toString('base64');
            const tokenRes = await request(app.getHttpServer())
                .post('/oidc/token')
                .set('Authorization', `Basic ${credentials}`)
                .type('form')
                .send({
                    grant_type: 'client_credentials',
                })
                .expect(200);

            expect(tokenRes.body.access_token).toBeDefined();
            expect(tokenRes.body.token_type).toBe('Bearer');
            expect(tokenRes.body.expires_in).toBeGreaterThan(0);
        });
    });

    describe('Authorization & Interaction Flow', () => {
        it('redirects to interaction endpoint on authorization request', async () => {
            // Register app
            await request(app.getHttpServer())
                .post('/admin/apps')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    appCode: 'portal-app',
                    name: 'Portal Web App',
                    clientSecret: 'portal-secret-key',
                    allowedRedirectUrls: ['http://localhost:5173/callback'],
                })
                .expect(201);

            // Start authorization flow
            const authRes = await request(app.getHttpServer())
                .get('/oidc/auth')
                .query({
                    client_id: 'portal-app',
                    response_type: 'code',
                    scope: 'openid email profile roles',
                    redirect_uri: 'http://localhost:5173/callback',
                    state: 'test-state-123',
                })
                .expect(303);

            const location = authRes.header.location;
            expect(location).toContain('/oidc/interaction/');
        });
    });

    describe('Per-App User Access Assignment & OIDC/SSO Enforcement', () => {
        const makeCookieJar = () => {
            const jar = new Map<string, string>();
            const update = (res: request.Response) => {
                const raw = res.headers['set-cookie'];
                const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
                for (const c of list) {
                    const pair = c.split(';')[0];
                    if (!pair) continue;
                    const idx = pair.indexOf('=');
                    if (idx > -1) {
                        const k = pair.slice(0, idx).trim();
                        const v = pair.slice(idx + 1).trim();
                        if (v === '') jar.delete(k);
                        else jar.set(k, v);
                    }
                }
            };
            const header = () =>
                Array.from(jar.entries())
                    .map(([k, v]) => `${k}=${v}`)
                    .join('; ');
            return { update, header };
        };

        const toPath = (urlOrPath: string) => {
            try {
                const u = new URL(urlOrPath);
                return u.pathname + u.search;
            } catch {
                return urlOrPath;
            }
        };

        it('manages app-user assignments via Admin APIs and validates inputs + audit logs', async () => {
            await request(app.getHttpServer())
                .post('/admin/apps')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    appCode: 'clinic-portal',
                    name: 'Clinic Portal',
                    requireAppAssignment: true,
                    allowedRedirectUrls: ['http://localhost:5173/callback'],
                })
                .expect(201);

            await request(app.getHttpServer())
                .post('/admin/apps')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    appCode: 'shortcourse-web',
                    name: 'Shortcourse Web',
                    requireAppAssignment: false,
                    allowedRedirectUrls: ['http://localhost:5173/callback'],
                })
                .expect(201);

            // Create User 1 with initial appCodes
            const u1Res = await request(app.getHttpServer())
                .post('/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    email: 'assigned.doc@test.com',
                    password: 'Password123!',
                    isActive: true,
                    isEmailVerified: true,
                    appCodes: ['clinic-portal'],
                })
                .expect(201);
            const user1Id = u1Res.body.id;

            // Create User 2 without appCodes
            const u2Res = await request(app.getHttpServer())
                .post('/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    email: 'unassigned.user@test.com',
                    password: 'Password123!',
                    isActive: true,
                    isEmailVerified: true,
                })
                .expect(201);
            const user2Id = u2Res.body.id;

            // Invalid appCodes on user create rejected
            await request(app.getHttpServer())
                .post('/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    email: 'badapp@test.com',
                    password: 'Password123!',
                    appCodes: ['does-not-exist'],
                })
                .expect(400);

            // GET /admin/apps/:code/users
            const listRes = await request(app.getHttpServer())
                .get('/admin/apps/clinic-portal/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .expect(200);
            expect(listRes.body).toEqual(
                expect.objectContaining({
                    appCode: 'clinic-portal',
                    requireAppAssignment: true,
                }),
            );
            expect(listRes.body.users.map((u: any) => u.id)).toEqual([user1Id]);

            // POST /admin/apps/:code/users/:userId (idempotent)
            const assignRes1 = await request(app.getHttpServer())
                .post(`/admin/apps/clinic-portal/users/${user2Id}`)
                .set('Authorization', `Bearer ${adminToken}`)
                .expect(200);
            expect(assignRes1.body.assigned).toBe(true);

            await request(app.getHttpServer())
                .post(`/admin/apps/clinic-portal/users/${user2Id}`)
                .set('Authorization', `Bearer ${adminToken}`)
                .expect(200);

            // DELETE /admin/apps/:code/users/:userId
            await request(app.getHttpServer())
                .delete(`/admin/apps/clinic-portal/users/${user2Id}`)
                .set('Authorization', `Bearer ${adminToken}`)
                .expect(204);

            // PUT /admin/apps/:code/users
            await request(app.getHttpServer())
                .put('/admin/apps/clinic-portal/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ userIds: [user1Id, user2Id] })
                .expect(200);

            // Reject invalid userIds
            await request(app.getHttpServer())
                .put('/admin/apps/clinic-portal/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ userIds: ['00000000-0000-4000-8000-000000000999'] })
                .expect(400);

            // GET & PUT /users/:id/apps
            const u2AppsRes = await request(app.getHttpServer())
                .get(`/users/${user2Id}/apps`)
                .set('Authorization', `Bearer ${adminToken}`)
                .expect(200);
            expect(u2AppsRes.body.map((a: any) => a.appCode)).toEqual(['clinic-portal']);

            const putUserAppsRes = await request(app.getHttpServer())
                .put(`/users/${user2Id}/apps`)
                .set('Authorization', `Bearer ${adminToken}`)
                .send({ appCodes: ['shortcourse-web'] })
                .expect(200);
            expect(putUserAppsRes.body.map((a: any) => a.appCode)).toEqual(['shortcourse-web']);

            // Reject non-admin user (no app:read / user:write)
            const { accessToken: user2Token } = await loginAs(
                app,
                'unassigned.user@test.com',
                'Password123!',
            );
            await request(app.getHttpServer())
                .get('/admin/apps/clinic-portal/users')
                .set('Authorization', `Bearer ${user2Token}`)
                .expect(403);
            await request(app.getHttpServer())
                .put(`/users/${user2Id}/apps`)
                .set('Authorization', `Bearer ${user2Token}`)
                .send({ appCodes: ['clinic-portal'] })
                .expect(403);

            // Verify audit logs recorded
            const auditRows = await dataSource.query(
                `SELECT action FROM audit_logs WHERE action IN ('app.users.updated', 'app.user.assigned', 'app.user.revoked', 'user.apps.updated')`,
            );
            const actions = auditRows.map((r: any) => r.action);
            expect(actions).toEqual(
                expect.arrayContaining([
                    'app.users.updated',
                    'app.user.assigned',
                    'app.user.revoked',
                    'user.apps.updated',
                ]),
            );
        });

        it('enforces assignment on login, token-login, and blocks silent SSO across apps', async () => {
            // App A: open (requireAppAssignment=false)
            await request(app.getHttpServer())
                .post('/admin/apps')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    appCode: 'shortcourse',
                    name: 'Shortcourse',
                    requireAppAssignment: false,
                    requirePkce: false,
                    clientSecret: 'shortcourse-secret-123456',
                    allowedRedirectUrls: ['http://localhost:5173/callback'],
                })
                .expect(201);

            // App B: restricted (requireAppAssignment=true)
            await request(app.getHttpServer())
                .post('/admin/apps')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    appCode: 'clinic',
                    name: 'Clinic',
                    requireAppAssignment: true,
                    requirePkce: false,
                    clientSecret: 'clinic-secret-123456',
                    allowedRedirectUrls: ['http://localhost:5173/callback'],
                })
                .expect(201);

            // Create User A (assigned to clinic ONLY) & User B (unassigned to clinic)
            const uARes = await request(app.getHttpServer())
                .post('/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    email: 'assigned@test.com',
                    password: 'Password123!',
                    isActive: true,
                    isEmailVerified: true,
                    appCodes: ['clinic'],
                })
                .expect(201);
            const userAId = uARes.body.id;

            await request(app.getHttpServer())
                .post('/users')
                .set('Authorization', `Bearer ${adminToken}`)
                .send({
                    email: 'unassigned@test.com',
                    password: 'Password123!',
                    isActive: true,
                    isEmailVerified: true,
                })
                .expect(201);

            const { accessToken: unassignedCoreToken } = await loginAs(
                app,
                'unassigned@test.com',
                'Password123!',
            );

            // 1. Unassigned user starts OIDC auth for restricted App B ('clinic')
            const jarB = makeCookieJar();
            const authBRes = await request(app.getHttpServer())
                .get('/oidc/auth')
                .query({
                    client_id: 'clinic',
                    response_type: 'code',
                    scope: 'openid email profile',
                    redirect_uri: 'http://localhost:5173/callback',
                    state: 'state-b',
                })
                .expect(303);
            jarB.update(authBRes);
            const uidB = authBRes.header.location.match(/interaction\/([^/?]+)/)![1];

            // 1a. Password login rejected with 403 APP_ACCESS_DENIED
            const deniedLogin = await request(app.getHttpServer())
                .post(`/oidc/interaction/${uidB}/login`)
                .set('Cookie', jarB.header())
                .set('Accept', 'application/json')
                .send({ email: 'unassigned@test.com', password: 'Password123!' })
                .expect(403);
            expect(deniedLogin.body).toEqual({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });

            // 1b. Token-login rejected with 403 APP_ACCESS_DENIED
            const deniedTokenLogin = await request(app.getHttpServer())
                .post(`/oidc/interaction/${uidB}/token-login`)
                .set('Cookie', jarB.header())
                .set('Authorization', `Bearer ${unassignedCoreToken}`)
                .set('Accept', 'application/json')
                .expect(403);
            expect(deniedTokenLogin.body).toEqual({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });

            // 2. Unassigned user logs into open App A ('shortcourse') -> succeeds & establishes OIDC session cookie
            const jarSso = makeCookieJar();
            const authARes = await request(app.getHttpServer())
                .get('/oidc/auth')
                .query({
                    client_id: 'shortcourse',
                    response_type: 'code',
                    scope: 'openid email profile',
                    redirect_uri: 'http://localhost:5173/callback',
                    state: 'state-a',
                })
                .expect(303);
            jarSso.update(authARes);
            const uidA = authARes.header.location.match(/interaction\/([^/?]+)/)![1];

            const loginARes = await request(app.getHttpServer())
                .post(`/oidc/interaction/${uidA}/login`)
                .set('Cookie', jarSso.header())
                .set('Accept', 'application/json')
                .send({ email: 'unassigned@test.com', password: 'Password123!' })
                .expect(200);
            jarSso.update(loginARes);

            let resumeA = await request(app.getHttpServer())
                .get(toPath(loginARes.body.redirectTo))
                .set('Cookie', jarSso.header())
                .expect(303);
            jarSso.update(resumeA);

            if (resumeA.header.location.includes('/oidc/interaction/')) {
                const consentA = await request(app.getHttpServer())
                    .get(toPath(resumeA.header.location))
                    .set('Cookie', jarSso.header())
                    .expect(303);
                jarSso.update(consentA);
                resumeA = await request(app.getHttpServer())
                    .get(toPath(consentA.header.location))
                    .set('Cookie', jarSso.header())
                    .expect(303);
                jarSso.update(resumeA);
            }
            expect(resumeA.header.location).toContain('http://localhost:5173/callback');
            expect(resumeA.header.location).toContain('code=');

            // 3. SILENT SSO BLOCKING: Unassigned user now has OIDC session cookie from App A,
            // and requests /oidc/auth?client_id=clinic -> MUST NOT silently issue a code!
            const ssoBlockedPromptNone = await request(app.getHttpServer())
                .get('/oidc/auth')
                .set('Cookie', jarSso.header())
                .query({
                    client_id: 'clinic',
                    response_type: 'code',
                    scope: 'openid email profile',
                    redirect_uri: 'http://localhost:5173/callback',
                    state: 'state-sso-none',
                    prompt: 'none',
                })
                .expect(303);
            expect(ssoBlockedPromptNone.header.location).toContain('error=access_denied');
            expect(ssoBlockedPromptNone.header.location).not.toContain('code=');

            const ssoBlockedInteractive = await request(app.getHttpServer())
                .get('/oidc/auth')
                .set('Cookie', jarSso.header())
                .query({
                    client_id: 'clinic',
                    response_type: 'code',
                    scope: 'openid email profile',
                    redirect_uri: 'http://localhost:5173/callback',
                    state: 'state-sso-interactive',
                })
                .expect(303);
            expect(ssoBlockedInteractive.header.location).toContain('/oidc/interaction/');
            expect(ssoBlockedInteractive.header.location).not.toContain('code=');

            // 4. Assigned User A completes OIDC login for restricted App B ('clinic')
            const jarA = makeCookieJar();
            const authAssigned = await request(app.getHttpServer())
                .get('/oidc/auth')
                .query({
                    client_id: 'clinic',
                    response_type: 'code',
                    scope: 'openid email profile',
                    redirect_uri: 'http://localhost:5173/callback',
                    state: 'state-assigned',
                })
                .expect(303);
            jarA.update(authAssigned);
            const uidAssigned = authAssigned.header.location.match(/interaction\/([^/?]+)/)![1];

            const loginAssigned = await request(app.getHttpServer())
                .post(`/oidc/interaction/${uidAssigned}/login`)
                .set('Cookie', jarA.header())
                .set('Accept', 'application/json')
                .send({ email: 'assigned@test.com', password: 'Password123!' })
                .expect(200);
            jarA.update(loginAssigned);

            let resumeAssigned = await request(app.getHttpServer())
                .get(toPath(loginAssigned.body.redirectTo))
                .set('Cookie', jarA.header())
                .expect(303);
            jarA.update(resumeAssigned);

            if (resumeAssigned.header.location.includes('/oidc/interaction/')) {
                const consentAssigned = await request(app.getHttpServer())
                    .get(toPath(resumeAssigned.header.location))
                    .set('Cookie', jarA.header())
                    .expect(303);
                jarA.update(consentAssigned);
                resumeAssigned = await request(app.getHttpServer())
                    .get(toPath(consentAssigned.header.location))
                    .set('Cookie', jarA.header())
                    .expect(303);
                jarA.update(resumeAssigned);
            }
            expect(resumeAssigned.header.location).toContain('http://localhost:5173/callback');
            expect(resumeAssigned.header.location).toContain('code=');

            // 5. Revoking User A's access blocks subsequent silent SSO on existing session/grant
            await request(app.getHttpServer())
                .delete(`/admin/apps/clinic/users/${userAId}`)
                .set('Authorization', `Bearer ${adminToken}`)
                .expect(204);

            const postRevokeSso = await request(app.getHttpServer())
                .get('/oidc/auth')
                .set('Cookie', jarA.header())
                .query({
                    client_id: 'clinic',
                    response_type: 'code',
                    scope: 'openid email profile',
                    redirect_uri: 'http://localhost:5173/callback',
                    state: 'state-post-revoke',
                    prompt: 'none',
                })
                .expect(303);
            expect(postRevokeSso.header.location).toContain('error=access_denied');
            expect(postRevokeSso.header.location).not.toContain('code=');
        });
    });
});
