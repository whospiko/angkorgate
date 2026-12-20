import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { DataSource, IsNull } from 'typeorm';
import request from 'supertest';
import { ValidationPipe } from '@nestjs/common';
import { generate } from 'otplib';
import { CacheService } from '../src/cache/cache.service';
import { AuthService } from '../src/auth/services/auth.service';
import { User } from '../src/users/entities/user.entity';
import { Role } from '../src/rbac/entities/role.entity';
import { UserRole } from '../src/rbac/entities/user-role.entity';
import { Department } from '../src/employees/entities/department.entity';
import { JobTitle } from '../src/employees/entities/job-title.entity';
import { OauthProvider } from '../src/oauth/entities/oauth-provider.entity';
import { AppSetting } from '../src/apps/entities/app-setting.entity';
import { EmailChangeToken } from '../src/auth/entities/email-change-token.entity';

// ANSI colors for pretty console output
const c = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    red: '\x1b[31m',
    yellow: '\x1b[33m',
    cyan: '\x1b[36m',
    gray: '\x1b[90m',
};

let hasErrors = false;
let testCount = 0;
let passCount = 0;

function logSection(title: string) {
    console.log(`\n${c.cyan}${c.bright}━━━ ${title} ━━━${c.reset}`);
}

function assert(name: string, condition: boolean, details?: any) {
    testCount++;
    if (condition) {
        passCount++;
        console.log(`  ${c.green}✓${c.reset} ${name}`);
    } else {
        hasErrors = true;
        console.error(`  ${c.red}✗ FAILED: ${name}${c.reset}`);
        if (details) console.error(`    ${c.gray}${JSON.stringify(details, null, 2)}${c.reset}`);
    }
}

async function runSmokeTest() {
    console.log(`\n${c.bright}🚀 Starting Full System Smoke Test...${c.reset}\n`);

    // 1. Boot the app in-memory
    const app = await NestFactory.create(AppModule, { logger: false });
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    const http = app.getHttpServer();
    const dataSource = app.get(DataSource);
    if (dataSource.options.type === 'postgres') {
        await dataSource.runMigrations();
    }

    // Helper to bypass email verification steps in tests
    const verifyUserInDb = async (email: string) => {
        await dataSource.getRepository(User).update({ email }, { isEmailVerified: true });
    };

    try {
        // ══════════════════════════════════════════════════════════════════
        logSection('1. System Health & Database');
        // ══════════════════════════════════════════════════════════════════
        const dbCheck = await dataSource.query('SELECT 1');
        assert('Database connection established', dbCheck.length > 0);

        // ══════════════════════════════════════════════════════════════════
        logSection('2. Bootstrap Admin & RBAC');
        // ══════════════════════════════════════════════════════════════════
        const adminEmail = `smoke-admin-${Date.now()}@test.com`;
        const adminPass = process.env.ADMIN_PASSWORD || 'admin1234';

        // Create admin user directly in DB (to get ADMIN role)
        const bcrypt = require('bcrypt');
        const hash = await bcrypt.hash(adminPass, 4);

        const userRepo = dataSource.getRepository(User);
        const userRoleRepo = dataSource.getRepository(UserRole);
        const roleRepo = dataSource.getRepository(Role);

        const adminUser = await userRepo.save(userRepo.create({
            email: adminEmail,
            passwordHash: hash,
            isActive: true,
            isEmailVerified: true,
        }));

        const adminRole = await roleRepo.findOne({ where: { code: 'ADMIN' } });
        if (adminRole) {
            await userRoleRepo.save(userRoleRepo.create({
                userId: adminUser.id,
                roleId: adminRole.id,
            }));
        }

        const adminLogin = await request(http)
            .post('/auth/login')
            .send({ email: adminEmail, password: adminPass });

        assert('Admin login successful', adminLogin.status === 200);
        const adminToken = adminLogin.body?.data?.accessToken;
        assert('Admin has valid token', !!adminToken);
        assert('Admin has ADMIN role', adminLogin.body?.data?.user?.roles?.includes('ADMIN'));

        // ══════════════════════════════════════════════════════════════════
        logSection('3. Self-Service Registration & Email Verification');
        // ══════════════════════════════════════════════════════════════════
        const custEmail = `smoke-user-${Date.now()}@test.com`;
        const custPass = 'CustPass123!';

        const regRes = await request(http)
            .post('/auth/register')
            .send({ email: custEmail, password: custPass, fullName: 'Smoke User', dateOfBirth: '1995-01-01' });

        assert('Self-service registration accepted', regRes.status === 201);

        // Login should fail before verification
        const earlyLogin = await request(http)
            .post('/auth/login')
            .send({ email: custEmail, password: custPass });
        assert('Login blocked before email verification', earlyLogin.status === 403);

        // Bypass email verification via DB
        await verifyUserInDb(custEmail);

        const custLogin = await request(http)
            .post('/auth/login')
            .send({ email: custEmail, password: custPass });
        assert('User login successful after verification', custLogin.status === 200);
        let custToken = custLogin.body?.data?.accessToken;
        assert('User has valid token', !!custToken);

        // Verify /customers CRM endpoints are completely removed
        const deadCustomersRes = await request(http)
            .get('/customers')
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Removed /customers endpoint returns 404', deadCustomersRes.status === 404);

        // ══════════════════════════════════════════════════════════════════
        logSection('5. Employees Module (Clinic / Hotel / POS)');
        // ══════════════════════════════════════════════════════════════════
        // 1. Seed a department and job title
        const deptRepo = dataSource.getRepository(Department);
        const titleRepo = dataSource.getRepository(JobTitle);

        if (!await deptRepo.findOne({ where: { code: 'TEST_DEPT' } })) {
            await deptRepo.save(deptRepo.create({ code: 'TEST_DEPT', name: 'Test Department' }));
        }
        if (!await titleRepo.findOne({ where: { code: 'TEST_TITLE' } })) {
            await titleRepo.save(titleRepo.create({ code: 'TEST_TITLE', name: 'Test Title' }));
        }

        // 2. Create employee
        const empEmail = `smoke-emp-${Date.now()}@test.com`;
        const empUser = await userRepo.save(userRepo.create({
            email: empEmail,
            passwordHash: 'hash',
            isActive: true,
            isEmailVerified: true,
        }));

        const empRes = await request(http)
            .post('/employees')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ userId: empUser.id, employeeCode: `EMP-${Date.now()}`, fullName: 'Smoke Employee' });
        assert('Create Employee works', empRes.status === 201);
        const empId = empRes.body?.data?.id;

        // 3. Assign position
        const posRes = await request(http)
            .post(`/employees/${empId}/positions`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ jobTitleCode: 'TEST_TITLE', departmentCode: 'TEST_DEPT', isPrimary: true });
        assert('Assign Employee Position works', posRes.status === 201);
        const posId = posRes.body?.data?.id;

        // 4. Assign attributes (generic domain mapping)
        await request(http)
            .put(`/employees/${empId}/positions/${posId}/attributes/license_number`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ value: 'LIC-12345' });
        const empAttrs = await request(http)
            .get(`/employees/${empId}/positions/${posId}/attributes`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Employee attributes (JSONB) saved & retrieved', empAttrs.body?.data?.license_number === 'LIC-12345');

        // 5. Schedules & status validation + POS template seeding
        const schedRes = await request(http)
            .post(`/employees/${empId}/schedules`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ dayOfWeek: 1, startTime: '08:00', endTime: '17:00', isActive: true });
        assert('Create Employee schedule works', schedRes.status === 201);
        const schedId = schedRes.body?.data?.id;

        const schedUpdateRes = await request(http)
            .patch(`/employees/${empId}/schedules/${schedId}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ endTime: '16:00' });
        assert('Update Employee schedule works', schedUpdateRes.status === 200);

        const badEmpStatusRes = await request(http)
            .patch(`/employees/${empId}/status/PROBATION`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Invalid employee status rejected with 400', badEmpStatusRes.status === 400);

        const leaveEmpStatusRes = await request(http)
            .patch(`/employees/${empId}/status/ON_LEAVE`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Valid employee status ON_LEAVE accepted', leaveEmpStatusRes.status === 204);

        const seedPosRes = await request(http)
            .post('/departments/seed/pos')
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Seed POS departments & job titles works', seedPosRes.status === 201);

        const leaveCreateRes = await request(http)
            .post(`/employees/${empId}/leave-requests`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                leaveType: 'ANNUAL',
                startDate: '2026-12-10',
                endDate: '2026-12-12',
                reason: 'Family trip',
                attachmentName: 'ticket.pdf',
                attachmentMimeType: 'application/pdf',
                attachmentDataUrl: 'data:application/pdf;base64,JVBERi0xLjQK',
            });
        assert('Create Leave Request with PDF attachment works', leaveCreateRes.status === 201);
        const leaveId = leaveCreateRes.body?.data?.id || leaveCreateRes.body?.id;

        const leaveReviewRes = await request(http)
            .patch(`/leave-requests/${leaveId}/review`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ decision: 'APPROVED' });
        assert('Approve Leave Request works', leaveReviewRes.status === 200);

        const leaveListRes = await request(http)
            .get('/leave-requests')
            .set('Authorization', `Bearer ${adminToken}`);
        assert('List Leave Requests works', leaveListRes.status === 200);
        const leaveItems = leaveListRes.body?.data?.data || leaveListRes.body?.data || [];
        const approvedLeave = leaveItems.find((l: any) => l.id === leaveId);
        assert('Leave queue returns attachment and reviewer email', Boolean(approvedLeave?.attachmentName === 'ticket.pdf' && approvedLeave?.reviewedBy?.email));

        const unlinkedMeRes = await request(http)
            .get('/employees/me')
            .set('Authorization', `Bearer ${custToken}`);
        assert('Unlinked user /employees/me returns 200', unlinkedMeRes.status === 200);

        const meUserId = (await request(http)
            .get('/auth/me')
            .set('Authorization', `Bearer ${adminToken}`)).body?.data?.id;
        await request(http)
            .patch(`/employees/${empId}/user`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ userId: meUserId });
        const selfLeaveRes = await request(http)
            .get('/employees/me/leave-requests')
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Linked employee /employees/me/leave-requests returns balances', selfLeaveRes.status === 200 && Array.isArray(selfLeaveRes.body?.data?.balances?.items || selfLeaveRes.body?.balances?.items));

        const policiesRes = await request(http)
            .get('/leave-policies')
            .set('Authorization', `Bearer ${adminToken}`);
        assert('GET /leave-policies returns default yearly quotas', policiesRes.status === 200 && (policiesRes.body?.data || policiesRes.body)?.length >= 3);

        const subEmpRes = await request(http)
            .post('/employees')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ fullName: 'Junior Nurse', managerId: empId, employmentType: 'FULL_TIME' });
        const subEmpId = subEmpRes.body?.data?.id || subEmpRes.body?.id;
        const routedLeaveRes = await request(http)
            .post(`/employees/${subEmpId}/leave-requests`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ leaveType: 'ANNUAL', startDate: '2026-12-22', endDate: '2026-12-23', reason: 'Routed test' });
        const routedLeaveId = routedLeaveRes.body?.data?.id || routedLeaveRes.body?.id;
        const approvalsRes = await request(http)
            .get('/employees/me/approvals')
            .set('Authorization', `Bearer ${adminToken}`);
        const approvalsList = approvalsRes.body?.data || approvalsRes.body || [];
        assert('Leave request routes to manager /employees/me/approvals', approvalsList.some((a: any) => a.id === routedLeaveId));

        const policyRes = await request(http)
            .post('/attendance-policies')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Clinic Split Shift (2x)',
                isDefault: true,
                graceMinutes: 10,
                sessions: [
                    { label: 'Morning', checkInTime: '08:00', checkOutTime: '11:00' },
                    { label: 'Afternoon', checkInTime: '13:00', checkOutTime: '17:00' },
                ],
            });
        const createdPolicy = policyRes.body?.data || policyRes.body;
        assert(
            'POST /attendance-policies creates 2-session policy',
            policyRes.status === 201 && createdPolicy?.sessions?.length === 2,
        );

        const clockInRes = await request(http)
            .post('/employees/me/attendance/clock-in')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ notes: 'Morning clinic shift' });
        const clockIn1 = clockInRes.body?.data || clockInRes.body;
        assert('Self-service clock-in works (session 1)', clockInRes.status === 201 && clockIn1?.sessionIndex === 0);

        const clockOutRes = await request(http)
            .post('/employees/me/attendance/clock-out')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ notes: 'Morning shift complete' });
        assert('Self-service clock-out works (session 1)', clockOutRes.status === 201);

        const clockIn2Res = await request(http)
            .post('/employees/me/attendance/clock-in')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ notes: 'Afternoon clinic shift' });
        const clockIn2 = clockIn2Res.body?.data || clockIn2Res.body;
        assert('Self-service 2nd session clock-in works (session 2)', clockIn2Res.status === 201 && clockIn2?.sessionIndex === 1);

        const clockOut2Res = await request(http)
            .post('/employees/me/attendance/clock-out')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ notes: 'Afternoon shift complete' });
        assert('Self-service 2nd session clock-out works', clockOut2Res.status === 201);

        // Anti-spoof: IP allowlist + Geofence check on self-service clock-in
        const antiSpoofPolicyRes = await request(http)
            .post('/attendance-policies')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Strict Clinic On-Site',
                isDefault: true,
                allowSelfServiceWeb: true,
                allowedIps: ['10.99.88.0/24'],
                requireGeofence: true,
                officeLatitude: 11.5564,
                officeLongitude: 104.9282,
                geofenceRadiusMeters: 200,
                sessions: [{ label: 'Full Day', checkInTime: '08:00', checkOutTime: '17:00' }],
            });
        const strictPolicy = antiSpoofPolicyRes.body?.data || antiSpoofPolicyRes.body;
        assert('POST /attendance-policies saves IP allowlist & geofence', antiSpoofPolicyRes.status === 201 && strictPolicy?.requireGeofence === true);

        const blockedCoffeeRes = await request(http)
            .post('/employees/me/attendance/clock-in')
            .set('Authorization', `Bearer ${adminToken}`)
            .set('X-Forwarded-For', '110.74.199.12')
            .send({ notes: 'Coffee shop attempt', latitude: 11.5564, longitude: 104.9282 });
        assert('Coffee-shop IP clock-in blocked with 403', blockedCoffeeRes.status === 403);

        // Clean up strict policy so default behavior remains clean
        await request(http)
            .delete(`/attendance-policies/${strictPolicy.id}`)
            .set('Authorization', `Bearer ${adminToken}`);

        // Soft-delete attendance log, verify admin ?includeDeleted=true, then restore
        const softDelRes = await request(http)
            .delete(`/employees/attendance/${clockIn2.id}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ reason: 'Duplicate test punch' });
        assert('DELETE /employees/attendance/:logId soft-deletes log', softDelRes.status === 200);

        const activeAttRes = await request(http)
            .get('/employees/attendance')
            .set('Authorization', `Bearer ${adminToken}`);
        const activeAttList = activeAttRes.body?.data || activeAttRes.body || [];
        assert('Deleted attendance log is hidden from default list', !activeAttList.some((l: any) => l.id === clockIn2.id));

        const withDelAttRes = await request(http)
            .get('/employees/attendance?includeDeleted=true')
            .set('Authorization', `Bearer ${adminToken}`);
        const withDelList = withDelAttRes.body?.data || withDelAttRes.body || [];
        const deletedRow = withDelList.find((l: any) => l.id === clockIn2.id);
        assert(
            'GET /employees/attendance?includeDeleted=true shows deletedBy & reason',
            Boolean(deletedRow && deletedRow.deletedAt && deletedRow.deletedById && deletedRow.deleteReason === 'Duplicate test punch'),
        );

        const restoreAttRes = await request(http)
            .post(`/employees/attendance/${clockIn2.id}/restore`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('POST /employees/attendance/:logId/restore restores log', restoreAttRes.status === 201);

        const attSummaryRes = await request(http)
            .get('/employees/attendance/summary')
            .set('Authorization', `Bearer ${adminToken}`);
        const attSummary = attSummaryRes.body?.data || attSummaryRes.body;
        assert('GET /employees/attendance/summary returns totals', attSummaryRes.status === 200 && attSummary?.totalLogs >= 1);

        const attExportRes = await request(http)
            .get('/employees/attendance/export')
            .set('Authorization', `Bearer ${adminToken}`);
        const attExport = attExportRes.body?.data || attExportRes.body;
        assert('GET /employees/attendance/export returns CSV', attExportRes.status === 200 && String(attExport?.csv).includes('employeeCode'));

        const rosterRes = await request(http)
            .get('/employees/roster?startDate=2026-12-01&endDate=2026-12-07')
            .set('Authorization', `Bearer ${adminToken}`);
        const rosterBody = rosterRes.body?.data || rosterRes.body;
        assert('GET /employees/roster returns 7-day team calendar', rosterRes.status === 200 && rosterBody?.dates?.length === 7);

        const bulkEmpRes = await request(http)
            .post('/employees/import')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                skipDuplicates: true,
                rows: [
                    { fullName: 'Bulk Nurse One', employmentType: 'FULL_TIME', phone: '+85512999001' },
                ],
            });
        const bulkEmpBody = bulkEmpRes.body?.data || bulkEmpRes.body;
        assert('POST /employees/import creates bulk employees', bulkEmpRes.status === 201 && bulkEmpBody?.createdCount === 1);

        const whCreateRes = await request(http)
            .post('/webhooks')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Clinic HIS Outbox',
                url: 'http://127.0.0.1:9/webhook-sink',
                events: ['employee.onboarded', 'leave.approved'],
            });
        const whId = whCreateRes.body?.data?.id || whCreateRes.body?.id;
        assert('POST /webhooks creates signed webhook endpoint', whCreateRes.status === 201 && Boolean(whId));

        await request(http).post('/employees').set('Authorization', `Bearer ${adminToken}`).send({
            fullName: 'Webhook Staff Member',
            employmentType: 'FULL_TIME',
        });
        await new Promise((r) => setTimeout(r, 100));
        const whDeliveriesRes = await request(http)
            .get(`/webhooks/${whId}/deliveries`)
            .set('Authorization', `Bearer ${adminToken}`);
        const whDeliveries = whDeliveriesRes.body?.data || whDeliveriesRes.body || [];
        assert(
            'Webhook outbox records signed employee.onboarded delivery',
            whDeliveriesRes.status === 200 && whDeliveries.some((d: any) => d.event === 'employee.onboarded' && String(d.signature).startsWith('sha256=')),
        );

        // ══════════════════════════════════════════════════════════════════
        logSection('6. MFA (TOTP) Setup & Login Flow');
        // ══════════════════════════════════════════════════════════════════
        // Setup MFA for the customer
        const mfaSetup = await request(http)
            .post('/auth/mfa/setup')
            .set('Authorization', `Bearer ${custToken}`)
            .send({ password: custPass });
        assert('MFA Setup successful', mfaSetup.status === 200);
        const mfaSecret = mfaSetup.body?.data?.secret;

        // Verify MFA to enable it
        const mfaCode = await generate({ secret: mfaSecret });
        const mfaVerify = await request(http)
            .post('/auth/mfa/verify')
            .set('Authorization', `Bearer ${custToken}`)
            .send({ code: mfaCode });
        assert('MFA verification enabled', mfaVerify.status === 200);

        // Try logging in again
        const loginChallenge = await request(http)
            .post('/auth/login')
            .send({ email: custEmail, password: custPass });
        assert('Login now requires MFA challenge', loginChallenge.status === 200 && loginChallenge.body?.data?.mfaRequired === true);

        // Complete Login with TOTP
        const mfaToken = loginChallenge.body?.data?.mfaToken;
        const validTotp = await generate({ secret: mfaSecret });
        const loginComplete = await request(http)
            .post('/auth/login/mfa')
            .set('Authorization', `Bearer ${mfaToken}`)
            .send({ code: validTotp });
        assert('Login completed with MFA', loginComplete.status === 200);
        assert('Received real tokens after MFA', !!loginComplete.body?.data?.accessToken);

        // Update token for later requests
        custToken = loginComplete.body?.data?.accessToken;

        // ══════════════════════════════════════════════════════════════════
        logSection('7. Email Change with Verification');
        // ══════════════════════════════════════════════════════════════════
        const newEmail = `smoke-new-${Date.now()}@test.com`;
        const currentTotp = await generate({ secret: mfaSecret });

        // 1. Request change
        const changeReq = await request(http)
            .post('/auth/email/change-request')
            .set('Authorization', `Bearer ${custToken}`)
            .send({ newEmail, mfaCode: currentTotp });
        assert('Email change requested', changeReq.status === 200);

        // 2. Bypass email token via DB (for smoke testing)
        const crypto = require('crypto');
        const knownRawToken = `smoke-test-token-${Date.now()}-${crypto.randomBytes(8).toString('hex')}`;
        const knownHash = crypto.createHash('sha256').update(knownRawToken).digest('hex');

        const custUserRecord = await userRepo.findOne({ where: { email: custEmail } });
        if (custUserRecord) {
            await dataSource.getRepository(EmailChangeToken).update(
                { userId: custUserRecord.id, usedAt: IsNull() },
                { tokenHash: knownHash }
            );
        }

        // 3. Confirm change
        const changeConfirm = await request(http)
            .post('/auth/email/confirm')
            .send({ token: knownRawToken });
        assert('Email change confirmed', changeConfirm.status === 200);

        // 4. Verify new email works
        const finalLogin = await request(http)
            .post('/auth/login')
            .send({ email: newEmail, password: custPass });
        assert('Can login with new email (MFA challenge issued)', finalLogin.body?.data?.mfaRequired === true);

        // ══════════════════════════════════════════════════════════════════
        logSection('8. OAuth Configuration & Gates');
        // ══════════════════════════════════════════════════════════════════
        // Ensure clean state for repeatable smoke tests
        await dataSource.getRepository(AppSetting).delete({ appCode: 'smoke-app' });
        await dataSource.getRepository(OauthProvider).delete({ code: 'google' });

        const providerRes = await request(http)
            .post('/admin/oauth/providers')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ code: 'google', name: 'Google', clientId: 'smoke', clientSecret: 'smoke', isActive: true });
        assert('Admin can configure OAuth provider', providerRes.status === 201);

        const appRes = await request(http)
            .post('/admin/apps')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ appCode: 'smoke-app', name: 'Smoke App', oauthEnabled: true, enabledProviders: ['google'] });
        assert('Admin can configure App settings', appRes.status === 201, { status: appRes.status, body: appRes.body });

        const publicProviders = await request(http)
            .get('/auth/oauth/providers')
            .set('X-App-Code', 'smoke-app');
        assert('OAuth provider listed publicly', publicProviders.body?.data?.providers?.length > 0);

        // ══════════════════════════════════════════════════════════════════
        logSection('9. OpenID Connect (OIDC) & Identity Provider');
        // ══════════════════════════════════════════════════════════════════
        // 1. Root redirect check
        const rootDisco = await request(http).get('/.well-known/openid-configuration');
        assert('Root discovery redirects to /oidc/.well-known/openid-configuration', rootDisco.status === 302 && rootDisco.header.location === '/oidc/.well-known/openid-configuration');

        // 2. OIDC Discovery Document
        const discoRes = await request(http).get('/oidc/.well-known/openid-configuration');
        assert('OIDC Discovery document returns 200', discoRes.status === 200);
        assert('Discovery issuer ends with /oidc', discoRes.body?.issuer?.endsWith('/oidc'));
        assert('Discovery includes standard endpoints',
            !!discoRes.body?.authorization_endpoint &&
            !!discoRes.body?.token_endpoint &&
            !!discoRes.body?.jwks_uri &&
            !!discoRes.body?.userinfo_endpoint
        );
        assert('Discovery includes custom scopes (roles, permissions)',
            discoRes.body?.scopes_supported?.includes('roles') &&
            discoRes.body?.scopes_supported?.includes('permissions')
        );

        // 3. JWKS Keys
        const jwksRes = await request(http).get('/oidc/jwks');
        assert('JWKS endpoint returns valid signing keys', jwksRes.status === 200 && Array.isArray(jwksRes.body?.keys) && jwksRes.body?.keys?.length > 0);
        assert('JWKS contains RS256 RSA key', jwksRes.body?.keys?.[0]?.kty === 'RSA' && jwksRes.body?.keys?.[0]?.alg === 'RS256');

        // 4. Register OIDC Client Application
        const oidcClientCode = 'smoke-oidc-app';
        const oidcClientSecret = 'smoke-secret-key-at-least-32chars';
        const oidcRedirectUri = 'http://localhost:5173/callback';

        await dataSource.getRepository(AppSetting).delete({ appCode: oidcClientCode });

        const oidcAppRes = await request(http)
            .post('/admin/apps')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                appCode: oidcClientCode,
                name: 'Smoke OIDC Client App',
                clientSecret: oidcClientSecret,
                allowedRedirectUrls: [oidcRedirectUri],
                serviceAccountsEnabled: true,
            });
        assert('Register OIDC client app with secret & redirect URI', oidcAppRes.status === 201, { status: oidcAppRes.status, body: oidcAppRes.body });

        // 5. Client Credentials Grant
        const oidcBasicAuth = Buffer.from(`${oidcClientCode}:${oidcClientSecret}`).toString('base64');
        const ccTokenRes = await request(http)
            .post('/oidc/token')
            .set('Authorization', `Basic ${oidcBasicAuth}`)
            .type('form')
            .send({ grant_type: 'client_credentials' });
        assert('OIDC client_credentials grant returns access token', ccTokenRes.status === 200 && !!ccTokenRes.body?.access_token, { status: ccTokenRes.status, body: ccTokenRes.body });
        const ccToken = ccTokenRes.body?.access_token;

        // 6. Token Introspection (RFC 7662)
        const introRes = await request(http)
            .post('/oidc/introspect')
            .set('Authorization', `Basic ${oidcBasicAuth}`)
            .type('form')
            .send({ token: ccToken });
        assert('Token introspection shows active token', introRes.status === 200 && introRes.body?.active === true, { status: introRes.status, body: introRes.body });

        // 7. Token Revocation (RFC 7009)
        const revokeRes = await request(http)
            .post('/oidc/revoke')
            .set('Authorization', `Basic ${oidcBasicAuth}`)
            .type('form')
            .send({ token: ccToken });
        assert('Token revocation endpoint accepted', revokeRes.status === 200);

        const introAfterRevoke = await request(http)
            .post('/oidc/introspect')
            .set('Authorization', `Basic ${oidcBasicAuth}`)
            .type('form')
            .send({ token: ccToken });
        assert('Token introspection shows revoked token is inactive', introAfterRevoke.status === 200 && introAfterRevoke.body?.active === false);

        // 8. Interactive Authorization Code Flow
        const authReq = await request(http)
            .get('/oidc/auth')
            .query({
                client_id: oidcClientCode,
                response_type: 'code',
                scope: 'openid email profile roles',
                redirect_uri: oidcRedirectUri,
                state: 'smoke-state-42',
                nonce: 'smoke-nonce-99',
            });
        assert('Authorization request initiates interaction flow (302/303)', authReq.status === 302 || authReq.status === 303, { status: authReq.status });

        const locationHeader = authReq.header.location || '';
        assert('Redirect target contains interaction UID', locationHeader.includes('interaction'), { location: locationHeader });

        const interactionMatch = locationHeader.match(/interaction(?:=|\/)([a-zA-Z0-9_-]+)/);
        const interactionUid = interactionMatch ? interactionMatch[1] : null;
        assert('Successfully extracted interaction UID', !!interactionUid, { uid: interactionUid });

        const cookieMap = new Map<string, string>();
        const updateCookies = (headerVal: any) => {
            const list = Array.isArray(headerVal) ? headerVal : (typeof headerVal === 'string' ? [headerVal] : []);
            for (const c of list) {
                const [pair] = c.split(';');
                if (pair) {
                    const idx = pair.indexOf('=');
                    if (idx > -1) {
                        const k = pair.slice(0, idx).trim();
                        const v = pair.slice(idx + 1).trim();
                        cookieMap.set(k, v);
                    }
                }
            }
        };
        const getCookies = () => {
            return Array.from(cookieMap.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
        };

        const resolvePath = (urlOrPath: string): string => {
            if (!urlOrPath) return '';
            try {
                return new URL(urlOrPath).pathname;
            } catch {
                return urlOrPath;
            }
        };

        updateCookies(authReq.header['set-cookie']);

        // Complete interaction login with the admin user created in section 2
        const interLoginRes = await request(http)
            .post(`/oidc/interaction/${interactionUid}/login`)
            .set('Cookie', getCookies())
            .set('Accept', 'application/json')
            .send({
                email: adminEmail,
                password: adminPass,
            });
        assert('Interaction login accepts user credentials', interLoginRes.status === 200 && interLoginRes.body?.success === true, { status: interLoginRes.status, body: interLoginRes.body });

        updateCookies(interLoginRes.header['set-cookie']);

        let resumeUrl = resolvePath(interLoginRes.body?.redirectTo) || `/oidc/auth/${interactionUid}`;
        let resumeRes = await request(http)
            .get(resumeUrl)
            .set('Cookie', getCookies());

        updateCookies(resumeRes.header['set-cookie']);

        // If redirected to consent, confirm consent
        let finalLocation = resumeRes.header.location || '';
        if (finalLocation.includes('interaction')) {
            const consentMatch = finalLocation.match(/interaction(?:=|\/)([a-zA-Z0-9_-]+)/);
            const consentUid = consentMatch ? consentMatch[1] : interactionUid;

            const consentRes = await request(http)
                .post(`/oidc/interaction/${consentUid}/confirm`)
                .set('Cookie', getCookies())
                .set('Accept', 'application/json');

            updateCookies(consentRes.header['set-cookie']);

            const afterConsentUrl = resolvePath(consentRes.body?.redirectTo) || `/oidc/auth/${consentUid}`;
            resumeRes = await request(http)
                .get(afterConsentUrl)
                .set('Cookie', getCookies());

            updateCookies(resumeRes.header['set-cookie']);
            finalLocation = resumeRes.header.location || '';
        }

        assert('Authorization flow completes with redirect to client callback', finalLocation.startsWith(oidcRedirectUri), { finalLocation });

        const parsedCallbackUrl = new URL(finalLocation);
        const authCode = parsedCallbackUrl.searchParams.get('code');
        const returnedState = parsedCallbackUrl.searchParams.get('state');

        assert('Authorization code issued in callback URL', !!authCode);
        assert('State matches original request state', returnedState === 'smoke-state-42');

        // 9. Exchange Authorization Code for Tokens
        const codeExchangeRes = await request(http)
            .post('/oidc/token')
            .set('Authorization', `Basic ${oidcBasicAuth}`)
            .type('form')
            .send({
                grant_type: 'authorization_code',
                code: authCode,
                redirect_uri: oidcRedirectUri,
            });

        assert('Token endpoint exchanges authorization code for tokens', codeExchangeRes.status === 200, { status: codeExchangeRes.status, body: codeExchangeRes.body });
        assert('Token response contains access_token, id_token, and Bearer type',
            !!codeExchangeRes.body?.access_token &&
            !!codeExchangeRes.body?.id_token &&
            codeExchangeRes.body?.token_type === 'Bearer'
        );

        const oidcAccessToken = codeExchangeRes.body?.access_token;
        const oidcIdToken = codeExchangeRes.body?.id_token;

        // Verify ID Token format (header.payload.signature)
        const idTokenParts = oidcIdToken.split('.');
        assert('ID token is a valid 3-part signed JWT', idTokenParts.length === 3);

        const idTokenPayload = JSON.parse(Buffer.from(idTokenParts[1], 'base64').toString('utf8'));
        assert('ID token contains correct claims (sub, nonce, iss, aud)',
            idTokenPayload.sub === adminUser.id &&
            idTokenPayload.nonce === 'smoke-nonce-99' &&
            idTokenPayload.aud === oidcClientCode &&
            idTokenPayload.iss?.endsWith('/oidc')
        );

        // 10. UserInfo Endpoint (GET /oidc/me)
        const userinfoRes = await request(http)
            .get('/oidc/me')
            .set('Authorization', `Bearer ${oidcAccessToken}`);

        assert('UserInfo endpoint (/oidc/me) returns 200 with Bearer token', userinfoRes.status === 200, { status: userinfoRes.status, body: userinfoRes.body });
        assert('UserInfo claims contain sub, email, and user roles',
            userinfoRes.body?.sub === adminUser.id &&
            userinfoRes.body?.email === adminEmail &&
            Array.isArray(userinfoRes.body?.roles) &&
            userinfoRes.body?.roles?.includes('ADMIN')
        );

        // ══════════════════════════════════════════════════════════════════
        logSection('10. Distributed Redis & Cache Engine');
        // ══════════════════════════════════════════════════════════════════
        const cacheService = app.get(CacheService);
        assert('CacheService instance resolved', !!cacheService);

        // 1. Health & Status endpoint
        const healthRes = await request(http).get('/');
        assert('Health check returns cache status', healthRes.status === 200 && !!healthRes.body?.cache);

        const cacheStatusRes = await request(http).get('/cache/status');
        assert('Cache status endpoint returns operational metadata', cacheStatusRes.status === 200 && !!(cacheStatusRes.body?.data?.provider || cacheStatusRes.body?.provider));

        // 2. Direct Set and Get
        const samplePayload = { foo: 'bar', counter: 100, ok: true };
        await cacheService.set('smoke:item', samplePayload, 60);
        const retrieved = await cacheService.get<typeof samplePayload>('smoke:item');
        assert('Cache set & get preserves complex objects', JSON.stringify(retrieved) === JSON.stringify(samplePayload));

        // 3. Has check
        const hasKey = await cacheService.has('smoke:item');
        assert('Cache has() confirms key existence', hasKey === true);

        // 4. Cache-aside wrap
        let wrapExecutions = 0;
        const wrappedVal1 = await cacheService.wrap('smoke:wrapped', async () => {
            wrapExecutions++;
            return 'calculated-value';
        }, 60);
        const wrappedVal2 = await cacheService.wrap('smoke:wrapped', async () => {
            wrapExecutions++;
            return 'calculated-value';
        }, 60);
        assert('Cache wrap() serves cached value on subsequent call', wrappedVal1 === 'calculated-value' && wrappedVal2 === 'calculated-value' && wrapExecutions === 1);

        // 5. Pattern-based deletion
        await cacheService.set('smoke:rbac:user-1:p1', true);
        await cacheService.set('smoke:rbac:user-1:p2', true);
        await cacheService.set('smoke:rbac:user-2:p1', true);

        await cacheService.delByPattern('smoke:rbac:user-1:*');
        const user1P1 = await cacheService.get('smoke:rbac:user-1:p1');
        const user2P1 = await cacheService.get('smoke:rbac:user-2:p1');
        assert('delByPattern invalidates matching keys and preserves others', user1P1 === null && user2P1 === true);

        // 6. Delete key
        await cacheService.del('smoke:item');
        assert('Cache del() removes key', (await cacheService.get('smoke:item')) === null);

        // ══════════════════════════════════════════════════════════════════
        logSection('11. Extended Module APIs (Console / IAM Read & Write)');
        // ══════════════════════════════════════════════════════════════════
        const dataOf = (res: any) => (res?.body && 'data' in res.body ? res.body.data : res?.body);

        // 1. Auth: /auth/me/permissions
        const permsRes = await request(http)
            .get('/auth/me/permissions')
            .set('Authorization', `Bearer ${adminToken}`);
        const permsData = dataOf(permsRes);
        assert('Auth /auth/me/permissions returns user effective permissions', permsRes.status === 200 && Array.isArray(permsData) && permsData.length > 0);

        // 2. Users: Search & Filtering
        const userSearchRes = await request(http)
            .get(`/users?search=${encodeURIComponent(adminEmail.substring(0, 8))}`)
            .set('Authorization', `Bearer ${adminToken}`);
        const searchData = dataOf(userSearchRes);
        const searchItems = Array.isArray(searchData) ? searchData : searchData?.data;
        assert('Users list with search filtering returns results', userSearchRes.status === 200 && Array.isArray(searchItems) && searchItems.length > 0);

        // 3. Users: /users/:id/roles
        const userRolesRes = await request(http)
            .get(`/users/${adminUser.id}/roles`)
            .set('Authorization', `Bearer ${adminToken}`);
        const userRolesData = dataOf(userRolesRes);
        assert('Users /users/:id/roles returns assigned roles', userRolesRes.status === 200 && Array.isArray(userRolesData) && userRolesData.includes('ADMIN'));

        // 4. Users: /users/:id/unlock
        const unlockRes = await request(http)
            .patch(`/users/${adminUser.id}/unlock`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Users /users/:id/unlock clears lock and returns 204', unlockRes.status === 204);

        // 5. Users: /users/:id/reset-password
        const resetPassRes = await request(http)
            .post(`/users/${adminUser.id}/reset-password`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ newPassword: 'NewAdminPass123!', mustChangePassword: false });
        assert('Users /users/:id/reset-password resets password and returns 204', resetPassRes.status === 204);

        // 6. RBAC: /rbac/roles/:id/permissions
        const adminRoleRow = await roleRepo.findOne({ where: { code: 'ADMIN' } });
        const rolePermsRes = await request(http)
            .get(`/rbac/roles/${adminRoleRow?.id}/permissions`)
            .set('Authorization', `Bearer ${adminToken}`);
        const rolePermsData = dataOf(rolePermsRes);
        assert('RBAC /rbac/roles/:id/permissions returns role permissions', rolePermsRes.status === 200 && Array.isArray(rolePermsData) && rolePermsData.length > 0);

        // 7. RBAC: /rbac/permissions/:code
        const singlePermRes = await request(http)
            .get('/rbac/permissions/user:read')
            .set('Authorization', `Bearer ${adminToken}`);
        const singlePermData = dataOf(singlePermRes);
        assert('RBAC /rbac/permissions/:code returns single permission', singlePermRes.status === 200 && singlePermData?.code === 'user:read');

        // 8. RBAC: Overrides
        const overrideRes = await request(http)
            .post('/rbac/overrides')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ userId: adminUser.id, permissionCode: 'user:delete', effect: 'GRANT' });
        assert('RBAC /rbac/overrides sets permission override', overrideRes.status === 204);

        const listOverridesRes = await request(http)
            .get(`/rbac/overrides/${adminUser.id}`)
            .set('Authorization', `Bearer ${adminToken}`);
        const listOverridesData = dataOf(listOverridesRes);
        assert('RBAC /rbac/overrides/:userId returns user overrides', listOverridesRes.status === 200 && Array.isArray(listOverridesData) && listOverridesData.some((o: any) => o.permissionCode === 'user:delete'));

        // 9. Apps: regenerate-secret & toggle
        const regenRes = await request(http)
            .post('/admin/apps/smoke-app/regenerate-secret')
            .set('Authorization', `Bearer ${adminToken}`);
        const regenData = dataOf(regenRes);
        assert('Apps /admin/apps/:code/regenerate-secret returns new secret', regenRes.status === 200 && !!regenData?.clientSecret);

        const toggleAppRes = await request(http)
            .patch('/admin/apps/smoke-app/toggle?feature=passwordLogin')
            .set('Authorization', `Bearer ${adminToken}`);
        const toggleAppData = dataOf(toggleAppRes);
        assert('Apps /admin/apps/:code/toggle toggles feature flag', toggleAppRes.status === 200 && typeof toggleAppData?.passwordLoginEnabled === 'boolean');

        // 10. OAuth: /admin/oauth/providers/:code
        const singleProviderRes = await request(http)
            .get('/admin/oauth/providers/google')
            .set('Authorization', `Bearer ${adminToken}`);
        const singleProviderData = dataOf(singleProviderRes);
        assert('OAuth /admin/oauth/providers/:code returns provider details', singleProviderRes.status === 200 && singleProviderData?.code === 'google');

        // 11. Audit: /audit-logs/actions
        const actionsRes = await request(http)
            .get('/audit-logs/actions')
            .set('Authorization', `Bearer ${adminToken}`);
        const actionsData = dataOf(actionsRes);
        assert('Audit /audit-logs/actions returns distinct action codes', actionsRes.status === 200 && Array.isArray(actionsData) && actionsData.length > 0);

        // 12. Employees: Departments CRUD
        const deptCode = `SMOKE_D_${Date.now().toString().slice(-6)}`;
        const createDept = await request(http)
            .post('/departments')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ code: deptCode, name: 'Smoke Test Department' });
        assert('Departments POST /departments creates department', createDept.status === 201);

        const getDept = await request(http)
            .get(`/departments/${deptCode}`)
            .set('Authorization', `Bearer ${adminToken}`);
        const getDeptData = dataOf(getDept);
        assert('Departments GET /departments/:code retrieves department', getDept.status === 200 && getDeptData?.code === deptCode);

        const patchDept = await request(http)
            .patch(`/departments/${deptCode}`)
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ name: 'Smoke Test Department Updated' });
        const patchDeptData = dataOf(patchDept);
        assert('Departments PATCH /departments/:code updates department', patchDept.status === 200 && patchDeptData?.name === 'Smoke Test Department Updated');

        const delDept = await request(http)
            .delete(`/departments/${deptCode}`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Departments DELETE /departments/:code removes department', delDept.status === 204);

        // ══════════════════════════════════════════════════════════════════
        logSection('12. Refresh Token Family Reuse Detection & Enriched Sessions');
        // ══════════════════════════════════════════════════════════════════
        const sessionUserEmail = `session-smoke-${Date.now()}@example.com`;
        const sessionUserPass = 'SessionSmoke123!';
        const createSessionUser = await request(http)
            .post('/users')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                email: sessionUserEmail,
                password: sessionUserPass,
                isActive: true,
                isEmailVerified: true,
            });
        const sessionUser = dataOf(createSessionUser);
        assert('Created dedicated user for session family checks', createSessionUser.status === 201 && !!sessionUser?.id);

        const authService = app.get(AuthService);
        const smokeDesktopUa =
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
        const smokeMobileUa =
            'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';

        const devABody = await authService.issueTokensForUser(
            sessionUser.id,
            sessionUserEmail,
            null,
            { ip: '203.0.113.10', userAgent: smokeDesktopUa },
        );
        assert('Device A login issues refresh token', !!devABody?.refreshToken);

        const devBBody = await authService.issueTokensForUser(
            sessionUser.id,
            sessionUserEmail,
            null,
            { ip: '198.51.100.42', userAgent: smokeMobileUa },
        );
        assert('Device B login issues independent refresh token', !!devBBody?.refreshToken);

        const devCBody = await authService.issueTokensForUser(
            sessionUser.id,
            sessionUserEmail,
            null,
            { ip: '192.0.2.77', userAgent: 'curl/8.7.1' },
        );
        assert('Device C login issues third session', !!devCBody?.refreshToken);

        // Rotate Device A token -> rtA2
        const rotA = await request(http)
            .post('/auth/refresh')
            .set('User-Agent', smokeDesktopUa)
            .send({ refreshToken: devABody.refreshToken });
        const rotABody = dataOf(rotA);
        assert('Device A refresh rotates token cleanly', rotA.status === 200 && rotABody?.refreshToken && rotABody.refreshToken !== devABody.refreshToken);

        // Replay old Device A token -> 401 AND revokes Family A (rtA2 fails), while Device B/C stay alive
        const replayA = await request(http)
            .post('/auth/refresh')
            .send({ refreshToken: devABody.refreshToken });
        assert('Replaying rotated Device A token fails with 401', replayA.status === 401);

        const postReplayA2 = await request(http)
            .post('/auth/refresh')
            .send({ refreshToken: rotABody.refreshToken });
        assert('Family A successor token is immediately revoked after replay', postReplayA2.status === 401);

        // Enriched /auth/sessions check
        const selfSessionsRes = await request(http)
            .get(`/auth/sessions?currentRefreshToken=${encodeURIComponent(devBBody.refreshToken)}`)
            .set('Authorization', `Bearer ${devBBody.accessToken}`);
        const selfSessions = dataOf(selfSessionsRes);
        const currentMobile = Array.isArray(selfSessions) ? selfSessions.find((s: any) => s.isCurrent) : null;
        assert(
            'GET /auth/sessions returns parsed OS/Browser, IP, Last Active, and isCurrent',
            selfSessionsRes.status === 200 &&
                currentMobile?.browser === 'Safari 18' &&
                currentMobile?.os === 'iOS 18.1' &&
                currentMobile?.ipAddress === '198.51.100.42' &&
                !!currentMobile?.lastActiveAt,
        );

        // Admin GET /users/:id/sessions
        const adminSessionsRes = await request(http)
            .get(`/users/${sessionUser.id}/sessions`)
            .set('Authorization', `Bearer ${adminToken}`);
        const adminSessions = dataOf(adminSessionsRes);
        assert(
            'GET /users/:id/sessions lists active sessions for admin',
            adminSessionsRes.status === 200 && Array.isArray(adminSessions) && adminSessions.length === 2,
        );

        // Revoke all other sessions from Device B -> Device C dies, Device B stays active
        const revokeOthersRes = await request(http)
            .post('/auth/sessions/revoke-others')
            .set('Authorization', `Bearer ${devBBody.accessToken}`)
            .send({ currentRefreshToken: devBBody.refreshToken });
        const revokeOthersData = dataOf(revokeOthersRes);
        assert(
            'POST /auth/sessions/revoke-others revokes other families while preserving current',
            revokeOthersRes.status === 200 && revokeOthersData?.revokedCount === 1,
        );

        const devCRefreshAfter = await request(http)
            .post('/auth/refresh')
            .send({ refreshToken: devCBody.refreshToken });
        assert('Device C refresh fails after revoke-others', devCRefreshAfter.status === 401);

        const devBRefreshAfter = await request(http)
            .post('/auth/refresh')
            .send({ refreshToken: devBBody.refreshToken });
        assert('Device B refresh still succeeds after revoke-others', devBRefreshAfter.status === 200);

        // ══════════════════════════════════════════════════════════════════
        logSection('13. Step-Up Verification & Masked Secret Reveal');
        // ══════════════════════════════════════════════════════════════════
        const maskedAppRes = await request(http)
            .get('/admin/apps/smoke-app')
            .set('Authorization', `Bearer ${adminToken}`);
        const maskedAppData = dataOf(maskedAppRes);
        assert(
            'GET /admin/apps/:code masks clientSecret by default',
            maskedAppRes.status === 200 && maskedAppData?.clientSecret === '••••••••',
        );

        const maskedAppsListRes = await request(http)
            .get('/admin/apps')
            .set('Authorization', `Bearer ${adminToken}`);
        const maskedAppsList = dataOf(maskedAppsListRes);
        const smokeAppRow = Array.isArray(maskedAppsList)
            ? maskedAppsList.find((a: any) => a.appCode === 'smoke-app')
            : null;
        assert(
            'GET /admin/apps masks confidential app secrets',
            maskedAppsListRes.status === 200 && smokeAppRow?.clientSecret === '••••••••',
        );

        // Mutations & reveal attempts before step-up must fail with 403
        const unverifiedPatchRuntime = await request(http)
            .patch('/system/runtime-config')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ settings: { MAIL_PASS: 'smoke-secret-smtp-pass' } });
        assert(
            'PATCH /system/runtime-config rejects before step-up (403)',
            unverifiedPatchRuntime.status === 403,
        );

        const unverifiedAppReveal = await request(http)
            .get('/admin/apps/smoke-app/reveal-secret')
            .set('Authorization', `Bearer ${adminToken}`);
        assert(
            'GET /admin/apps/:code/reveal-secret rejects before step-up (403)',
            unverifiedAppReveal.status === 403,
        );

        const unverifiedRuntimeReveal = await request(http)
            .get('/system/runtime-config/MAIL_PASS/reveal')
            .set('Authorization', `Bearer ${adminToken}`);
        assert(
            'GET /system/runtime-config/:key/reveal rejects before step-up (403)',
            unverifiedRuntimeReveal.status === 403,
        );

        // Status before verification
        const stepUpBeforeRes = await request(http)
            .get('/auth/step-up/status')
            .set('Authorization', `Bearer ${adminToken}`);
        const stepUpBefore = dataOf(stepUpBeforeRes);
        assert(
            'GET /auth/step-up/status reports unverified with password enabled',
            stepUpBeforeRes.status === 200 &&
                stepUpBefore?.verified === false &&
                stepUpBefore?.availableMethods?.password === true,
        );

        // Wrong password fails 401
        const badStepUp = await request(http)
            .post('/auth/step-up/verify')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ method: 'password', password: 'WrongPassword!' });
        assert('POST /auth/step-up/verify rejects wrong password (401)', badStepUp.status === 401);

        // Correct password unlocks 5-minute sudo window (Section 11 reset admin password to NewAdminPass123!)
        const goodStepUp = await request(http)
            .post('/auth/step-up/verify')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ method: 'password', password: 'NewAdminPass123!' });
        const goodStepUpData = dataOf(goodStepUp);
        assert(
            'POST /auth/step-up/verify unlocks sudo window for password',
            (goodStepUp.status === 200 || goodStepUp.status === 201) &&
                goodStepUpData?.verified === true &&
                goodStepUpData?.method === 'password',
        );

        // Runtime config mutation & reveal endpoints succeed after step-up
        const patchRuntimeRes = await request(http)
            .patch('/system/runtime-config')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ settings: { MAIL_PASS: 'smoke-secret-smtp-pass' } });
        assert('PATCH /system/runtime-config saves secret after step-up', patchRuntimeRes.status === 200);

        const verifiedAppReveal = await request(http)
            .get('/admin/apps/smoke-app/reveal-secret')
            .set('Authorization', `Bearer ${adminToken}`);
        const verifiedAppData = dataOf(verifiedAppReveal);
        assert(
            'GET /admin/apps/:code/reveal-secret returns plaintext secret after step-up',
            verifiedAppReveal.status === 200 &&
                typeof verifiedAppData?.clientSecret === 'string' &&
                verifiedAppData.clientSecret.length > 0 &&
                verifiedAppData.clientSecret !== '••••••••',
        );

        const verifiedRuntimeReveal = await request(http)
            .get('/system/runtime-config/MAIL_PASS/reveal')
            .set('Authorization', `Bearer ${adminToken}`);
        const verifiedRuntimeData = dataOf(verifiedRuntimeReveal);
        assert(
            'GET /system/runtime-config/:key/reveal decrypts and returns secret after step-up',
            verifiedRuntimeReveal.status === 200 &&
                verifiedRuntimeData?.key === 'MAIL_PASS' &&
                verifiedRuntimeData?.value === 'smoke-secret-smtp-pass',
        );

        // Clear sudo lock -> reveal & runtime config updates are blocked again
        const lockStepUp = await request(http)
            .delete('/auth/step-up')
            .set('Authorization', `Bearer ${adminToken}`);
        assert('DELETE /auth/step-up clears sudo window', lockStepUp.status === 200 || lockStepUp.status === 204);

        const postLockReveal = await request(http)
            .get('/admin/apps/smoke-app/reveal-secret')
            .set('Authorization', `Bearer ${adminToken}`);
        assert('Reveal endpoint rejects again (403) after sudo lock is cleared', postLockReveal.status === 403);

        const postLockPatchRuntime = await request(http)
            .patch('/system/runtime-config')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ settings: { MAIL_FROM: 'blocked@angkorgate.local' } });
        assert(
            'PATCH /system/runtime-config rejects again (403) after sudo lock is cleared',
            postLockPatchRuntime.status === 403,
        );

        // ══════════════════════════════════════════════════════════════════
        logSection('13. Users & Employees Open API (x-api-key + Field Projection)');
        // ══════════════════════════════════════════════════════════════════
        const apiResourcesRes = await request(http)
            .get('/admin/api-keys/resources')
            .set('Authorization', `Bearer ${adminToken}`);
        const apiResources = dataOf(apiResourcesRes);
        assert(
            'GET /admin/api-keys/resources includes employees, users, roles, and permissions',
            apiResourcesRes.status === 200 &&
                Array.isArray(apiResources) &&
                apiResources.some((r: any) => r.resource === 'employees') &&
                apiResources.some((r: any) => r.resource === 'users') &&
                apiResources.some((r: any) => r.resource === 'roles') &&
                apiResources.some((r: any) => r.resource === 'permissions'),
        );

        const userApiKeyRes = await request(http)
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Smoke Users Open API Key',
                allowedResources: ['users'],
                allowedMethods: { users: ['GET'] },
                permissions: ['user:read'],
                fieldProjections: { users: ['id', 'email', 'isActive', 'roles'] },
            });
        const userApiKeyData = dataOf(userApiKeyRes);
        const userSecretKey = userApiKeyData?.secretKey;
        assert(
            'POST /admin/api-keys creates users-scoped API key',
            userApiKeyRes.status === 201 && typeof userSecretKey === 'string' && userSecretKey.startsWith('ag_live_'),
        );

        const usersOpenRes = await request(http)
            .get('/users?limit=5&fields=id,email,phone,roles')
            .set('x-api-key', userSecretKey);
        const usersOpenData = dataOf(usersOpenRes);
        const usersOpenItems = Array.isArray(usersOpenData) ? usersOpenData : usersOpenData?.data;
        assert(
            'GET /users accepts x-api-key and enforces field projection',
            usersOpenRes.status === 200 &&
                Array.isArray(usersOpenItems) &&
                usersOpenItems.length > 0 &&
                usersOpenItems[0].email !== undefined &&
                usersOpenItems[0].phone === undefined &&
                usersOpenItems[0].passwordHash === undefined,
        );

        const usersDetailOpenRes = await request(http)
            .get(`/users/${adminUser.id}`)
            .set('x-api-key', userSecretKey);
        const usersDetailData = dataOf(usersDetailOpenRes);
        assert(
            'GET /users/:id accepts x-api-key and projects configured fields',
            usersDetailOpenRes.status === 200 &&
                usersDetailData?.id === adminUser.id &&
                usersDetailData?.email === adminEmail &&
                usersDetailData?.phone === undefined,
        );

        const blockedEmpOpenRes = await request(http)
            .get('/employees')
            .set('x-api-key', userSecretKey);
        assert(
            'Users-only API key is rejected (403) on /employees',
            blockedEmpOpenRes.status === 403,
        );

        const blockedDeptOpenRes = await request(http)
            .get('/departments')
            .set('x-api-key', userSecretKey);
        assert(
            'Users-only API key is rejected (403) on /departments',
            blockedDeptOpenRes.status === 403,
        );

        const empApiKeyRes = await request(http)
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Smoke Employees Open API Key',
                allowedResources: ['employees'],
                allowedMethods: { employees: ['GET'] },
                permissions: ['employee:read'],
                fieldProjections: {
                    employees: ['id', 'employeeCode', 'fullName', 'employmentStatus', 'employmentType'],
                },
            });
        const empApiKeyData = dataOf(empApiKeyRes);
        const empSecretKey = empApiKeyData?.secretKey;
        assert(
            'POST /admin/api-keys creates employees-scoped API key',
            empApiKeyRes.status === 201 && typeof empSecretKey === 'string' && empSecretKey.startsWith('ag_live_'),
        );

        const empsOpenRes = await request(http)
            .get('/employees?limit=5&fields=id,employeeCode,phone,employmentType')
            .set('x-api-key', empSecretKey);
        const empsOpenData = dataOf(empsOpenRes);
        const empsOpenItems = Array.isArray(empsOpenData) ? empsOpenData : empsOpenData?.data;
        assert(
            'GET /employees accepts x-api-key and enforces field projection',
            empsOpenRes.status === 200 &&
                Array.isArray(empsOpenItems) &&
                empsOpenItems.length > 0 &&
                empsOpenItems[0].employeeCode !== undefined &&
                empsOpenItems[0].phone === undefined &&
                empsOpenItems[0].nationalId === undefined,
        );

        const firstEmpCode = empsOpenItems?.[0]?.employeeCode;
        const empByCodeOpenRes = await request(http)
            .get(`/employees/by-code/${encodeURIComponent(firstEmpCode)}`)
            .set('x-api-key', empSecretKey);
        const empByCodeData = dataOf(empByCodeOpenRes);
        assert(
            'GET /employees/by-code/:code accepts x-api-key and projects configured fields',
            empByCodeOpenRes.status === 200 &&
                empByCodeData?.employeeCode === firstEmpCode &&
                empByCodeData?.nationalId === undefined,
        );

        const deptOpenRes = await request(http)
            .get('/departments')
            .set('x-api-key', empSecretKey);
        assert(
            'GET /departments accepts employees-scoped x-api-key',
            deptOpenRes.status === 200,
        );

        const blockedUserFromEmpRes = await request(http)
            .get('/users')
            .set('x-api-key', empSecretKey);
        assert(
            'Employees-only API key is rejected (403) on /users',
            blockedUserFromEmpRes.status === 403,
        );

        const scopedEmpKeyRes = await request(http)
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Smoke Granular Employees Directory Key',
                allowedResources: ['employees'],
                allowedMethods: { employees: ['GET'] },
                allowedEndpoints: {
                    employees: ['GET /employees', 'GET /employees/by-code/:code'],
                },
                permissions: ['employee:read'],
            });
        const scopedEmpSecret = dataOf(scopedEmpKeyRes)?.secretKey;
        assert(
            'POST /admin/api-keys creates granular allowedEndpoints key',
            scopedEmpKeyRes.status === 201 && typeof scopedEmpSecret === 'string',
        );

        const scopedListRes = await request(http)
            .get('/employees?limit=5')
            .set('x-api-key', scopedEmpSecret);
        assert(
            'Granular key allows permitted GET /employees route',
            scopedListRes.status === 200,
        );

        const scopedBlockedPolicyRes = await request(http)
            .get('/attendance-policies')
            .set('x-api-key', scopedEmpSecret);
        assert(
            'Granular key blocks unselected /attendance-policies with 403',
            scopedBlockedPolicyRes.status === 403,
        );

        const scopedBlockedOrgChartRes = await request(http)
            .get('/employees/org-chart')
            .set('x-api-key', scopedEmpSecret);
        assert(
            'Granular key blocks unselected /employees/org-chart with 403',
            scopedBlockedOrgChartRes.status === 403,
        );

        const rbacApiKeyRes = await request(http)
            .post('/admin/api-keys')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                name: 'Smoke RBAC Open API Key',
                allowedResources: ['roles', 'permissions'],
                allowedMethods: { roles: ['GET'], permissions: ['GET'] },
                permissions: ['role:read', 'permission:read'],
                fieldProjections: {
                    roles: ['id', 'code', 'name', 'isSystem'],
                    permissions: ['id', 'code', 'resource', 'action'],
                },
            });
        const rbacSecretKey = dataOf(rbacApiKeyRes)?.secretKey;
        assert(
            'POST /admin/api-keys creates roles & permissions API key',
            rbacApiKeyRes.status === 201 && typeof rbacSecretKey === 'string',
        );

        const rolesOpenRes = await request(http)
            .get('/rbac/roles?fields=id,code,createdAt')
            .set('x-api-key', rbacSecretKey);
        const rolesOpenItems = dataOf(rolesOpenRes);
        assert(
            'GET /rbac/roles accepts x-api-key and enforces field projection',
            rolesOpenRes.status === 200 &&
                Array.isArray(rolesOpenItems) &&
                rolesOpenItems.length > 0 &&
                rolesOpenItems[0].code !== undefined &&
                rolesOpenItems[0].createdAt === undefined,
        );

        const permsOpenRes = await request(http)
            .get('/rbac/permissions')
            .set('x-api-key', rbacSecretKey);
        const permsOpenItems = dataOf(permsOpenRes);
        assert(
            'GET /rbac/permissions accepts x-api-key and projects configured fields',
            permsOpenRes.status === 200 &&
                Array.isArray(permsOpenItems) &&
                permsOpenItems.length > 0 &&
                permsOpenItems[0].code !== undefined &&
                permsOpenItems[0].description === undefined,
        );

        const rbacBlockedUsersRes = await request(http)
            .get('/users')
            .set('x-api-key', rbacSecretKey);
        assert(
            'RBAC-only API key is rejected (403) on /users',
            rbacBlockedUsersRes.status === 403,
        );

        // ══════════════════════════════════════════════════════════════════
        logSection('14. Per-App User Access Assignment & OIDC/SSO Enforcement');
        // ══════════════════════════════════════════════════════════════════
        const openAppRes = await request(http)
            .post('/admin/apps')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                appCode: 'smoke-shortcourse',
                name: 'Smoke Shortcourse',
                requireAppAssignment: false,
                requirePkce: false,
                allowedRedirectUrls: ['http://localhost:5173/callback'],
            });
        assert('Created open app (requireAppAssignment=false)', openAppRes.status === 201);

        const restrictedAppRes = await request(http)
            .post('/admin/apps')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                appCode: 'smoke-clinic',
                name: 'Smoke Clinic',
                requireAppAssignment: true,
                requirePkce: false,
                allowedRedirectUrls: ['http://localhost:5173/callback'],
            });
        assert('Created restricted app (requireAppAssignment=true)', restrictedAppRes.status === 201);

        const assignedUserRes = await request(http)
            .post('/users')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                email: `smoke-assigned-${Date.now()}@test.com`,
                password: 'SmokeUserPass123!',
                isActive: true,
                isEmailVerified: true,
                appCodes: ['smoke-clinic'],
            });
        const assignedUserData = dataOf(assignedUserRes);
        assert('Created user with appCodes=[smoke-clinic]', assignedUserRes.status === 201 && !!assignedUserData?.id);

        const unassignedUserEmail = `smoke-unassigned-${Date.now()}@test.com`;
        const unassignedUserRes = await request(http)
            .post('/users')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                email: unassignedUserEmail,
                password: 'SmokeUserPass123!',
                isActive: true,
                isEmailVerified: true,
            });
        const unassignedUserData = dataOf(unassignedUserRes);
        assert('Created unassigned user', unassignedUserRes.status === 201 && !!unassignedUserData?.id);

        const appUsersRes = await request(http)
            .get('/admin/apps/smoke-clinic/users')
            .set('Authorization', `Bearer ${adminToken}`);
        const appUsersData = dataOf(appUsersRes);
        assert(
            'GET /admin/apps/smoke-clinic/users lists assigned user only',
            appUsersRes.status === 200 &&
                appUsersData?.requireAppAssignment === true &&
                Array.isArray(appUsersData?.users) &&
                appUsersData.users.length === 1 &&
                appUsersData.users[0].id === assignedUserData.id,
        );

        const userAppsRes = await request(http)
            .get(`/users/${assignedUserData.id}/apps`)
            .set('Authorization', `Bearer ${adminToken}`);
        const userAppsData = dataOf(userAppsRes);
        assert(
            'GET /users/:id/apps returns smoke-clinic',
            userAppsRes.status === 200 &&
                Array.isArray(userAppsData) &&
                userAppsData.some((a: any) => a.appCode === 'smoke-clinic'),
        );

        // OIDC login denied for unassigned user on restricted app
        const authRestrictedRes = await request(http)
            .get('/oidc/auth')
            .query({
                client_id: 'smoke-clinic',
                response_type: 'code',
                scope: 'openid email profile',
                redirect_uri: 'http://localhost:5173/callback',
                state: 'smoke-state',
            });
        const rawCookies = authRestrictedRes.headers['set-cookie'];
        const cookieList = Array.isArray(rawCookies)
            ? rawCookies
            : typeof rawCookies === 'string'
              ? [rawCookies]
              : [];
        const restrictedCookies = cookieList
            .map((c: string) => c.split(';')[0])
            .join('; ');
        const restrictedUid = authRestrictedRes.header.location?.match(/interaction\/([^/?]+)/)?.[1];
        assert('OIDC auth redirects to interaction for restricted app', authRestrictedRes.status === 303 && !!restrictedUid);

        const deniedOidcLogin = await request(http)
            .post(`/oidc/interaction/${restrictedUid}/login`)
            .set('Cookie', restrictedCookies)
            .set('Accept', 'application/json')
            .send({ email: unassignedUserEmail, password: 'SmokeUserPass123!' });
        assert(
            'Unassigned user OIDC login rejected with 403 APP_ACCESS_DENIED',
            deniedOidcLogin.status === 403 && deniedOidcLogin.body?.error === 'APP_ACCESS_DENIED',
        );

        // Assign then remove via POST/DELETE endpoints
        const assignSingleRes = await request(http)
            .post(`/admin/apps/smoke-clinic/users/${unassignedUserData.id}`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('POST /admin/apps/:code/users/:userId assigns user', assignSingleRes.status === 200);

        const revokeSingleRes = await request(http)
            .delete(`/admin/apps/smoke-clinic/users/${unassignedUserData.id}`)
            .set('Authorization', `Bearer ${adminToken}`);
        assert('DELETE /admin/apps/:code/users/:userId revokes user', revokeSingleRes.status === 204);

        // Token-login rejected for unassigned user
        const smokeAuthService = app.get(AuthService);
        const unassignedTokens = await smokeAuthService.issueTokensForUser(
            unassignedUserData.id,
            unassignedUserEmail,
            null,
            { ip: '127.0.0.1', userAgent: 'smoke-test' },
        );
        const unassignedJwt = unassignedTokens.accessToken;
        const deniedTokenLogin = await request(http)
            .post(`/oidc/interaction/${restrictedUid}/token-login`)
            .set('Cookie', restrictedCookies)
            .set('Authorization', `Bearer ${unassignedJwt}`)
            .set('Accept', 'application/json');
        assert(
            'Unassigned user OIDC token-login rejected with 403 APP_ACCESS_DENIED',
            deniedTokenLogin.status === 403 && deniedTokenLogin.body?.error === 'APP_ACCESS_DENIED',
            {
                hasJwt: Boolean(unassignedJwt),
                tokenLoginStatus: deniedTokenLogin.status,
                tokenLoginBody: deniedTokenLogin.body,
            },
        );

        // Silent SSO blocking: unassigned user logs into open app (smoke-shortcourse), then hits restricted app (smoke-clinic)
        const ssoJar = new Map<string, string>();
        const trackJar = (res: request.Response) => {
            const raw = res.headers['set-cookie'];
            const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? [raw] : [];
            for (const item of list) {
                const pair = item.split(';')[0];
                const idx = pair?.indexOf('=') ?? -1;
                if (idx > -1) {
                    const k = pair.slice(0, idx).trim();
                    const v = pair.slice(idx + 1).trim();
                    if (v === '') ssoJar.delete(k);
                    else ssoJar.set(k, v);
                }
            }
        };
        const jarHeader = () =>
            Array.from(ssoJar.entries())
                .map(([k, v]) => `${k}=${v}`)
                .join('; ');
        const toRel = (u: string) => {
            try {
                const parsed = new URL(u);
                return parsed.pathname + parsed.search;
            } catch {
                return u;
            }
        };

        const openAuth = await request(http)
            .get('/oidc/auth')
            .query({
                client_id: 'smoke-shortcourse',
                response_type: 'code',
                scope: 'openid email profile',
                redirect_uri: 'http://localhost:5173/callback',
                state: 'smoke-sso-open',
            });
        trackJar(openAuth);
        const openUid = openAuth.header.location?.match(/interaction\/([^/?]+)/)?.[1];
        const openLogin = await request(http)
            .post(`/oidc/interaction/${openUid}/login`)
            .set('Cookie', jarHeader())
            .set('Accept', 'application/json')
            .send({ email: unassignedUserEmail, password: 'SmokeUserPass123!' });
        trackJar(openLogin);
        let openResume = await request(http)
            .get(toRel(openLogin.body.redirectTo))
            .set('Cookie', jarHeader());
        trackJar(openResume);
        if (openResume.header.location?.includes('/oidc/interaction/')) {
            const openConsent = await request(http)
                .get(toRel(openResume.header.location))
                .set('Cookie', jarHeader());
            trackJar(openConsent);
            openResume = await request(http)
                .get(toRel(openConsent.header.location))
                .set('Cookie', jarHeader());
            trackJar(openResume);
        }
        assert(
            'Unassigned user completes OIDC flow on open app (requireAppAssignment=false)',
            openResume.status === 303 && !!openResume.header.location?.includes('code='),
        );

        const silentSsoBlocked = await request(http)
            .get('/oidc/auth')
            .set('Cookie', jarHeader())
            .query({
                client_id: 'smoke-clinic',
                response_type: 'code',
                scope: 'openid email profile',
                redirect_uri: 'http://localhost:5173/callback',
                state: 'smoke-sso-blocked',
                prompt: 'none',
            });
        assert(
            'Silent SSO (prompt=none) into restricted app is blocked with error=access_denied (no code)',
            silentSsoBlocked.status === 303 &&
                !!silentSsoBlocked.header.location?.includes('error=access_denied') &&
                !silentSsoBlocked.header.location?.includes('code='),
        );

        // ══════════════════════════════════════════════════════════════════
        logSection('15. Per-App RBAC Mode (APP_LOCAL vs CENTRALIZED) & App Permissions');
        // ══════════════════════════════════════════════════════════════════
        const switchModeRes = await request(http)
            .patch('/admin/apps/smoke-clinic')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({ rbacMode: 'CENTRALIZED' });
        const switchModeData = dataOf(switchModeRes);
        assert(
            'PATCH /admin/apps/:code sets rbacMode=CENTRALIZED',
            switchModeRes.status === 200 && switchModeData?.rbacMode === 'CENTRALIZED',
        );

        const rbacModePublicRes = await request(http).get('/oidc/clients/smoke-clinic/rbac-mode');
        assert(
            'GET /oidc/clients/:code/rbac-mode returns active mode',
            rbacModePublicRes.status === 200 && rbacModePublicRes.body?.rbacMode === 'CENTRALIZED',
        );

        const bulkPermsRes = await request(http)
            .post('/rbac/permissions/bulk')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                permissions: [
                    {
                        code: 'clinic:patients:read',
                        appCode: 'smoke-clinic',
                        resource: 'patients',
                        action: 'read',
                        description: 'View patients in clinic',
                    },
                    {
                        code: 'clinic:patients:write',
                        appCode: 'smoke-clinic',
                        resource: 'patients',
                        action: 'write',
                        description: 'Create/edit patients in clinic',
                    },
                ],
            });
        assert(
            'POST /rbac/permissions/bulk creates 3-segment app permissions',
            bulkPermsRes.status === 201 && dataOf(bulkPermsRes)?.created === 2,
        );

        const filteredPermsRes = await request(http)
            .get('/rbac/permissions?appCode=smoke-clinic')
            .set('Authorization', `Bearer ${adminToken}`);
        const filteredPerms = dataOf(filteredPermsRes);
        assert(
            'GET /rbac/permissions?appCode=smoke-clinic filters app permissions',
            filteredPermsRes.status === 200 &&
                Array.isArray(filteredPerms) &&
                filteredPerms.length === 2 &&
                filteredPerms.every((p: any) => p.appCode === 'smoke-clinic'),
        );

        const overridePermRes = await request(http)
            .post('/rbac/overrides')
            .set('Authorization', `Bearer ${adminToken}`)
            .send({
                userId: unassignedUserData.id,
                permissionCode: 'clinic:patients:read',
                effect: 'GRANT',
            });
        assert(
            'POST /rbac/overrides grants app-scoped permission to user',
            overridePermRes.status === 204,
        );

        await request(http)
            .post(`/admin/apps/smoke-clinic/users/${unassignedUserData.id}`)
            .set('Authorization', `Bearer ${adminToken}`);

        const cenAuth = await request(http)
            .get('/oidc/auth')
            .set('Cookie', jarHeader())
            .query({
                client_id: 'smoke-clinic',
                response_type: 'code',
                scope: 'openid email profile roles',
                redirect_uri: 'http://localhost:5173/callback',
                state: 'smoke-cen-1',
            });
        trackJar(cenAuth);
        let cenLoc = cenAuth.header.location;
        if (cenLoc?.includes('/oidc/interaction/')) {
            const cenConsent = await request(http).get(toRel(cenLoc)).set('Cookie', jarHeader());
            trackJar(cenConsent);
            const cenResume = await request(http)
                .get(toRel(cenConsent.header.location))
                .set('Cookie', jarHeader());
            trackJar(cenResume);
            cenLoc = cenResume.header.location;
        }
        const cenCode = cenLoc ? new URL(cenLoc).searchParams.get('code') : null;
        const cenTokenRes = await request(http)
            .post('/oidc/token')
            .type('form')
            .send({
                grant_type: 'authorization_code',
                code: cenCode,
                redirect_uri: 'http://localhost:5173/callback',
                client_id: 'smoke-clinic',
                client_secret: dataOf(restrictedAppRes)?.clientSecret,
            });
        const cenAccessToken = cenTokenRes.body?.access_token;
        const cenIdPayload = cenTokenRes.body?.id_token
            ? JSON.parse(Buffer.from(cenTokenRes.body.id_token.split('.')[1], 'base64url').toString('utf8'))
            : null;
        const cenMeRes = await request(http)
            .get('/oidc/me')
            .set('Authorization', `Bearer ${cenAccessToken}`);

        assert(
            'CENTRALIZED OIDC ID token includes rbac_mode=CENTRALIZED and permissions automatically',
            cenTokenRes.status === 200 &&
                cenIdPayload?.rbac_mode === 'CENTRALIZED' &&
                Array.isArray(cenIdPayload?.permissions) &&
                cenIdPayload.permissions.includes('clinic:patients:read'),
        );
        assert(
            'CENTRALIZED OIDC /oidc/me UserInfo returns rbac_mode=CENTRALIZED and app permissions',
            cenMeRes.status === 200 &&
                cenMeRes.body?.rbac_mode === 'CENTRALIZED' &&
                Array.isArray(cenMeRes.body?.permissions) &&
                cenMeRes.body.permissions.includes('clinic:patients:read'),
        );

    } catch (err) {
        console.error(`\n${c.red}💥 Smoke test crashed unexpectedly:${c.reset}`, err);
        hasErrors = true;
    } finally {
        await app.close();

        console.log(`\n${c.bright}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${c.reset}`);
        if (hasErrors) {
            console.error(`${c.red}${c.bright}❌ SMOKE TEST FAILED (${passCount}/${testCount} passed)${c.reset}\n`);
            process.exit(1);
        } else {
            console.log(`${c.green}${c.bright}🎉 SMOKE TEST PASSED (${passCount}/${testCount} checks)${c.reset}\n`);
            process.exit(0);
        }
    }
}

void runSmokeTest();