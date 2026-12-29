import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { OidcController } from './oidc.controller';
import { OidcService } from '../services/oidc.service';
import { AuthService } from '../../auth/services/auth.service';
import { UsersService } from '../../users/services/users.service';
import { MfaService } from '../../auth/services/mfa.service';
import { AppsService } from '../../apps/apps.service';

describe('OidcController', () => {
    let controller: OidcController;
    let oidcService: any;
    let authService: {
        verifyPassword: jest.Mock;
        registerCustomer: jest.Mock;
        recordLoginAttempt: jest.Mock;
        recordFailedLoginAttempt: jest.Mock;
        issueTokensForUser: jest.Mock;
    };
    let usersService: {
        findAuthRecordByEmail: jest.Mock;
        findById: jest.Mock;
        setLastLogin: jest.Mock;
    };
    let mfaService: { isEnabled: jest.Mock; verifyCodeOrBackup: jest.Mock };
    let appsService: { canUserAccessApp: jest.Mock };
    let config: { get: jest.Mock };

    let mockReq: any;
    let mockRes: any;

    beforeEach(async () => {
        const callbackFn = jest.fn();
        oidcService = {
            callback: jest.fn(() => callbackFn),
            getPublicInteractionContext: jest.fn(),
            oidc: {
                interactionDetails: jest.fn(),
                interactionFinished: jest.fn(),
                interactionResult: jest.fn(),
                AccessToken: {
                    find: jest.fn(),
                },
                Grant: class {
                    addOIDCScope = jest.fn();
                    addOIDCClaims = jest.fn();
                    addResourceScope = jest.fn();
                    save = jest.fn().mockResolvedValue('grant-id-123');
                    static find = jest.fn();
                },
            },
        };

        authService = {
            verifyPassword: jest.fn(),
            registerCustomer: jest.fn(),
            recordLoginAttempt: jest.fn().mockResolvedValue(undefined),
            recordFailedLoginAttempt: jest.fn().mockResolvedValue({ failedAttempts: 1, lockedUntil: null }),
            issueTokensForUser: jest.fn().mockResolvedValue({ accessToken: 'core-jwt' }),
        };

        usersService = {
            findAuthRecordByEmail: jest.fn(),
            findById: jest.fn(),
            setLastLogin: jest.fn().mockResolvedValue(undefined),
        };

        mfaService = {
            isEnabled: jest.fn(),
            verifyCodeOrBackup: jest.fn(),
        };

        appsService = {
            canUserAccessApp: jest.fn().mockResolvedValue(true),
        };

        config = {
            get: jest.fn((key: string) => {
                if (key === 'CONSOLE_URL') return 'http://localhost:5173';
                return null;
            }),
        };

        mockReq = {
            accepts: jest.fn().mockReturnValue(false),
            headers: {},
        };

        mockRes = {
            status: jest.fn().mockReturnThis(),
            json: jest.fn().mockReturnThis(),
            redirect: jest.fn().mockReturnThis(),
        };

        const module = await Test.createTestingModule({
            controllers: [OidcController],
            providers: [
                { provide: OidcService, useValue: oidcService },
                { provide: AuthService, useValue: authService },
                { provide: UsersService, useValue: usersService },
                { provide: MfaService, useValue: mfaService },
                { provide: AppsService, useValue: appsService },
                { provide: ConfigService, useValue: config },
            ],
        }).compile();

        controller = module.get(OidcController);
    });

    describe('discovery & jwks endpoints', () => {
        it('calls provider callback for discovery', async () => {
            await controller.discovery(mockReq, mockRes);
            expect(oidcService.callback).toHaveBeenCalled();
        });

        it('calls provider callback for jwks', async () => {
            await controller.jwks(mockReq, mockRes);
            expect(oidcService.callback).toHaveBeenCalled();
        });
    });

    describe('GET interaction/:uid', () => {
        it('redirects to console login on login prompt', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod' },
            });

            await controller.interaction('interaction-123', mockReq, mockRes);
            expect(mockRes.redirect).toHaveBeenCalledWith(
                'http://localhost:5173/login?interaction=interaction-123',
            );
        });

        it('redirects to console login with prompt=select_account on select_account prompt', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'uid-select',
                prompt: { name: 'select_account' },
                params: { client_id: 'clinic-prod', prompt: 'select_account' },
            });

            await controller.interaction('uid-select', mockReq, mockRes);
            expect(mockRes.redirect).toHaveBeenCalledWith(
                'http://localhost:5173/login?interaction=uid-select&prompt=select_account',
            );
        });

        it('returns json interaction details when requested as json', async () => {
            mockReq.accepts.mockImplementation((type: string) => type === 'json');
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod' },
            });

            await controller.interaction('interaction-123', mockReq, mockRes);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({ uid: 'interaction-123' }),
            );
        });

        it('automatically resolves consent when prompt is consent', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: {
                    name: 'consent',
                    details: {
                        missingOIDCScope: ['openid', 'email'],
                    },
                },
                params: { client_id: 'clinic-prod' },
                session: { accountId: 'user-1' },
            });

            await controller.interaction('interaction-123', mockReq, mockRes);
            expect(oidcService.oidc.interactionFinished).toHaveBeenCalledWith(
                mockReq,
                mockRes,
                { consent: { grantId: 'grant-id-123' } },
                { mergeWithLastSubmission: true },
            );
        });

        it('rejects auto-consent when user is not assigned to restricted app (json)', async () => {
            mockReq.accepts.mockImplementation((type: string) => type === 'json');
            appsService.canUserAccessApp.mockResolvedValue(false);
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: {
                    name: 'consent',
                    details: { missingOIDCScope: ['openid'] },
                },
                params: { client_id: 'clinic-prod' },
                session: { accountId: 'user-1' },
            });

            await controller.interaction('interaction-123', mockReq, mockRes);
            expect(mockRes.status).toHaveBeenCalledWith(403);
            expect(mockRes.json).toHaveBeenCalledWith({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
            expect(oidcService.oidc.interactionFinished).not.toHaveBeenCalled();
        });

        it('finishes auto-consent with access_denied when user is not assigned (browser)', async () => {
            appsService.canUserAccessApp.mockResolvedValue(false);
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: {
                    name: 'consent',
                    details: { missingOIDCScope: ['openid'] },
                },
                params: { client_id: 'clinic-prod' },
                session: { accountId: 'user-1' },
            });

            await controller.interaction('interaction-123', mockReq, mockRes);
            expect(oidcService.oidc.interactionFinished).toHaveBeenCalledWith(
                mockReq,
                mockRes,
                {
                    error: 'access_denied',
                    error_description: 'Your account is not assigned to this application.',
                },
                { mergeWithLastSubmission: false },
            );
        });

        it('includes access_denied query params when login prompt reason is app_access_denied', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'login', reasons: ['app_access_denied'] },
                params: { client_id: 'clinic-prod' },
            });

            await controller.interaction('interaction-123', mockReq, mockRes);
            expect(mockRes.redirect).toHaveBeenCalledWith(
                'http://localhost:5173/login?interaction=interaction-123&error=access_denied&error_description=Your%20account%20is%20not%20assigned%20to%20this%20application.',
            );
        });
    });

    describe('POST interaction/:uid/login', () => {
        beforeEach(() => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'login' },
            });
        });

        it('rejects if email or password missing', async () => {
            await controller.login('interaction-123', { email: '', password: '' }, mockReq, mockRes);
            expect(mockRes.status).toHaveBeenCalledWith(400);
            expect(mockRes.json).toHaveBeenCalledWith({ error: 'Email and password are required' });
        });

        it('rejects if user not found', async () => {
            usersService.findAuthRecordByEmail.mockResolvedValue(null);
            await controller.login('interaction-123', { email: 'wrong@test.com', password: 'password' }, mockReq, mockRes);
            expect(mockRes.status).toHaveBeenCalledWith(401);
        });

        it('rejects if user is inactive', async () => {
            usersService.findAuthRecordByEmail.mockResolvedValue({
                id: 'user-1',
                isActive: false,
                passwordHash: 'hash',
            });
            await controller.login('interaction-123', { email: 'inactive@test.com', password: 'password' }, mockReq, mockRes);
            expect(mockRes.status).toHaveBeenCalledWith(403);
            expect(mockRes.json).toHaveBeenCalledWith({ error: 'Account disabled' });
        });

        it('normalizes email identifier (trim + lowercase) and records failed login attempt on mismatch', async () => {
            usersService.findAuthRecordByEmail.mockResolvedValue({
                id: 'user-1',
                isActive: true,
                passwordHash: 'hash',
                failedAttempts: 0,
            });
            authService.verifyPassword.mockResolvedValue(false);
            await controller.login(
                'interaction-123',
                { email: '  User@Test.COM  ', password: 'wrong' },
                mockReq,
                mockRes,
            );
            expect(usersService.findAuthRecordByEmail).toHaveBeenCalledWith('user@test.com');
            expect(mockRes.status).toHaveBeenCalledWith(401);
            expect(authService.recordFailedLoginAttempt).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'user-1' }),
                'user@test.com',
                'OIDC invalid password',
                expect.anything(),
            );
        });

        it('requires MFA if MFA is enabled on user', async () => {
            usersService.findAuthRecordByEmail.mockResolvedValue({
                id: 'user-1',
                isActive: true,
                passwordHash: 'hash',
            });
            authService.verifyPassword.mockResolvedValue(true);
            mfaService.isEnabled.mockResolvedValue(true);

            await controller.login('interaction-123', { email: 'user@test.com', password: 'password' }, mockReq, mockRes);
            expect(mockRes.status).toHaveBeenCalledWith(400);
            expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'MFA_REQUIRED' }));
        });

        it('rejects invalid MFA code and records failed login attempt', async () => {
            usersService.findAuthRecordByEmail.mockResolvedValue({
                id: 'user-1',
                isActive: true,
                passwordHash: 'hash',
                failedAttempts: 0,
            });
            authService.verifyPassword.mockResolvedValue(true);
            mfaService.isEnabled.mockResolvedValue(true);
            mfaService.verifyCodeOrBackup.mockResolvedValue({ valid: false });

            await controller.login(
                'interaction-123',
                { email: 'user@test.com', password: 'password', mfaCode: '000000' },
                mockReq,
                mockRes,
            );
            expect(mockRes.status).toHaveBeenCalledWith(401);
            expect(mockRes.json).toHaveBeenCalledWith(expect.objectContaining({ error: 'INVALID_MFA_CODE' }));
            expect(authService.recordFailedLoginAttempt).toHaveBeenCalledWith(
                expect.objectContaining({ id: 'user-1' }),
                'user@test.com',
                'OIDC invalid MFA code',
                expect.anything(),
            );
        });

        it('completes login interaction on valid credentials', async () => {
            usersService.findAuthRecordByEmail.mockResolvedValue({
                id: 'user-1',
                isActive: true,
                passwordHash: 'hash',
            });
            authService.verifyPassword.mockResolvedValue(true);
            mfaService.isEnabled.mockResolvedValue(false);

            await controller.login(
                'interaction-123',
                { email: 'user@test.com', password: 'correct-password' },
                mockReq,
                mockRes,
            );

            expect(oidcService.oidc.interactionFinished).toHaveBeenCalledWith(
                mockReq,
                mockRes,
                { login: { accountId: 'user-1', remember: true } },
                { mergeWithLastSubmission: false },
            );
        });

        it('returns 403 APP_ACCESS_DENIED when user is not assigned to the target app', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod' },
            });
            usersService.findAuthRecordByEmail.mockResolvedValue({
                id: 'user-1',
                isActive: true,
                passwordHash: 'hash',
            });
            authService.verifyPassword.mockResolvedValue(true);
            mfaService.isEnabled.mockResolvedValue(false);
            appsService.canUserAccessApp.mockResolvedValue(false);

            await controller.login(
                'interaction-123',
                { email: 'user@test.com', password: 'correct-password' },
                mockReq,
                mockRes,
            );

            expect(appsService.canUserAccessApp).toHaveBeenCalledWith('clinic-prod', 'user-1');
            expect(mockRes.status).toHaveBeenCalledWith(403);
            expect(mockRes.json).toHaveBeenCalledWith({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
            expect(oidcService.oidc.interactionFinished).not.toHaveBeenCalled();
        });
    });

    describe('POST interaction/:uid/token-login', () => {
        it('returns 403 APP_ACCESS_DENIED when user is not assigned to the target app', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod' },
            });
            appsService.canUserAccessApp.mockResolvedValue(false);

            await controller.tokenLogin('interaction-123', 'user-1', mockReq, mockRes);

            expect(mockRes.status).toHaveBeenCalledWith(403);
            expect(mockRes.json).toHaveBeenCalledWith({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
            expect(oidcService.oidc.interactionResult).not.toHaveBeenCalled();
        });

        it('completes token-login when user is assigned', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod' },
            });
            oidcService.oidc.interactionResult.mockResolvedValue('/oidc/auth/interaction-123');
            appsService.canUserAccessApp.mockResolvedValue(true);

            await controller.tokenLogin('interaction-123', 'user-1', mockReq, mockRes);

            expect(oidcService.oidc.interactionResult).toHaveBeenCalled();
            expect(mockRes.json).toHaveBeenCalledWith({
                success: true,
                redirectTo: '/oidc/auth/interaction-123',
            });
        });
    });

    describe('POST interaction/:uid/confirm', () => {
        it('blocks consent confirmation when user is not assigned to the app', async () => {
            mockReq.accepts.mockImplementation((type: string) => type === 'json');
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'interaction-123',
                prompt: { name: 'consent', details: { missingOIDCScope: ['openid'] } },
                params: { client_id: 'clinic-prod' },
                session: { accountId: 'user-1' },
            });
            appsService.canUserAccessApp.mockResolvedValue(false);

            await controller.confirm('interaction-123', mockReq, mockRes);

            expect(mockRes.status).toHaveBeenCalledWith(403);
            expect(mockRes.json).toHaveBeenCalledWith({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
        });
    });

    describe('POST sso-session', () => {
        it('returns 403 CLIENT_NOT_ALLOWED for non-console OIDC access tokens', async () => {
            oidcService.oidc.AccessToken.find.mockResolvedValue({
                isExpired: false,
                accountId: 'user-1',
                clientId: 'clinic-prod',
            });

            await controller.ssoSession({ accessToken: 'tok-123' }, mockReq, mockRes);

            expect(mockRes.status).toHaveBeenCalledWith(403);
            expect(mockRes.json).toHaveBeenCalledWith({
                error: 'CLIENT_NOT_ALLOWED',
                message: 'SSO session exchange is only permitted for the first-party Console client.',
            });
            expect(authService.issueTokensForUser).not.toHaveBeenCalled();
        });

        it('returns 403 APP_ACCESS_DENIED when console token user is unassigned', async () => {
            oidcService.oidc.AccessToken.find.mockResolvedValue({
                isExpired: false,
                accountId: 'user-1',
                clientId: 'angkorgate-console',
            });
            usersService.findById.mockResolvedValue({
                id: 'user-1',
                isActive: true,
                email: 'user@test.com',
                phone: null,
            });
            appsService.canUserAccessApp.mockResolvedValue(false);

            await controller.ssoSession({ accessToken: 'tok-123' }, mockReq, mockRes);

            expect(mockRes.status).toHaveBeenCalledWith(403);
            expect(mockRes.json).toHaveBeenCalledWith({
                error: 'APP_ACCESS_DENIED',
                message: 'Your account is not assigned to this application.',
            });
        });

        it('issues Core session tokens for a valid console OIDC access token', async () => {
            oidcService.oidc.AccessToken.find.mockResolvedValue({
                isExpired: false,
                accountId: 'user-1',
                clientId: 'angkorgate-console',
            });
            usersService.findById.mockResolvedValue({
                id: 'user-1',
                isActive: true,
                email: 'user@test.com',
                phone: null,
            });
            appsService.canUserAccessApp.mockResolvedValue(true);

            await controller.ssoSession({ accessToken: 'tok-console' }, mockReq, mockRes);

            expect(mockRes.status).toHaveBeenCalledWith(200);
            expect(authService.issueTokensForUser).toHaveBeenCalled();
        });
    });

    describe('POST interaction/:uid/abort', () => {
        it('aborts interaction with access_denied', async () => {
            await controller.abort('interaction-123', mockReq, mockRes);
            expect(oidcService.oidc.interactionFinished).toHaveBeenCalledWith(
                mockReq,
                mockRes,
                { error: 'access_denied', error_description: 'End-user aborted interaction' },
                { mergeWithLastSubmission: false },
            );
        });
    });

    describe('Registration interaction endpoints', () => {
        it('redirects to /register when interaction has screen_hint=signup', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'uid-signup',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod', screen_hint: 'signup' },
            });

            await controller.interaction('uid-signup', mockReq, mockRes);
            expect(mockRes.redirect).toHaveBeenCalledWith(
                'http://localhost:5173/register?interaction=uid-signup',
            );
        });

        it('redirects interaction prompt to dedicated SIGNIN_URL when configured', async () => {
            oidcService.getSigninUrl = jest.fn(() => 'https://signin.example.com');
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'uid-sub',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod' },
            });

            await controller.interaction('uid-sub', mockReq, mockRes);
            expect(mockRes.redirect).toHaveBeenCalledWith(
                'https://signin.example.com/login?interaction=uid-sub',
            );
        });

        it('returns public interaction context when interaction exists', async () => {
            oidcService.getPublicInteractionContext.mockResolvedValue({
                uid: 'uid-1',
                clientId: 'clinic-prod',
                promptName: 'login',
                screenHint: null,
                app: {
                    appCode: 'clinic-prod',
                    name: 'Clinic Prod',
                    registrationEnabled: true,
                    emailVerificationRequired: false,
                },
            });

            await controller.publicInteractionContext('uid-1', mockRes);
            expect(mockRes.status).toHaveBeenCalledWith(200);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({ clientId: 'clinic-prod' }),
            );
        });

        it('registers user into interaction client_id app and auto-finishes OIDC when verification is disabled', async () => {
            oidcService.oidc.interactionDetails.mockResolvedValue({
                uid: 'uid-reg',
                prompt: { name: 'login' },
                params: { client_id: 'clinic-prod' },
            });
            authService.registerCustomer.mockResolvedValue({
                userId: 'new-user-1',
                message: 'Registration successful.',
                verificationRequired: false,
                appCode: 'clinic-prod',
                assignedRoles: ['PATIENT'],
            });
            mockReq.accepts = jest.fn((t: string) => t === 'json');
            oidcService.oidc.interactionResult.mockResolvedValue(
                'http://localhost:8080/oidc/auth/uid-reg',
            );

            await controller.registerForInteraction(
                'uid-reg',
                {
                    email: 'patient@clinic.com',
                    password: 'Str0ngPass!2026',
                    fullName: 'Sokha Patient',
                },
                mockReq,
                mockRes,
            );

            expect(authService.registerCustomer).toHaveBeenCalledWith(
                expect.objectContaining({
                    email: 'patient@clinic.com',
                    appCode: 'clinic-prod',
                }),
                expect.anything(),
            );
            expect(oidcService.oidc.interactionResult).toHaveBeenCalledWith(
                mockReq,
                mockRes,
                { login: { accountId: 'new-user-1', remember: true } },
                { mergeWithLastSubmission: false },
            );
            expect(mockRes.status).toHaveBeenCalledWith(201);
            expect(mockRes.json).toHaveBeenCalledWith(
                expect.objectContaining({
                    success: true,
                    verificationRequired: false,
                    appCode: 'clinic-prod',
                    assignedRoles: ['PATIENT'],
                    redirectTo: 'http://localhost:8080/oidc/auth/uid-reg',
                }),
            );
        });
    });
});
